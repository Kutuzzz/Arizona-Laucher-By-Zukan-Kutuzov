use crate::chatlog::resolve_chatlog_dir;
use crate::config::{save_config_atomic, AppState};
use crate::monitoring::ARIZONA_SERVERS_STATIC;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use sysinfo::{ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter, Manager};

const BRIDGE_SCRIPT_NAME: &str = "_kutuzov_playtime_bridge.lua";
const LIVE_SESSION_FILE: &str = "live_session.json";
const TICK_SECS: u64 = 2;

#[derive(Debug, Clone, Deserialize)]
struct LiveSessionBridge {
    ts: u64,
    ip: String,
    #[serde(default)]
    connected: bool,
    #[serde(default)]
    spawned: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaytimeSnapshot {
    pub per_server_secs: HashMap<u32, u64>,
    pub active_server: Option<u32>,
    pub in_game_active: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ChatlogPlayState {
    Playing,
    Disconnected,
    Unknown,
}

pub fn resolve_server_number_by_ip(ip: &str) -> Option<u32> {
    let clean = ip.trim();
    if clean.is_empty() {
        return None;
    }
    if clean == "80.66.82.147" {
        return Some(101); // Vice City
    }
    ARIZONA_SERVERS_STATIC
        .iter()
        .find(|(_, _, srv_ip)| *srv_ip == clean)
        .map(|(num, _, _)| *num)
}

pub fn parse_chatlog_play_state(content: &str) -> ChatlogPlayState {
    let mut state = ChatlogPlayState::Unknown;
    for line in content.lines() {
        let low = line.to_lowercase();
        if low.contains("успешный вход. приятной игры на сервере")
            || low.contains("добро пожаловать на arizona role play!")
        {
            state = ChatlogPlayState::Playing;
        } else if low.contains("сервер закрыл соединение")
            || low.contains("соединение с сервером потеряно")
            || low.contains("попытка повторного подключения")
            || low.contains("подключаемся к игре")
            || low.contains("не удалось установить соединение")
        {
            state = ChatlogPlayState::Disconnected;
        }
    }
    state
}

fn latest_chatlog_file() -> Option<PathBuf> {
    let dir = resolve_chatlog_dir()?;
    let entries = fs::read_dir(dir).ok()?;
    let mut best: Option<(SystemTime, PathBuf)> = None;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let is_txt = path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("txt"));
        if !is_txt {
            continue;
        }
        if let Ok(md) = fs::metadata(&path) {
            if let Ok(modified) = md.modified() {
                if best.as_ref().is_none_or(|(prev, _)| modified > *prev) {
                    best = Some((modified, path));
                }
            }
        }
    }
    best.map(|(_, p)| p)
}

/// Ensures the passive read-only MoonLoader session bridge is installed when MoonLoader exists.
/// Pure ASCII Lua, reads standard SA:MP API (current IP, gamestate, spawned) every 2s so
/// in-game server reconnects (e.g. 08 -> 10 via Kutuzov helper) accurately switch playtime timers.
pub fn ensure_moonloader_bridge(game_dir: &str, config_dir: &Path) {
    let gp = game_dir.trim();
    if gp.is_empty() {
        return;
    }
    let ml_dir = Path::new(gp).join("moonloader");
    if !ml_dir.is_dir() {
        return;
    }
    let session_path = config_dir.join(LIVE_SESSION_FILE);
    let escaped_path = session_path
        .to_string_lossy()
        .replace('\\', "\\\\")
        .replace('"', "\\\"");

    let script = format!(
        r#"script_name("KutuzovLauncherPlaytimeBridge")
script_version("1.0")

local OUT_PATH = "{escaped_path}"
local TMP_PATH = OUT_PATH .. ".tmp"

local function write_state(ip, port, connected, spawned)
    local f = io.open(TMP_PATH, "wb")
    if not f then return end
    local payload = string.format(
        '{{"ts":%d,"ip":"%s","port":%d,"connected":%s,"spawned":%s}}',
        os.time(),
        tostring(ip or ""),
        tonumber(port) or 0,
        connected and "true" or "false",
        spawned and "true" or "false"
    )
    f:write(payload)
    f:close()
    os.remove(OUT_PATH)
    os.rename(TMP_PATH, OUT_PATH)
end

function main()
    while not isSampAvailable() do wait(500) end
    while true do
        local ok_a, ip, port = pcall(sampGetCurrentServerAddress)
        local ok_g, gs = pcall(sampGetGamestate)
        local ok_s, sp = pcall(sampIsLocalPlayerSpawned)
        local connected = ok_g and gs == 3
        local spawned = ok_s and sp == true
        write_state(ok_a and ip or "", ok_a and port or 0, connected, spawned)
        wait(2000)
    end
end
"#
    );

    let dest = ml_dir.join(BRIDGE_SCRIPT_NAME);
    let existing = fs::read_to_string(&dest).unwrap_or_default();
    if existing != script {
        let _ = fs::write(&dest, script);
    }
}

fn find_gta_cli_server_ip(sys: &System) -> Option<String> {
    for proc in sys.processes().values() {
        if !proc
            .name()
            .to_string_lossy()
            .eq_ignore_ascii_case("gta_sa.exe")
        {
            continue;
        }
        let cmd = proc.cmd();
        for pair in cmd.windows(2) {
            if pair[0].to_string_lossy() == "-h" {
                return Some(pair[1].to_string_lossy().to_string());
            }
        }
    }
    None
}

