use crate::config::{normalize_game_dir, save_config_atomic, AppState, LaunchParams, SavedLogin};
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

/// Parses a GTA SA "Выбор устройства" resolution entry like
/// `"1920 x 1080 @ 165 (WIDESCREEN)"` or `"1920 x 1080 x 32"`.
pub fn parse_resolution_entry(text: &str) -> Option<(u32, u32, u32, bool)> {
    let lower = text.to_lowercase();
    let is_wide = lower.contains("widescreen") || lower.contains("16:9");
    let mut nums = Vec::new();
    let mut cur = String::new();
    for ch in lower.chars() {
        if ch.is_ascii_digit() {
            cur.push(ch);
        } else if !cur.is_empty() {
            if let Ok(v) = cur.parse::<u32>() {
                nums.push(v);
            }
            cur.clear();
        }
    }
    if !cur.is_empty() {
        if let Ok(v) = cur.parse::<u32>() {
            nums.push(v);
        }
    }
    if nums.len() < 2 {
        return None;
    }
    let w = nums[0];
    let h = nums[1];
    if w < 640 || h < 480 {
        return None;
    }
    let third = nums.get(2).copied().unwrap_or(60);
    let hz = if third >= 45 { third } else { 60 };
    Some((w, h, hz, is_wide))
}

/// Picks the best resolution ComboBox index matching the monitor's native (width, height),
/// preferring exact match -> highest refresh rate -> widescreen.
pub fn pick_best_resolution_index(items: &[String], native_w: u32, native_h: u32) -> Option<usize> {
    let mut best_exact: Option<(usize, u32, bool)> = None;
    let mut best_fallback: Option<(usize, u64, u32)> = None;

    for (idx, item) in items.iter().enumerate() {
        let Some((w, h, hz, is_wide)) = parse_resolution_entry(item) else {
            continue;
        };
        if w == native_w && h == native_h {
            let better = match best_exact {
                None => true,
                Some((_, best_hz, best_wide)) => {
                    hz > best_hz || (hz == best_hz && is_wide && !best_wide)
                }
            };
            if better {
                best_exact = Some((idx, hz, is_wide));
            }
        } else if w <= native_w && h <= native_h {
            let area = u64::from(w) * u64::from(h);
            let better = match best_fallback {
                None => true,
                Some((_, best_area, best_hz)) => {
                    area > best_area || (area == best_area && hz > best_hz)
                }
            };
            if better {
                best_fallback = Some((idx, area, hz));
            }
        }
    }

    best_exact
        .map(|(idx, _, _)| idx)
        .or_else(|| best_fallback.map(|(idx, _, _)| idx))
}

#[cfg(windows)]
fn get_primary_monitor_native_mode() -> (u32, u32, u32) {
    #[repr(C)]
    struct DevModeW {
        dm_device_name: [u16; 32],
        dm_spec_version: u16,
        dm_driver_version: u16,
        dm_size: u16,
        dm_driver_extra: u16,
        dm_fields: u32,
        dm_position_x: i32,
        dm_position_y: i32,
        dm_display_orientation: u32,
        dm_display_fixed_output: u32,
        dm_color: i16,
        dm_duplex: i16,
        dm_y_resolution: i16,
        dm_tt_option: i16,
        dm_collate: i16,
        dm_form_name: [u16; 32],
        dm_log_pixels: u16,
        dm_bits_per_pel: u32,
        dm_pels_width: u32,
        dm_pels_height: u32,
        dm_display_flags: u32,
        dm_display_frequency: u32,
        dm_icm_method: u32,
        dm_icm_intent: u32,
        dm_media_type: u32,
        dm_dither_type: u32,
        dm_reserved1: u32,
        dm_reserved2: u32,
        dm_panning_width: u32,
        dm_panning_height: u32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn EnumDisplaySettingsW(
            device_name: *const u16,
            mode_num: u32,
            dev_mode: *mut DevModeW,
        ) -> i32;
    }

    const ENUM_CURRENT_SETTINGS: u32 = u32::MAX;
    let mut dm: DevModeW = unsafe { core::mem::zeroed() };
    dm.dm_size = core::mem::size_of::<DevModeW>() as u16;
    let ok = unsafe { EnumDisplaySettingsW(core::ptr::null(), ENUM_CURRENT_SETTINGS, &mut dm) };
    if ok != 0 && dm.dm_pels_width >= 640 && dm.dm_pels_height >= 480 {
        let hz = if dm.dm_display_frequency >= 50 {
            dm.dm_display_frequency
        } else {
            60
        };
        (dm.dm_pels_width, dm.dm_pels_height, hz)
    } else {
        (1920, 1080, 60)
    }
}

