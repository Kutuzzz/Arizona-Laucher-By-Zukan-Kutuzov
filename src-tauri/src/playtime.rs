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

const LEGACY_ROOT_SCRIPTS: &[&str] = &["_kutuzov_playtime_bridge.lua", ".kutuzov_rt.lua"];
const LEGACY_LIB_MODULES: &[&str] = &["kutuzov_bridge.lua"];
const HIDDEN_LOADER_NAME: &str = "samp_session_sync.lua";
const LIB_MODULE_NAME: &str = "az_session_runtime.lua";
const LIVE_SESSION_FILE: &str = "live_session.json";
const AUTOLOGIN_STATE_FILE: &str = "autologin_state.json";
const TICK_SECS: u64 = 2;

#[derive(Debug, Clone, Deserialize)]
struct LiveSessionBridge {
    ts: u64,
    ip: String,
    #[serde(default)]
    connected: bool,
    #[serde(default)]
    spawned: bool,
    #[serde(default)]
    in_world: bool,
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
    AuthScreen,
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
    let mut saw_auth_warning = false;
    let mut non_empty_after_auth = 0usize;

    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let low = trimmed.to_lowercase();
        if low.contains("сервер закрыл соединение")
            || low.contains("соединение с сервером потеряно")
            || low.contains("попытка повторного подключения")
            || low.contains("подключаемся к игре")
            || low.contains("не удалось установить соединение")
        {
            state = ChatlogPlayState::Disconnected;
            saw_auth_warning = false;
            non_empty_after_auth = 0;
        } else if low.contains("интерфейс регистрации / авторизации")
            || low.contains("попробуйте подождать 10 сек")
        {
            // Arizona prints "Успешный вход" right BEFORE this auth-screen notice; wait for real in-world chat!
            saw_auth_warning = true;
            state = ChatlogPlayState::AuthScreen;
            non_empty_after_auth = 0;
        } else if low.contains("успешный вход. приятной игры на сервере")
        {
            state = ChatlogPlayState::Playing;
            saw_auth_warning = false;
            non_empty_after_auth = 0;
        } else if saw_auth_warning {
            // Strip leading [HH:MM:SS] timestamp to check real game message content
            let body = trimmed
                .strip_prefix('[')
                .and_then(|s| s.split_once(']'))
                .map(|(_, rest)| rest.trim())
                .unwrap_or(trimmed);
            if !body.is_empty() {
                non_empty_after_auth += 1;
                if non_empty_after_auth >= 2 {
                    state = ChatlogPlayState::Playing;
                }
            }
        }
    }
    state
}

fn latest_chatlog_file_since(min_unix_secs: u64) -> Option<PathBuf> {
    let dir = resolve_chatlog_dir()?;
    let entries = fs::read_dir(dir).ok()?;
    let mut best: Option<(u64, PathBuf)> = None;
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
                if let Ok(dur) = modified.duration_since(UNIX_EPOCH) {
                    let mod_secs = dur.as_secs();
                    // Strictly ignore stale chatlogs from previous sessions!
                    if mod_secs < min_unix_secs {
                        continue;
                    }
                    if best.as_ref().is_none_or(|(prev, _)| mod_secs > *prev) {
                        best = Some((mod_secs, path));
                    }
                }
            }
        }
    }
    best.map(|(_, p)| p)
}

#[cfg(windows)]
fn encode_path_for_lua_ansi(path: &Path) -> String {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    extern "system" {
        fn WideCharToMultiByte(
            code_page: u32,
            flags: u32,
            wide_str: *const u16,
            wide_len: i32,
            multi_byte_str: *mut u8,
            multi_byte_len: i32,
            default_char: *const u8,
            used_default_char: *mut i32,
        ) -> i32;
    }
    const CP_ACP: u32 = 0;

    let wide: Vec<u16> = path.as_os_str().encode_wide().collect();
    if wide.is_empty() {
        return String::new();
    }
    let bytes: Vec<u8> = unsafe {
        let needed = WideCharToMultiByte(
            CP_ACP,
            0,
            wide.as_ptr(),
            wide.len() as i32,
            core::ptr::null_mut(),
            0,
            core::ptr::null(),
            core::ptr::null_mut(),
        );
        if needed > 0 {
            let mut buf = vec![0u8; needed as usize];
            let written = WideCharToMultiByte(
                CP_ACP,
                0,
                wide.as_ptr(),
                wide.len() as i32,
                buf.as_mut_ptr(),
                needed,
                core::ptr::null(),
                core::ptr::null_mut(),
            );
            if written > 0 {
                buf.truncate(written as usize);
                buf
            } else {
                path.to_string_lossy().as_bytes().to_vec()
            }
        } else {
            path.to_string_lossy().as_bytes().to_vec()
        }
    };
    escape_bytes_for_lua_string(&bytes)
}

