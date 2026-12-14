use crate::config::{normalize_game_dir, save_config_atomic, AppState, LaunchParams};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameCheckStatus {
    pub valid: bool,
    pub game_dir: String,
    pub has_gta_exe: bool,
    pub has_arizona_asi: bool,
    pub missing_critical: Vec<String>,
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
    client_user_id: &str,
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

    if !client_user_id.trim().is_empty() {
        cmd.push("-userId".to_string());
        cmd.push(client_user_id.trim().to_string());
    }

    // Window / Fullscreen mode aligned with official Arizona Games Launcher:
    // - old_window: classic `-old_window`
    // - window_mode: resizable window (`-window` only)
    // - default fullscreen with skip_monitor_dialog/modern_scale: `-window -modern_scale`
    //   (borderless fullscreen — prevents DirectX 9 multi-monitor "Выбор устройства" dialog)
    if params.old_window {
        cmd.push("-old_window".to_string());
    } else if params.window_mode {
        cmd.push("-window".to_string());
    } else if params.skip_monitor_dialog || params.modern_scale {
        cmd.push("-window".to_string());
        cmd.push("-modern_scale".to_string());
    }

    // Real Arizona RP flags verified against official Arizona Games Launcher:
    // - weak_pc_ldo (official `shitPc`) -> `-t` (disables `-trees_new` so low-PC mode takes effect)
    // - preload_ldo (official `preload`) -> `-ldo`
    // - new_graphics (official `newGraphics`) -> `-trees_new`
    // - old_resolution (official `oldResolution`) -> `-16bpp`
    let enable_new_trees = params.new_graphics && !params.weak_pc_ldo;
    let flags: [(bool, &str); 12] = [
        (params.widescreen, "-widescreen"),
        (params.weak_pc_ldo, "-t"),
        (params.preload_ldo, "-ldo"),
        (enable_new_trees, "-trees_new"),
        (params.old_resolution, "-16bpp"),
        (params.allow_hdr, "-allow_hdr"),
        (params.enable_grass, "-enable_grass"),
        (params.seasons, "-seasons"),
        (params.auth_cef_enable, "-auth_cef_enable"),
        (params.cef_dirty_rects, "-cef_dirty_rects"),
        (params.autologin, "-x"),
        (params.show_dialog_ids, "-show_dialog_ids"),
    ];

    for (enabled, flag) in flags {
        if enabled {
            cmd.push(flag.to_string());
        }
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
            missing_critical: CRITICAL_FILES.iter().map(|s| (*s).to_string()).collect(),
        };
    }

    let dir = Path::new(&norm);
    let has_gta_exe = dir.join("gta_sa.exe").is_file();
    let has_arizona_asi = dir.join("arizona.asi").is_file();

    let missing_critical: Vec<String> = CRITICAL_FILES
        .iter()
        .filter(|rel| {
            !std::fs::metadata(dir.join(rel))
                .map(|m| m.is_file() && m.len() > 0)
                .unwrap_or(false)
        })
        .map(|s| (*s).to_string())
        .collect();

    GameCheckStatus {
        valid: has_gta_exe && missing_critical.is_empty(),
        game_dir: norm,
        has_gta_exe,
        has_arizona_asi,
        missing_critical,
    }
}