#[cfg(not(windows))]
fn get_primary_monitor_native_mode() -> (u32, u32, u32) {
    (1920, 1080, 60)
}

#[cfg(windows)]
fn spawn_monitor_dialog_auto_confirm(target_pid: u32, native_w: u32, native_h: u32) {
    type Hwnd = *mut core::ffi::c_void;

    #[repr(C)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn EnumWindows(cb: unsafe extern "system" fn(Hwnd, isize) -> i32, lparam: isize) -> i32;
        fn EnumChildWindows(
            parent: Hwnd,
            cb: unsafe extern "system" fn(Hwnd, isize) -> i32,
            lparam: isize,
        ) -> i32;
        fn GetWindowThreadProcessId(hwnd: Hwnd, pid: *mut u32) -> u32;
        fn IsWindowVisible(hwnd: Hwnd) -> i32;
        fn GetClassNameW(hwnd: Hwnd, buf: *mut u16, max_count: i32) -> i32;
        fn GetWindowTextW(hwnd: Hwnd, buf: *mut u16, max_count: i32) -> i32;
        fn GetWindowRect(hwnd: Hwnd, rect: *mut Rect) -> i32;
        fn GetDlgItem(hwnd: Hwnd, id: i32) -> Hwnd;
        fn GetDlgCtrlID(hwnd: Hwnd) -> i32;
        fn SendMessageW(hwnd: Hwnd, msg: u32, wparam: usize, lparam: isize) -> isize;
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

    unsafe extern "system" fn enum_combos_cb(hwnd: Hwnd, lparam: isize) -> i32 {
        let list = &mut *(lparam as *mut Vec<(i32, Hwnd)>);
        let mut cls_buf = [0u16; 64];
        let cls_len = GetClassNameW(hwnd, cls_buf.as_mut_ptr(), cls_buf.len() as i32);
        if cls_len > 0 {
            let cls = String::from_utf16_lossy(&cls_buf[..cls_len as usize]);
            if cls.eq_ignore_ascii_case("ComboBox") {
                let mut rect = Rect {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                GetWindowRect(hwnd, &mut rect);
                list.push((rect.top, hwnd));
            }
        }
        1
    }

    std::thread::spawn(move || {
        const WM_COMMAND: u32 = 0x0111;
        const IDOK: usize = 1;
        const CB_GETCOUNT: u32 = 0x0146;
        const CB_GETLBTEXT: u32 = 0x0148;
        const CB_GETLBTEXTLEN: u32 = 0x0149;
        const CB_SETCURSEL: u32 = 0x014E;
        const CBN_SELCHANGE: usize = 1;

        for _ in 0..150 {
            let mut state = SearchState {
                target_pid,
                found_dialog: core::ptr::null_mut(),
            };
            unsafe {
                EnumWindows(enum_cb, (&mut state as *mut SearchState) as isize);
                if !state.found_dialog.is_null() {
                    let dlg = state.found_dialog;
                    // Select native desktop resolution (highest Hz, widescreen) in ComboBox #2 before OK
                    let mut combos: Vec<(i32, Hwnd)> = Vec::new();
                    EnumChildWindows(
                        dlg,
                        enum_combos_cb,
                        (&mut combos as *mut Vec<(i32, Hwnd)>) as isize,
                    );
                    combos.sort_by_key(|(top, _)| *top);
                    if let Some(&(_, res_combo)) = combos.last() {
                        let count = SendMessageW(res_combo, CB_GETCOUNT, 0, 0);
                        if count > 0 && count < 512 {
                            let mut items = Vec::with_capacity(count as usize);
                            for i in 0..count as usize {
                                let len = SendMessageW(res_combo, CB_GETLBTEXTLEN, i, 0);
                                if len > 0 && len < 256 {
                                    let mut buf = vec![0u16; (len as usize) + 2];
                                    let got = SendMessageW(
                                        res_combo,
                                        CB_GETLBTEXT,
                                        i,
                                        buf.as_mut_ptr() as isize,
                                    );
                                    if got > 0 {
                                        let slice_len = (got as usize).min(buf.len());
                                        items.push(String::from_utf16_lossy(&buf[..slice_len]));
                                        continue;
                                    }
                                }
                                items.push(String::new());
                            }
                            if let Some(best_idx) =
                                pick_best_resolution_index(&items, native_w, native_h)
                            {
                                SendMessageW(res_combo, CB_SETCURSEL, best_idx, 0);
                                let ctrl_id = GetDlgCtrlID(res_combo) as usize;
                                let wp = (CBN_SELCHANGE << 16) | (ctrl_id & 0xFFFF);
                                SendMessageW(dlg, WM_COMMAND, wp, res_combo as isize);
                                std::thread::sleep(Duration::from_millis(60));
                            }
                        }
                    }

                    PostMessageW(dlg, WM_COMMAND, IDOK, 0);
                    break;
                }
            }
            std::thread::sleep(Duration::from_millis(80));
        }
    });
}

#[cfg(not(windows))]
fn spawn_monitor_dialog_auto_confirm(_target_pid: u32, _native_w: u32, _native_h: u32) {}

/// Resolves the effective autologin password for a (nickname, server_number) launch:
/// 1) If autologin is disabled -> empty.
/// 2) Explicit override password if provided & non-empty.
/// 3) SavedLogin matching (server_number, nickname) with non-empty unique password.
/// 4) Fallback to default `launch_params.autologin_password`.
pub fn resolve_effective_autologin_password(
    params: &LaunchParams,
    saved_logins: &[SavedLogin],
    nickname: &str,
    server_number: u32,
    password_override: Option<&str>,
) -> String {
    if !params.autologin {
        return String::new();
    }
    if let Some(ov) = password_override {
        let t = ov.trim();
        if !t.is_empty() {
            return t.to_string();
        }
    }
    let clean_nick = nickname.trim();
    if let Some(matched) = saved_logins.iter().find(|entry| {
        entry.server_number == server_number
            && entry.nickname.trim().eq_ignore_ascii_case(clean_nick)
            && !entry.autologin_password.trim().is_empty()
    }) {
        return matched.autologin_password.trim().to_string();
    }
    params.autologin_password.trim().to_string()
}

#[cfg(windows)]
#[allow(clippy::too_many_arguments)]
fn write_samp_and_arizona_registry(
    nickname: &str,
    mem_mb: u32,
    exe_path: &Path,
    server_ip: &str,
    server_port: u16,
    params: &LaunchParams,
    effective_autologin_password: &str,
    clear_server_ng_autologin_if_empty: bool,
    native_mode: (u32, u32, u32),
) {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);

    // 1. Update HKCU\Software\SAMP including exact gta_sa_exe so multi-install PCs launch the chosen folder
    if let Ok((key, _)) = hkcu.create_subkey("Software\\SAMP") {
        let _ = key.set_value("PlayerName", &nickname);
        let _ = key.set_value("mem", &mem_mb);
        let exe_str = exe_path.to_string_lossy().to_string();
        let _ = key.set_value("gta_sa_exe", &exe_str);
    }

    // 2. Sync native primary monitor resolution into ARIZONA GAMES\Settings\arizona.set when skipping monitor dialog
    if params.skip_monitor_dialog {
        let (nw, nh, nhz) = native_mode;
        if let Ok((set_key, _)) =
            hkcu.create_subkey("Software\\ARIZONA GAMES\\Settings\\arizona.set")
        {
            let _ = set_key.set_value("ResolutionWidth", &nw);
            let _ = set_key.set_value("ResolutionHeight", &nh);
            let _ = set_key.set_value("ResolutionRefreshRate", &nhz);
        }
    }

    // 3. Write effective autologin password (per-account unique or default) to Arizona's native registry keys
    let pass = effective_autologin_password.trim();
    let ip_port = format!("{}:{server_port}", server_ip.trim());
    if params.autologin && !pass.is_empty() {
        if let Ok((ng_key, _)) = hkcu.create_subkey("Software\\ARIZONA GAMES\\NG\\AutoLogin") {
            let _ = ng_key.set_value(&ip_port, &pass);
        }
        if let Ok((legacy_key, _)) = hkcu.create_subkey("Software\\ARIZONA GAMES\\AutoLogin") {
            let _ = legacy_key.set_value(nickname, &pass);
        }
    } else if params.autologin && clear_server_ng_autologin_if_empty {
        // Prevent leaking another account's unique password on the same server when this account has none
        if let Ok((ng_key, _)) = hkcu.create_subkey("Software\\ARIZONA GAMES\\NG\\AutoLogin") {
            let _ = ng_key.set_value(&ip_port, &"");
        }
    }
}

