use crate::config::{normalize_game_dir, save_config_atomic, AppState, LaunchParams};
use crate::mods::scan_moonloader_dir;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::Manager;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameCheckStatus {
    pub valid: bool,
    pub game_dir: String,
    pub has_gta_exe: bool,
    pub has_arizona_asi: bool,
    pub has_moonloader: bool,
    pub missing_critical: Vec<String>,
    pub active_scripts_count: usize,
    pub total_scripts_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchResult {
    pub success: bool,
    pub message: String,
    pub pid: Option<u32>,
}

const CRITICAL_FILES: &[&str] = &[
    "gta_sa.exe",
    "arizona.asi",
    "anim/cuts.img",
    "models/gta3.img",
    "SAMP/SAMP.img",
    "frontend.zip",
    "data/script/script.img",
];

pub fn sanitize_nickname(raw: &str) -> String {
    raw.trim()
        .chars()
        .filter(|c| {
            c.is_ascii_alphanumeric()
                || matches!(c, '_' | '[' | ']' | '(' | ')' | '$' | '.' | '=' | '@')
        })
        .take(20)
        .collect()
}

pub fn validate_cdn(raw: &str) -> String {
    let trimmed = raw.trim();
    let valid = !trimmed.is_empty()
        && trimmed
            .split(',')
            .all(|part| !part.is_empty() && part.chars().all(|c| c.is_ascii_digit()));
    if valid {
        trimmed.to_string()
    } else {
        "1,1,1".to_string()
    }
}

pub fn build_launch_args(
    ip: &str,
    port: u16,
    nickname: &str,
    params: &LaunchParams,
) -> Vec<String> {
    let mut cmd = vec![
        "-c".to_string(),
        "-h".to_string(),
        ip.trim().to_string(),
        "-p".to_string(),
        port.to_string(),
        "-mem".to_string(),
        params.memory_mb.clamp(512, 8192).to_string(),
        "-n".to_string(),
        nickname.to_string(),
        "-cdn".to_string(),
        validate_cdn(&params.cdn),
        "-arizona".to_string(),
    ];

    let flags: [(bool, &str); 9] = [
        (params.widescreen, "-widescreen"),
        (params.allow_hdr, "-allow_hdr"),
        (params.enable_grass, "-enable_grass"),
        (params.weak_pc_ldo, "-ldo"),
        (params.seasons, "-seasons"),
        (params.auth_cef_enable, "-auth_cef_enable"),
        (params.autologin, "-x"),
        (params.modern_scale, "-modern_scale"),
        (params.show_dialog_ids, "-show_dialog_ids"),
    ];

    for (enabled, flag) in flags {
        if enabled {
            cmd.push(flag.to_string());
        }
    }

    if params.old_window {
        cmd.push("-old_window".to_string());
    } else if params.window_mode {
        cmd.push("-window".to_string());
    }

    cmd
}

pub fn inspect_game_directory(game_path: &str) -> GameCheckStatus {
    let norm = normalize_game_dir(game_path);
    if norm.is_empty() {
        return GameCheckStatus {
            valid: false,
            game_dir: String::new(),
            has_gta_exe: false,
            has_arizona_asi: false,
            has_moonloader: false,
            missing_critical: CRITICAL_FILES.iter().map(|s| (*s).to_string()).collect(),
            active_scripts_count: 0,
            total_scripts_count: 0,
        };
    }

    let dir = Path::new(&norm);
    let has_gta_exe = dir.join("gta_sa.exe").is_file();
    let has_arizona_asi = dir.join("arizona.asi").is_file();
    let ml_dir = dir.join("moonloader");
    let has_moonloader = ml_dir.is_dir();

    let missing_critical: Vec<String> = CRITICAL_FILES
        .iter()
        .filter(|rel| {
            !std::fs::metadata(dir.join(rel))
                .map(|m| m.is_file() && m.len() > 0)
                .unwrap_or(false)
        })
        .map(|s| (*s).to_string())
        .collect();

    let scripts = if has_moonloader {
        scan_moonloader_dir(&ml_dir)
    } else {
        Vec::new()
    };
    let active_scripts_count = scripts.iter().filter(|s| s.enabled).count();

    GameCheckStatus {
        valid: has_gta_exe && missing_critical.is_empty(),
        game_dir: norm,
        has_gta_exe,
        has_arizona_asi,
        has_moonloader,
        missing_critical,
        active_scripts_count,
        total_scripts_count: scripts.len(),
    }
}

#[cfg(windows)]
fn write_samp_registry(nickname: &str, mem_mb: u32) {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    if let Ok((key, _)) = RegKey::predef(HKEY_CURRENT_USER).create_subkey("Software\\SAMP") {
        let _ = key.set_value("PlayerName", &nickname);
        let _ = key.set_value("mem", &mem_mb);
    }
}

#[cfg(not(windows))]
fn write_samp_registry(_nickname: &str, _mem_mb: u32) {}

#[tauri::command]
pub fn check_game_dir(
    state: tauri::State<'_, AppState>,
    game_path_override: Option<String>,
) -> Result<GameCheckStatus, String> {
    let path = match game_path_override {
        Some(p) if !p.trim().is_empty() => p,
        _ => state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?
            .game_path
            .clone(),
    };
    Ok(inspect_game_directory(&path))
}

#[tauri::command]
pub async fn start_game(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    nickname: String,
    server_number: u32,
    server_ip: String,
    server_port: u16,
) -> Result<LaunchResult, String> {
    let clean_nick = sanitize_nickname(&nickname);
    if clean_nick.len() < 3 {
        return Ok(LaunchResult {
            success: false,
            message:
                "Введите корректный никнейм (минимум 3 латинских символа, например Name_Surname)"
                    .to_string(),
            pid: None,
        });
    }
    if server_ip.trim().is_empty() {
        return Ok(LaunchResult {
            success: false,
            message: "Не указан IP-адрес сервера".to_string(),
            pid: None,
        });
    }

    let (game_path, launch_params, minimize_to_tray) = {
        let guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        (
            guard.game_path.clone(),
            guard.launch_params.clone(),
            guard.behavior.minimize_to_tray_on_launch,
        )
    };

    let check = inspect_game_directory(&game_path);
    if !check.has_gta_exe {
        return Ok(LaunchResult {
            success: false,
            message: "Не найден gta_sa.exe — укажите папку с установленной Arizona RP в Настройках"
                .to_string(),
            pid: None,
        });
    }
    if !check.missing_critical.is_empty() {
        return Ok(LaunchResult {
            success: false,
            message: format!(
                "В папке игры не хватает критических файлов: {}",
                check.missing_critical.join(", ")
            ),
            pid: None,
        });
    }

    let args = build_launch_args(&server_ip, server_port, &clean_nick, &launch_params);
    write_samp_registry(&clean_nick, launch_params.memory_mb);

    let game_dir = PathBuf::from(&check.game_dir);
    let exe_path = game_dir.join("gta_sa.exe");

    let mut command = std::process::Command::new(&exe_path);
    command.args(&args).current_dir(&game_dir);

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = match command.spawn() {
        Ok(c) => c,
        Err(e) => {
            return Ok(LaunchResult {
                success: false,
                message: format!("Не удалось запустить gta_sa.exe: {e}"),
                pid: None,
            });
        }
    };

    let pid = child.id();

    // Brief 600ms startup probe to catch immediate crashes
    tokio::time::sleep(Duration::from_millis(600)).await;
    if let Ok(Some(status)) = child.try_wait() {
        if !status.success() {
            return Ok(LaunchResult {
                success: false,
                message: format!(
                    "Процесс gta_sa.exe завершился сразу после старта (код {:?})",
                    status.code()
                ),
                pid: None,
            });
        }
    }

    // Persist last nickname & server
    {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        guard.nickname = clean_nick.clone();
        guard.selected_server = server_number;
        let active_id = guard.active_profile_id.clone();
        if let Some(active) = guard.profiles.iter_mut().find(|p| p.id == active_id) {
            active.nickname = clean_nick.clone();
            active.server_number = server_number;
        }
        let _ = save_config_atomic(&state.config_path, &guard);
    }

    if minimize_to_tray {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.hide();
        }
    }

    Ok(LaunchResult {
        success: true,
        message: format!("Игра запущена для {clean_nick}"),
        pid: Some(pid),
    })
}