#[cfg(not(windows))]
fn encode_path_for_lua_ansi(path: &Path) -> String {
    escape_bytes_for_lua_string(path.to_string_lossy().as_bytes())
}

fn escape_bytes_for_lua_string(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        match b {
            b'\\' => out.push_str("\\\\"),
            b'"' => out.push_str("\\\""),
            0x20..=0x7E => out.push(b as char),
            _ => out.push_str(&format!("\\{b:03}")),
        }
    }
    out
}

#[cfg(windows)]
fn set_file_hidden(path: &Path) {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    extern "system" {
        fn SetFileAttributesW(file_name: *const u16, attrs: u32) -> i32;
    }
    const FILE_ATTRIBUTE_HIDDEN: u32 = 0x02;
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
    unsafe {
        SetFileAttributesW(wide.as_ptr(), FILE_ATTRIBUTE_HIDDEN);
    }
}

#[cfg(not(windows))]
fn set_file_hidden(_path: &Path) {}

/// Writes short-lived local autologin password state for classic SA:MP auth dialogs
/// when autologin is enabled inside Kutuzov Launcher (removed immediately if disabled/empty).
pub fn write_autologin_helper_state(
    config_dir: &Path,
    enabled: bool,
    nickname: &str,
    password: &str,
) {
    let path = config_dir.join(AUTOLOGIN_STATE_FILE);
    let pass = password.trim();
    if !enabled || pass.is_empty() {
        let _ = fs::remove_file(&path);
        return;
    }
    let payload = serde_json::json!({
        "enabled": true,
        "nickname": nickname.trim(),
        "password": pass,
    });
    if let Ok(raw) = serde_json::to_string(&payload) {
        let _ = fs::create_dir_all(config_dir);
        let _ = fs::write(&path, raw);
    }
}