#[cfg(not(windows))]
#[allow(clippy::too_many_arguments)]
fn write_samp_and_arizona_registry(
    _nickname: &str,
    _mem_mb: u32,
    _exe_path: &Path,
    _server_ip: &str,
    _server_port: u16,
    _params: &LaunchParams,
    _effective_autologin_password: &str,
    _clear_server_ng_autologin_if_empty: bool,
    _native_mode: (u32, u32, u32),
) {
}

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
    game_path_override: Option<String>,
    autologin_password_override: Option<String>,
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

    let (stored_game_path, launch_params, client_user_id, saved_logins) = {
        let guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        (
            guard.game_path.clone(),
            guard.launch_params.clone(),
            guard.client_user_id.clone(),
            guard.saved_logins.clone(),
        )
    };

    let effective_autologin_password = resolve_effective_autologin_password(
        &launch_params,
        &saved_logins,
        &clean_nick,
        server_number,
        autologin_password_override.as_deref(),
    );
    let any_unique_pass_on_server = saved_logins.iter().any(|entry| {
        entry.server_number == server_number && !entry.autologin_password.trim().is_empty()
    });

    let game_path = game_path_override
        .map(|s| normalize_game_dir(&s))
        .filter(|s| !s.is_empty())
        .unwrap_or(stored_game_path);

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
    crate::playtime::write_autologin_helper_state(
        &state.config_dir,
        launch_params.autologin,
        &clean_nick,
        &effective_autologin_password,
    );

    let game_dir = PathBuf::from(&check.game_dir);
    let exe_path = game_dir.join("gta_sa.exe");
    let native_mode = get_primary_monitor_native_mode();

    let args = build_launch_args(
        &server_ip,
        server_port,
        &clean_nick,
        &launch_params,
        &client_user_id,
    );
    write_samp_and_arizona_registry(
        &clean_nick,
        launch_params.memory_mb,
        &exe_path,
        &server_ip,
        server_port,
        &launch_params,
        &effective_autologin_password,
        any_unique_pass_on_server,
        native_mode,
    );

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
        spawn_monitor_dialog_auto_confirm(pid, native_mode.0, native_mode.1);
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
    if let Ok(mut phase_guard) = state.game_phase.lock() {
        if *phase_guard == "idle" {
            *phase_guard = "starting".to_string();
        }
    }

    {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        guard.game_path = check.game_dir.clone();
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
    game_path: Option<String>,
    autologin_password: Option<String>,
) -> Result<LaunchResult, String> {
    launch_game_for_state(
        &state,
        nickname,
        server_number,
        server_ip,
        server_port,
        game_path,
        autologin_password,
    )
    .await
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
    if !target.is_dir() {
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
            autologin_password: String::new(),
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

    #[test]
    fn picks_exact_full_hd_highest_refresh_rate_in_device_dialog() {
        let items = vec![
            "800 x 600 @ 60".to_string(),
            "1280 x 720 @ 60 (WIDESCREEN)".to_string(),
            "1920 x 1080 @ 60 (WIDESCREEN)".to_string(),
            "1920 x 1080 @ 165 (WIDESCREEN)".to_string(),
            "1600 x 900 @ 144 (WIDESCREEN)".to_string(),
        ];
        assert_eq!(pick_best_resolution_index(&items, 1920, 1080), Some(3));
        assert_eq!(pick_best_resolution_index(&items, 1280, 720), Some(1));
    }

    #[test]
    fn resolves_unique_saved_login_password_before_default() {
        let params = LaunchParams {
            autologin: true,
            autologin_password: "default_pass".to_string(),
            ..Default::default()
        };
        let saved = vec![
            SavedLogin {
                id: "1".to_string(),
                nickname: "Zukan_Kutuzov".to_string(),
                server_number: 8,
                autologin_password: "unique_rr_pass".to_string(),
            },
            SavedLogin {
                id: "2".to_string(),
                nickname: "Kutuzov_Twink".to_string(),
                server_number: 8,
                autologin_password: String::new(),
            },
        ];

        assert_eq!(
            resolve_effective_autologin_password(&params, &saved, "zukan_kutuzov", 8, None),
            "unique_rr_pass"
        );
        assert_eq!(
            resolve_effective_autologin_password(&params, &saved, "Kutuzov_Twink", 8, None),
            "default_pass"
        );
        assert_eq!(
            resolve_effective_autologin_password(&params, &saved, "Other_Player", 1, None),
            "default_pass"
        );

        let disabled = LaunchParams {
            autologin: false,
            autologin_password: "default_pass".to_string(),
            ..Default::default()
        };
        assert_eq!(
            resolve_effective_autologin_password(&disabled, &saved, "Zukan_Kutuzov", 8, None),
            ""
        );
    }

    #[test]
    fn open_folder_rejects_regular_files_and_missing_paths() {
        let dir = std::env::temp_dir().join("az_kutuzov_open_folder_test");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("mkdir");
        let file = dir.join("not_a_dir.exe");
        std::fs::write(&file, b"mz").expect("write file");

        assert!(open_folder(file.to_string_lossy().to_string()).is_err());
        assert!(open_folder(dir.join("nonexistent").to_string_lossy().to_string()).is_err());

        let _ = std::fs::remove_dir_all(&dir);
    }
}