#[tauri::command]
pub async fn is_gta_running() -> Result<bool, String> {
    static SNAPSHOT: Mutex<Option<(Instant, bool)>> = Mutex::new(None);

    let cached = SNAPSHOT.lock().ok().and_then(|g| {
        let (ts, running) = (*g)?;
        (ts.elapsed() < Duration::from_millis(1200)).then_some(running)
    });
    if let Some(running) = cached {
        return Ok(running);
    }

    let running = tauri::async_runtime::spawn_blocking(|| {
        let mut sys = sysinfo::System::new();
        sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
        sys.processes().values().any(|p| {
            p.name()
                .to_string_lossy()
                .eq_ignore_ascii_case("gta_sa.exe")
        })
    })
    .await
    .map_err(|e| e.to_string())?;

    if let Ok(mut g) = SNAPSHOT.lock() {
        *g = Some((Instant::now(), running));
    }

    Ok(running)
}

#[tauri::command]
pub fn open_folder(path: String) -> Result<(), String> {
    let target = PathBuf::from(path.trim());
    if !target.exists() {
        return Err("Указанная папка не существует".to_string());
    }
    #[cfg(windows)]
    {
        std::process::Command::new("explorer")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("Не удалось открыть Проводник: {e}"))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_nickname_properly() {
        assert_eq!(sanitize_nickname("  Zukan_Kutuzov  "), "Zukan_Kutuzov");
        assert_eq!(sanitize_nickname("Bad Nick!@#Name"), "BadNick@Name");
        assert_eq!(
            sanitize_nickname("A_Very_Long_Nickname_Exceeding_Limit").len(),
            20
        );
    }

    #[test]
    fn builds_authentic_arizona_launch_args() {
        let params = LaunchParams {
            memory_mb: 2048,
            widescreen: true,
            autologin: true,
            window_mode: true,
            old_window: false,
            enable_grass: true,
            auth_cef_enable: true,
            weak_pc_ldo: false,
            allow_hdr: false,
            seasons: false,
            modern_scale: false,
            show_dialog_ids: false,
            cdn: "1,1,1".to_string(),
        };
        let args = build_launch_args("185.169.134.3", 7777, "Zukan_Kutuzov", &params);
        assert_eq!(
            args,
            vec![
                "-c",
                "-h",
                "185.169.134.3",
                "-p",
                "7777",
                "-mem",
                "2048",
                "-n",
                "Zukan_Kutuzov",
                "-cdn",
                "1,1,1",
                "-arizona",
                "-widescreen",
                "-enable_grass",
                "-auth_cef_enable",
                "-x",
                "-window"
            ]
        );
    }

    #[test]
    fn validates_cdn_fallback() {
        assert_eq!(validate_cdn("2,1,3"), "2,1,3");
        assert_eq!(validate_cdn("bad;cmd"), "1,1,1");
    }
}