/// Installs the passive session + dialog-autologin helper inside `moonloader/lib/az_session_runtime.lua`
/// with a tiny hidden loader `moonloader/samp_session_sync.lua` (removing any legacy files).
pub fn ensure_moonloader_bridge(game_dir: &str, config_dir: &Path) {
    let gp = game_dir.trim();
    if gp.is_empty() {
        return;
    }
    let ml_dir = Path::new(gp).join("moonloader");
    if !ml_dir.is_dir() {
        return;
    }
    let lib_dir = ml_dir.join("lib");
    let _ = fs::create_dir_all(&lib_dir);

    // Remove legacy files from previous launcher versions
    for legacy in LEGACY_ROOT_SCRIPTS {
        let _ = fs::remove_file(ml_dir.join(legacy));
    }
    for legacy in LEGACY_LIB_MODULES {
        let _ = fs::remove_file(lib_dir.join(legacy));
    }

    let session_path = config_dir.join(LIVE_SESSION_FILE);
    let escaped_session = encode_path_for_lua_ansi(&session_path);
    let auth_path = config_dir.join(AUTOLOGIN_STATE_FILE);
    let escaped_auth = encode_path_for_lua_ansi(&auth_path);

    let module_code = format!(
        r#"local M = {{}}

local OUT_PATH = "{escaped_session}"
local TMP_PATH = OUT_PATH .. ".tmp"
local AUTH_PATH = "{escaped_auth}"

local function write_state(ip, port, connected, spawned, in_world)
    local f = io.open(TMP_PATH, "wb")
    if not f then return end
    local payload = string.format(
        '{{"ts":%d,"ip":"%s","port":%d,"connected":%s,"spawned":%s,"in_world":%s}}',
        os.time(),
        tostring(ip or ""),
        tonumber(port) or 0,
        connected and "true" or "false",
        spawned and "true" or "false",
        in_world and "true" or "false"
    )
    f:write(payload)
    f:close()
    os.remove(OUT_PATH)
    os.rename(TMP_PATH, OUT_PATH)
end

local function read_autologin_password()
    local f = io.open(AUTH_PATH, "rb")
    if not f then return nil end
    local raw = f:read("*a")
    f:close()
    if not raw or not raw:find('"enabled":true', 1, true) then return nil end
    local _, val_start = raw:find('"password":"', 1, true)
    if not val_start then return nil end
    local out = {{}}
    local i = val_start + 1
    local len = #raw
    while i <= len do
        local ch = raw:sub(i, i)
        if ch == '\\' and i < len then
            local nxt = raw:sub(i + 1, i + 1)
            if nxt == '"' or nxt == '\\' or nxt == '/' then
                out[#out + 1] = nxt
            elseif nxt == 'n' then
                out[#out + 1] = '\n'
            elseif nxt == 'r' then
                out[#out + 1] = '\r'
            elseif nxt == 't' then
                out[#out + 1] = '\t'
            else
                out[#out + 1] = nxt
            end
            i = i + 2
        elseif ch == '"' then
            break
        else
            out[#out + 1] = ch
            i = i + 1
        end
    end
    local pass = table.concat(out)
    if #pass > 0 then
        return pass
    end
    return nil
end

function M.run()
    local ok_ev, sampev = pcall(require, "lib.samp.events")
    local tried_dialog_auth = false
    local has_entered_world = false
    if ok_ev and sampev then
        function sampev.onShowDialog(id, style, title, b1, b2, text)
            if tried_dialog_auth or has_entered_world then return end
            local oks, sp = pcall(sampIsLocalPlayerSpawned)
            if oks and sp then return end
            local both = (tostring(title or "") .. " " .. tostring(text or "")):gsub("{{%x%x%x%x%x%x}}", "")
            -- Pure-ASCII CP1251 byte sequences for SA:MP Russian dialog text
            if both:find("\229\227\232\241\242\240\224\246", 1, true)
                or both:find("\240\232\228\243\236\224\233\242\229", 1, true)
            then
                return
            end
            local is_auth = (style == 3) and (
                both:find("\226\242\238\240\232\231\224\246", 1, true)
                or both:find("\239\224\240\238\235\252", 1, true)
                or both:find("\238\239\251\242\238\234", 1, true)
            )
            if not is_auth then return end
            local pass = read_autologin_password()
            if not pass then return end
            tried_dialog_auth = true
            lua_thread.create(function()
                wait(250)
                local ok_sp, sp_now = pcall(sampIsLocalPlayerSpawned)
                if ok_sp and sp_now then return end
                pcall(sampSendDialogResponse, id, 1, 0, pass)
            end)
        end
    end

    while not isSampAvailable() do wait(500) end
    while true do
        local ok_a, ip, port = pcall(sampGetCurrentServerAddress)
        local ok_g, gs = pcall(sampGetGamestate)
        local ok_s, sp = pcall(sampIsLocalPlayerSpawned)
        local ok_d, dlg = pcall(sampIsDialogActive)
        local connected = ok_g and gs == 3
        local spawned = ok_s and sp == true
        if not connected then
            tried_dialog_auth = false
            has_entered_world = false
        elseif spawned and not (ok_d and dlg) then
            has_entered_world = true
        end
        local in_world = connected and spawned and has_entered_world
        write_state(ok_a and ip or "", ok_a and port or 0, connected, spawned, in_world)
        wait(2000)
    end
end

return M
"#
    );

    let lib_dest = lib_dir.join(LIB_MODULE_NAME);
    if fs::read_to_string(&lib_dest).unwrap_or_default() != module_code {
        let _ = fs::write(&lib_dest, module_code);
    }

    let loader_code = "script_name(\"SAMP Session Sync\")\nscript_version(\"1.7\")\nfunction main()\n    local ok, mod = pcall(require, \"az_session_runtime\")\n    if ok and mod and mod.run then mod.run() end\nend\n";
    let loader_dest = ml_dir.join(HIDDEN_LOADER_NAME);
    if fs::read_to_string(&loader_dest).unwrap_or_default() != loader_code {
        let _ = fs::write(&loader_dest, loader_code);
    }
    set_file_hidden(&loader_dest);
}

fn find_gta_process_info(sys: &System) -> Option<(u64, Option<String>)> {
    for proc in sys.processes().values() {
        if !proc
            .name()
            .to_string_lossy()
            .eq_ignore_ascii_case("gta_sa.exe")
        {
            continue;
        }
        let start_ts = proc.start_time();
        let mut cli_ip = None;
        let cmd = proc.cmd();
        for pair in cmd.windows(2) {
            if pair[0].to_string_lossy() == "-h" {
                cli_ip = Some(pair[1].to_string_lossy().to_string());
                break;
            }
        }
        return Some((start_ts, cli_ip));
    }
    None
}

fn read_fresh_bridge(config_dir: &Path, min_ts: u64) -> Option<LiveSessionBridge> {
    let path = config_dir.join(LIVE_SESSION_FILE);
    let raw = fs::read_to_string(path).ok()?;
    let parsed: LiveSessionBridge = serde_json::from_str(&raw).ok()?;
    let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_secs();
    if parsed.ts >= min_ts && now.saturating_sub(parsed.ts) <= 8 {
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
        let mut was_gta_running = false;

        loop {
            tokio::time::sleep(Duration::from_secs(TICK_SECS)).await;

            sys.refresh_processes(ProcessesToUpdate::All, true);
            let gta_info = find_gta_process_info(&sys);
            let state = app.state::<AppState>();

            if was_gta_running && gta_info.is_none() {
                let _ = fs::remove_file(state.config_dir.join(AUTOLOGIN_STATE_FILE));
            }
            was_gta_running = gta_info.is_some();

            let mut current_playing_server: Option<u32> = None;

            if let Some((gta_start_ts, cli_ip)) = gta_info {
                // Only inspect chatlog files created/modified during THIS gta_sa.exe session!
                let session_chatlog_state = latest_chatlog_file_since(gta_start_ts)
                    .and_then(|p| fs::read_to_string(p).ok())
                    .map(|txt| parse_chatlog_play_state(&txt))
                    .unwrap_or(ChatlogPlayState::Unknown);

                // Priority 1: Passive MoonLoader bridge in moonloader/lib/az_session_runtime.lua
                // Requires actual in-world spawned state (never triggers on launch/auth screen!)
                if let Some(bridge) = read_fresh_bridge(&state.config_dir, gta_start_ts) {
                    let really_playing = bridge.connected
                        && bridge.spawned
                        && bridge.in_world
                        && session_chatlog_state != ChatlogPlayState::Disconnected
                        && session_chatlog_state != ChatlogPlayState::AuthScreen;
                    if really_playing {
                        current_playing_server = resolve_server_number_by_ip(&bridge.ip);
                    }
                } else if session_chatlog_state == ChatlogPlayState::Playing {
                    // Priority 2: Current-session chatlog confirmed login + CLI/launched server IP
                    let from_cli = cli_ip.and_then(|ip| resolve_server_number_by_ip(&ip));
                    let from_launch = state.last_launched_server.lock().ok().and_then(|g| *g);
                    current_playing_server = from_cli.or(from_launch);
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

        let log_auth_screen = "[23:14:24] Успешный вход. Приятной игры на сервере 🙂\n[23:14:24] Интерфейс регистрации / авторизации может не работать\n[23:14:24] Попробуйте подождать 10 сек.";
        assert_eq!(
            parse_chatlog_play_state(log_auth_screen),
            ChatlogPlayState::AuthScreen
        );

        let log_after_auth = format!(
            "{log_auth_screen}\n[23:14:35] Добро пожаловать на Arizona Role Play!\n[23:14:36] [Информация] Вы успешно авторизовались!"
        );
        assert_eq!(
            parse_chatlog_play_state(&log_after_auth),
            ChatlogPlayState::Playing
        );
    }

    #[test]
    fn encodes_cyrillic_windows_path_as_pure_ascii_lua_string() {
        let p = Path::new(r"C:\Users\Павел\AppData\Roaming\Arizona Launcher\live_session.json");
        let encoded = encode_path_for_lua_ansi(p);
        assert!(encoded.is_ascii(), "Lua string literal must be pure ASCII");
        assert!(encoded.starts_with(r"C:\\Users\\"));
        assert!(encoded.ends_with(r"\\live_session.json"));
        assert_eq!(escape_bytes_for_lua_string(br#"a\b"c"#), r#"a\\b\"c"#);
    }
}