#[cfg(windows)]
fn spawn_monitor_dialog_auto_confirm(target_pid: u32) {
    type Hwnd = *mut core::ffi::c_void;

    #[link(name = "user32")]
    extern "system" {
        fn EnumWindows(cb: unsafe extern "system" fn(Hwnd, isize) -> i32, lparam: isize) -> i32;
        fn GetWindowThreadProcessId(hwnd: Hwnd, pid: *mut u32) -> u32;
        fn IsWindowVisible(hwnd: Hwnd) -> i32;
        fn GetClassNameW(hwnd: Hwnd, buf: *mut u16, max_count: i32) -> i32;
        fn GetWindowTextW(hwnd: Hwnd, buf: *mut u16, max_count: i32) -> i32;
        fn GetDlgItem(hwnd: Hwnd, id: i32) -> Hwnd;
        fn PostMessageW(hwnd: Hwnd, msg: u32, wparam: usize, lparam: isize) -> i32;
    }

    struct SearchState {
        target_pid: u32,
        found_dialog: Hwnd,
    }

    unsafe extern "system" fn enum_cb(hwnd: Hwnd, lparam: isize) -> i32 {
        let state = &mut *(lparam as *mut SearchState);
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid != state.target_pid || IsWindowVisible(hwnd) == 0 {
            return 1;
        }
        let mut cls_buf = [0u16; 64];
        let cls_len = GetClassNameW(hwnd, cls_buf.as_mut_ptr(), cls_buf.len() as i32);
        if cls_len <= 0 {
            return 1;
        }
        let cls = String::from_utf16_lossy(&cls_buf[..cls_len as usize]);
        if cls != "#32770" {
            return 1;
        }
        let mut title_buf = [0u16; 256];
        let title_len = GetWindowTextW(hwnd, title_buf.as_mut_ptr(), title_buf.len() as i32);
        let title = if title_len > 0 {
            String::from_utf16_lossy(&title_buf[..title_len as usize]).to_lowercase()
        } else {
            String::new()
        };
        let is_device_dialog = title.contains("устройств")
            || title.contains("монитор")
            || title.contains("device")
            || title.contains("video mode")
            || title.contains("display");
        if is_device_dialog && !GetDlgItem(hwnd, 1).is_null() {
            state.found_dialog = hwnd;
            return 0;
        }
        1
    }

    std::thread::spawn(move || {
        const WM_COMMAND: u32 = 0x0111;
        const IDOK: usize = 1;
        for _ in 0..150 {
            let mut state = SearchState {
                target_pid,
                found_dialog: core::ptr::null_mut(),
            };
            unsafe {
                EnumWindows(enum_cb, (&mut state as *mut SearchState) as isize);
                if !state.found_dialog.is_null() {
                    PostMessageW(state.found_dialog, WM_COMMAND, IDOK, 0);
                    break;
                }
            }
            std::thread::sleep(Duration::from_millis(80));
        }
    });
}

#[cfg(not(windows))]
fn spawn_monitor_dialog_auto_confirm(_target_pid: u32) {}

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

pub async fn launch_game_for_state(
    state: &AppState,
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

    let (game_path, launch_params, client_user_id) = {
        let guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        (
            guard.game_path.clone(),
            guard.launch_params.clone(),
            guard.client_user_id.clone(),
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

    crate::playtime::ensure_moonloader_bridge(&check.game_dir, &state.config_dir);

    let args = build_launch_args(
        &server_ip,
        server_port,
        &clean_nick,
        &launch_params,
        &client_user_id,
    );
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
    if launch_params.skip_monitor_dialog {
        spawn_monitor_dialog_auto_confirm(pid);
    }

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

    if let Ok(mut last_srv) = state.last_launched_server.lock() {
        *last_srv = Some(server_number);
    }

    {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        guard.nickname = clean_nick.clone();
        guard.selected_server = server_number;
        let _ = save_config_atomic(&state.config_path, &guard);
    }

    Ok(LaunchResult {
        success: true,
        message: format!("Игра запущена для {clean_nick}"),
        pid: Some(pid),
    })
}

#[tauri::command]
pub async fn start_game(
    state: tauri::State<'_, AppState>,
    nickname: String,
    server_number: u32,
    server_ip: String,
    server_port: u16,
) -> Result<LaunchResult, String> {
    launch_game_for_state(&state, nickname, server_number, server_ip, server_port).await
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
            preload_ldo: false,
            new_graphics: true,
            old_resolution: false,
            allow_hdr: false,
            cef_dirty_rects: false,
            seasons: false,
            modern_scale: true,
            show_dialog_ids: false,
            skip_monitor_dialog: true,
            cdn: "1,1,1".to_string(),
        };
        let args = build_launch_args(
            "185.169.134.3",
            7777,
            "Zukan_Kutuzov",
            &params,
            "abc123fprint",
        );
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
                "-userId",
                "abc123fprint",
                "-window",
                "-widescreen",
                "-trees_new",
                "-enable_grass",
                "-auth_cef_enable",
                "-x",
            ]
        );
    }

    #[test]
    fn weak_pc_passes_t_and_disables_new_trees_and_default_fullscreen_uses_modern_scale() {
        let params = LaunchParams {
            weak_pc_ldo: true,
            new_graphics: true,
            preload_ldo: true,
            window_mode: false,
            old_window: false,
            skip_monitor_dialog: true,
            ..Default::default()
        };
        let args = build_launch_args("185.169.134.3", 7777, "Zukan_Kutuzov", &params, "");
        assert!(args.contains(&"-t".to_string()));
        assert!(args.contains(&"-ldo".to_string()));
        assert!(!args.contains(&"-trees_new".to_string()));
        assert!(args.contains(&"-window".to_string()));
        assert!(args.contains(&"-modern_scale".to_string()));
    }

    #[test]
    fn validates_cdn_fallback() {
        assert_eq!(validate_cdn("2,1,3"), "2,1,3");
        assert_eq!(validate_cdn("bad;cmd"), "1,1,1");
    }
}