fn is_gta_alive(sys: &System) -> bool {
    sys.processes().values().any(|p| {
        p.name()
            .to_string_lossy()
            .eq_ignore_ascii_case("gta_sa.exe")
    })
}

fn read_fresh_bridge(config_dir: &Path) -> Option<LiveSessionBridge> {
    let path = config_dir.join(LIVE_SESSION_FILE);
    let raw = fs::read_to_string(path).ok()?;
    let parsed: LiveSessionBridge = serde_json::from_str(&raw).ok()?;
    let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_secs();
    if now.saturating_sub(parsed.ts) <= 8 {
        Some(parsed)
    } else {
        None
    }
}

pub fn spawn_playtime_monitor(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut sys = System::new();
        let mut unsaved_ticks: u64 = 0;
        let mut prev_active_server: Option<u32> = None;

        loop {
            tokio::time::sleep(Duration::from_secs(TICK_SECS)).await;

            sys.refresh_processes(ProcessesToUpdate::All, true);
            let alive = is_gta_alive(&sys);
            let state = app.state::<AppState>();

            let mut current_playing_server: Option<u32> = None;

            if alive {
                // Priority 1: Passive MoonLoader bridge (tracks live server IP across in-game reconnects!)
                if let Some(bridge) = read_fresh_bridge(&state.config_dir) {
                    if bridge.connected && bridge.spawned {
                        current_playing_server = resolve_server_number_by_ip(&bridge.ip);
                    }
                } else {
                    // Priority 2: Fallback chatlog state machine + CLI/launched server IP
                    let playing = latest_chatlog_file()
                        .and_then(|p| fs::read_to_string(p).ok())
                        .is_some_and(|txt| {
                            parse_chatlog_play_state(&txt) == ChatlogPlayState::Playing
                        });
                    if playing {
                        let from_cli = find_gta_cli_server_ip(&sys)
                            .and_then(|ip| resolve_server_number_by_ip(&ip));
                        let from_launch = state.last_launched_server.lock().ok().and_then(|g| *g);
                        current_playing_server = from_cli.or(from_launch);
                    }
                }
            }

            let switched_or_stopped = prev_active_server != current_playing_server;
            prev_active_server = current_playing_server;

            if let Ok(mut active_guard) = state.active_playing_server.lock() {
                *active_guard = current_playing_server;
            }

            let mut snapshot_to_emit: Option<PlaytimeSnapshot> = None;

            if let Some(srv_num) = current_playing_server {
                if let Ok(mut cfg) = state.config.lock() {
                    let entry = cfg.server_playtime_secs.entry(srv_num).or_insert(0);
                    *entry += TICK_SECS;
                    unsaved_ticks += 1;
                    if unsaved_ticks >= 15 || switched_or_stopped {
                        let _ = save_config_atomic(&state.config_path, &cfg);
                        unsaved_ticks = 0;
                    }
                    snapshot_to_emit = Some(PlaytimeSnapshot {
                        per_server_secs: cfg.server_playtime_secs.clone(),
                        active_server: Some(srv_num),
                        in_game_active: true,
                    });
                }
            } else if switched_or_stopped {
                if let Ok(cfg) = state.config.lock() {
                    if unsaved_ticks > 0 {
                        let _ = save_config_atomic(&state.config_path, &cfg);
                        unsaved_ticks = 0;
                    }
                    snapshot_to_emit = Some(PlaytimeSnapshot {
                        per_server_secs: cfg.server_playtime_secs.clone(),
                        active_server: None,
                        in_game_active: false,
                    });
                }
            }

            if let Some(snap) = snapshot_to_emit {
                let _ = app.emit("playtime-updated", snap);
            }
        }
    });
}

#[tauri::command]
pub fn get_playtime_snapshot(
    state: tauri::State<'_, AppState>,
) -> Result<PlaytimeSnapshot, String> {
    let per_server_secs = state
        .config
        .lock()
        .map_err(|_| "Ошибка чтения конфига".to_string())?
        .server_playtime_secs
        .clone();
    let active_server = state.active_playing_server.lock().ok().and_then(|g| *g);
    Ok(PlaytimeSnapshot {
        per_server_secs,
        active_server,
        in_game_active: active_server.is_some(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_server_numbers_including_reconnect_targets() {
        assert_eq!(resolve_server_number_by_ip("185.169.134.61"), Some(8));
        assert_eq!(resolve_server_number_by_ip("185.169.134.109"), Some(10));
        assert_eq!(resolve_server_number_by_ip("80.66.82.147"), Some(101));
        assert_eq!(resolve_server_number_by_ip("127.0.0.1"), None);
    }

    #[test]
    fn tracks_chatlog_login_and_disconnect_transitions() {
        let log_connecting =
            "[02:44:31] Подключаемся к игре...\n[02:44:33] Не удалось установить соединение.";
        assert_eq!(
            parse_chatlog_play_state(log_connecting),
            ChatlogPlayState::Disconnected
        );

        let log_playing =
            "[02:44:34] Подключились.\n[02:44:41] Успешный вход. Приятной игры на сервере 🙂";
        assert_eq!(
            parse_chatlog_play_state(log_playing),
            ChatlogPlayState::Playing
        );

        let log_dc = "[02:44:41] Успешный вход. Приятной игры на сервере 🙂\n[02:44:57] Сервер закрыл соединение. Переподключение: /reconnect";
        assert_eq!(
            parse_chatlog_play_state(log_dc),
            ChatlogPlayState::Disconnected
        );
    }
}
