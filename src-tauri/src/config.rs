use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

pub const APP_DATA_DIR_NAME: &str = "Arizona Launcher by Kutuzov";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SavedLogin {
    pub id: String,
    pub nickname: String,
    pub server_number: u32,
    #[serde(default)]
    pub autologin_password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InstalledModRecord {
    #[serde(default)]
    pub version: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub files: Vec<String>,
    #[serde(default)]
    pub replaced: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LaunchParams {
    #[serde(default = "default_memory_mb")]
    pub memory_mb: u32,
    #[serde(default = "default_true")]
    pub widescreen: bool,
    #[serde(default = "default_true")]
    pub autologin: bool,
    #[serde(default)]
    pub autologin_password: String,
    #[serde(default)]
    pub window_mode: bool,
    #[serde(default)]
    pub old_window: bool,
    #[serde(default = "default_true")]
    pub enable_grass: bool,
    #[serde(default = "default_true")]
    pub auth_cef_enable: bool,
    /// Official `shitPc` -> `-t` (Режим слабого ПК)
    #[serde(default)]
    pub weak_pc_ldo: bool,
    /// Official `preload` -> `-ldo` (Предзагрузка)
    #[serde(default)]
    pub preload_ldo: bool,
    /// Official `newGraphics` -> `-trees_new` (Новые текстуры)
    #[serde(default = "default_true")]
    pub new_graphics: bool,
    /// Official `oldResolution` -> `-16bpp` (Устаревшие разрешения)
    #[serde(default)]
    pub old_resolution: bool,
    /// Official `hdrResolution` -> `-allow_hdr`
    #[serde(default)]
    pub allow_hdr: bool,
    /// Official `cefDirtyRects` -> `-cef_dirty_rects`
    #[serde(default)]
    pub cef_dirty_rects: bool,
    #[serde(default)]
    pub seasons: bool,
    #[serde(default = "default_true")]
    pub modern_scale: bool,
    #[serde(default)]
    pub show_dialog_ids: bool,
    /// Automatically skip GTA SA multi-monitor "Выбор устройства" dialog on launch
    #[serde(default = "default_true")]
    pub skip_monitor_dialog: bool,
    #[serde(default = "default_cdn")]
    pub cdn: String,
}

fn default_memory_mb() -> u32 {
    2048
}

fn default_true() -> bool {
    true
}

fn default_cdn() -> String {
    "1,1,1".to_string()
}

impl Default for LaunchParams {
    fn default() -> Self {
        Self {
            memory_mb: default_memory_mb(),
            widescreen: true,
            autologin: true,
            autologin_password: String::new(),
            window_mode: false,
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
            cdn: default_cdn(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppearanceConfig {
    #[serde(default = "default_wallpaper_id")]
    pub wallpaper_id: String,
    #[serde(default)]
    pub winter_mode: bool,
    #[serde(default)]
    pub compact_mode: bool,
    #[serde(default = "default_true")]
    pub show_season_on_home: bool,
}

fn default_wallpaper_id() -> String {
    "mountain-dusk".to_string()
}

impl Default for AppearanceConfig {
    fn default() -> Self {
        Self {
            wallpaper_id: default_wallpaper_id(),
            winter_mode: false,
            compact_mode: false,
            show_season_on_home: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LauncherConfig {
    #[serde(default)]
    pub game_path: String,
    #[serde(default)]
    pub nickname: String,
    #[serde(default = "default_server")]
    pub selected_server: u32,
    #[serde(default)]
    pub favorite_servers: Vec<u32>,
    #[serde(default)]
    pub saved_logins: Vec<SavedLogin>,
    #[serde(default)]
    pub installed_mods: HashMap<String, InstalledModRecord>,
    #[serde(default)]
    pub server_playtime_secs: HashMap<u32, u64>,
    #[serde(default)]
    pub auto_update_on_launch: bool,
    #[serde(default = "default_true")]
    pub use_official_settings: bool,
    #[serde(default)]
    pub official_overrides: Vec<String>,
    #[serde(default)]
    pub client_user_id: String,
    #[serde(default)]
    pub last_exe_dir: String,
    #[serde(default)]
    pub launch_params: LaunchParams,
    #[serde(default)]
    pub appearance: AppearanceConfig,
}

fn default_server() -> u32 {
    1
}

impl Default for LauncherConfig {
    fn default() -> Self {
        Self {
            game_path: String::new(),
            nickname: String::new(),
            selected_server: default_server(),
            favorite_servers: Vec::new(),
            saved_logins: Vec::new(),
            installed_mods: HashMap::new(),
            server_playtime_secs: HashMap::new(),
            auto_update_on_launch: false,
            use_official_settings: true,
            official_overrides: Vec::new(),
            client_user_id: String::new(),
            last_exe_dir: String::new(),
            launch_params: LaunchParams::default(),
            appearance: AppearanceConfig::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OfficialImportResult {
    pub found: bool,
    pub fprint: Option<String>,
    pub game_path: Option<String>,
    pub nickname: Option<String>,
    pub selected_server: Option<u32>,
    pub memory_mb: Option<u32>,
    pub widescreen: Option<bool>,
    pub autologin: Option<bool>,
    pub window_mode: Option<bool>,
    pub enable_grass: Option<bool>,
    pub auth_cef_enable: Option<bool>,
    pub weak_pc_ldo: Option<bool>,
    pub preload_ldo: Option<bool>,
    pub new_graphics: Option<bool>,
    pub old_resolution: Option<bool>,
    pub allow_hdr: Option<bool>,
    pub cef_dirty_rects: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OfficialSyncToggleResult {
    pub official_found: bool,
    pub config: LauncherConfig,
}

pub struct AppState {
    pub config: Mutex<LauncherConfig>,
    pub config_dir: PathBuf,
    pub config_path: PathBuf,
    pub update_cancel: Arc<AtomicBool>,
    pub last_launched_server: Mutex<Option<u32>>,
    pub active_playing_server: Mutex<Option<u32>>,
    pub game_phase: Mutex<String>,
}

impl AppState {
    pub fn init() -> Self {
        let config_dir = resolve_config_dir();
        let config_path = config_dir.join("config.json");
        let mut config = load_config_from_disk(&config_path).unwrap_or_default();

        let mut dirty = false;
        let official = read_official_launcher_settings();

        // If Kutuzov Launcher was installed into a new directory containing an Arizona RP client,
        // automatically bind to THAT Arizona folder (supports 2+ Arizona installations on one PC).
        if let Some(exe_dir) = current_exe_dir_string() {
            if config.last_exe_dir != exe_dir {
                config.last_exe_dir = exe_dir;
                dirty = true;
                if let Some(adjacent) = detect_adjacent_game_dir() {
                    if config.game_path != adjacent {
                        config.game_path = adjacent;
                    }
                }
            }
        }

        if config.client_user_id.trim().is_empty() {
            if let Some(fp) = official
                .as_ref()
                .and_then(|o| o.fprint.as_ref())
                .filter(|s| !s.trim().is_empty())
            {
                config.client_user_id = fp.trim().to_string();
            } else {
                config.client_user_id = generate_stable_user_id(&config_dir);
            }
            dirty = true;
        }

        if config.use_official_settings {
            if let Some(ref imported) = official {
                if apply_official_defaults_with_overrides(&mut config, imported) {
                    dirty = true;
                }
            }
        }

        if config.game_path.trim().is_empty() {
            if let Some(detected) = auto_detect_game_dir() {
                config.game_path = detected;
                dirty = true;
            }
        }
        if config.nickname.trim().is_empty() {
            if let Some(ref imported) = official {
                if let Some(ref nick) = imported.nickname {
                    if !nick.trim().is_empty() {
                        config.nickname = nick.clone();
                        dirty = true;
                    }
                }
                if config.game_path.trim().is_empty() {
                    if let Some(ref gp) = imported.game_path {
                        config.game_path = gp.clone();
                        dirty = true;
                    }
                }
            }
        }
        if dirty {
            let _ = save_config_atomic(&config_path, &config);
        }

        Self {
            config: Mutex::new(config),
            config_dir,
            config_path,
            update_cancel: Arc::new(AtomicBool::new(false)),
            last_launched_server: Mutex::new(None),
            active_playing_server: Mutex::new(None),
            game_phase: Mutex::new("idle".to_string()),
        }
    }
}

pub fn resolve_config_dir() -> PathBuf {
    let base = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    base.join(APP_DATA_DIR_NAME)
}

pub fn load_config_from_disk(path: &Path) -> Option<LauncherConfig> {
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str::<LauncherConfig>(&raw).ok()
}

pub fn save_config_atomic(path: &Path, config: &LauncherConfig) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Не удалось создать папку конфига: {e}"))?;
    }
    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Ошибка сериализации конфига: {e}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|e| format!("Ошибка записи временного конфига: {e}"))?;
    fs::rename(&tmp_path, path).map_err(|e| format!("Ошибка сохранения конфига: {e}"))?;
    Ok(())
}

pub fn normalize_game_dir(raw: &str) -> String {
    let trimmed = raw.trim().trim_matches('"');
    if trimmed.is_empty() {
        return String::new();
    }
    let p = Path::new(trimmed);
    if p.file_name()
        .is_some_and(|name| name.to_string_lossy().eq_ignore_ascii_case("gta_sa.exe"))
    {
        return p
            .parent()
            .map(|parent| parent.to_string_lossy().to_string())
            .unwrap_or_default();
    }
    if p.join("bin").join("arizona").join("gta_sa.exe").is_file() && !p.join("gta_sa.exe").is_file()
    {
        return p.join("bin").join("arizona").to_string_lossy().to_string();
    }
    trimmed.to_string()
}

pub fn current_exe_dir_string() -> Option<String> {
    std::env::current_exe()
        .ok()?
        .parent()
        .map(|d| d.to_string_lossy().to_string())
}

pub fn detect_adjacent_game_dir() -> Option<String> {
    let exe_path = std::env::current_exe().ok()?;
    let exe_dir = exe_path.parent()?;
    let mut local_candidates = vec![exe_dir.to_path_buf(), exe_dir.join("bin").join("arizona")];
    if let Some(parent) = exe_dir.parent() {
        local_candidates.push(parent.to_path_buf());
        local_candidates.push(parent.join("bin").join("arizona"));
        if let Some(grandparent) = parent.parent() {
            local_candidates.push(grandparent.to_path_buf());
            local_candidates.push(grandparent.join("bin").join("arizona"));
        }
    }
    for cand in local_candidates {
        if cand.join("gta_sa.exe").is_file() {
            return Some(cand.to_string_lossy().to_string());
        }
    }
    None
}

pub fn auto_detect_game_dir() -> Option<String> {
    // Priority 1: Check relative to where Arizona Launcher by Kutuzov itself is installed
    // (supports multiple Arizona RP installations on the same PC!).
    if let Some(adjacent) = detect_adjacent_game_dir() {
        return Some(adjacent);
    }

    // Priority 2: Official Arizona launcher settings.json
    if let Some(imported) = read_official_launcher_settings() {
        if let Some(gp) = imported.game_path {
            let norm = normalize_game_dir(&gp);
            if Path::new(&norm).join("gta_sa.exe").is_file() {
                return Some(norm);
            }
        }
    }

    let candidates = [
        r"C:\Games\Arizona launcher",
        r"C:\Games\Arizona Games Launcher\bin\arizona",
        r"C:\Arizona Games Launcher\bin\arizona",
        r"D:\Games\Arizona launcher",
        r"D:\Games\Arizona Games Launcher\bin\arizona",
        r"D:\Arizona Games Launcher\bin\arizona",
    ];
    for cand in candidates {
        let p = Path::new(cand);
        if p.join("gta_sa.exe").is_file() {
            return Some(cand.to_string());
        }
    }
    None
}

pub fn parse_official_settings_json(raw: &str) -> Option<OfficialImportResult> {
    let root: serde_json::Value = serde_json::from_str(raw).ok()?;
    let az = root.get("arizona")?;

    let fprint = root
        .get("fprint")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let game_path = az
        .get("gamePath")
        .and_then(|v| v.as_str())
        .map(normalize_game_dir)
        .filter(|s| !s.is_empty());
    let nickname = az
        .get("userName")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let selected_server = az
        .get("lastSelectedServerId")
        .and_then(|v| v.as_u64())
        .map(|n| n as u32);
    let memory_mb = az
        .get("memory")
        .and_then(|m| m.get("value"))
        .and_then(|v| v.as_u64())
        .map(|n| n as u32);

    let find_opt = |id: &str| -> Option<bool> {
        az.get("options")?
            .as_array()?
            .iter()
            .find(|item| item.get("id").and_then(|v| v.as_str()) == Some(id))
            .and_then(|item| item.get("value"))
            .and_then(|v| v.as_bool())
    };

    Some(OfficialImportResult {
        found: true,
        fprint,
        game_path,
        nickname,
        selected_server,
        memory_mb,
        widescreen: find_opt("wideScreen"),
        autologin: find_opt("autoLogin"),
        window_mode: find_opt("windowed"),
        enable_grass: find_opt("grass"),
        auth_cef_enable: find_opt("authCef"),
        weak_pc_ldo: find_opt("shitPc"),
        preload_ldo: find_opt("preload"),
        new_graphics: find_opt("newGraphics"),
        old_resolution: find_opt("oldResolution"),
        allow_hdr: find_opt("hdrResolution"),
        cef_dirty_rects: find_opt("cefDirtyRects"),
    })
}

fn generate_stable_user_id(config_dir: &Path) -> String {
    use md5::{Digest, Md5};
    let mut h1 = Md5::new();
    h1.update(b"kutuzov-arizona-uid-1:");
    h1.update(config_dir.to_string_lossy().as_bytes());
    let mut h2 = Md5::new();
    h2.update(b"kutuzov-arizona-uid-2:");
    h2.update(config_dir.to_string_lossy().as_bytes());
    let d1 = h1.finalize();
    let d2 = h2.finalize();
    let mut out = String::with_capacity(64);
    for b in d1.iter().chain(d2.iter()) {
        out.push_str(&format!("{b:02x}"));
    }
    out
}

pub fn apply_official_defaults_with_overrides(
    cfg: &mut LauncherConfig,
    imported: &OfficialImportResult,
) -> bool {
    let mut changed = false;
    let is_overridden = |key: &str, list: &[String]| list.iter().any(|k| k == key);

    if let Some(ref fp) = imported.fprint {
        if !fp.trim().is_empty() && cfg.client_user_id != *fp {
            cfg.client_user_id = fp.clone();
            changed = true;
        }
    }
    // Note: Never overwrite an already-configured game_path so multi-install setups stay pinned to the user's folder.
    if cfg.game_path.trim().is_empty() && !is_overridden("gamePath", &cfg.official_overrides) {
        if let Some(ref gp) = imported.game_path {
            if !gp.is_empty() {
                cfg.game_path = gp.clone();
                changed = true;
            }
        }
    }
    if !is_overridden("memoryMb", &cfg.official_overrides) {
        if let Some(mem) = imported.memory_mb {
            let clamped = mem.clamp(512, 8192);
            if cfg.launch_params.memory_mb != clamped {
                cfg.launch_params.memory_mb = clamped;
                changed = true;
            }
        }
    }
    macro_rules! sync_bool {
        ($key:expr, $src:expr, $dst:expr) => {
            if !is_overridden($key, &cfg.official_overrides) {
                if let Some(v) = $src {
                    if $dst != v {
                        $dst = v;
                        changed = true;
                    }
                }
            }
        };
    }
    sync_bool!(
        "widescreen",
        imported.widescreen,
        cfg.launch_params.widescreen
    );
    sync_bool!("autologin", imported.autologin, cfg.launch_params.autologin);
    sync_bool!(
        "windowMode",
        imported.window_mode,
        cfg.launch_params.window_mode
    );
    sync_bool!(
        "enableGrass",
        imported.enable_grass,
        cfg.launch_params.enable_grass
    );
    sync_bool!(
        "authCefEnable",
        imported.auth_cef_enable,
        cfg.launch_params.auth_cef_enable
    );
    sync_bool!(
        "weakPcLdo",
        imported.weak_pc_ldo,
        cfg.launch_params.weak_pc_ldo
    );
    sync_bool!(
        "preloadLdo",
        imported.preload_ldo,
        cfg.launch_params.preload_ldo
    );
    sync_bool!(
        "newGraphics",
        imported.new_graphics,
        cfg.launch_params.new_graphics
    );
    sync_bool!(
        "oldResolution",
        imported.old_resolution,
        cfg.launch_params.old_resolution
    );
    sync_bool!("allowHdr", imported.allow_hdr, cfg.launch_params.allow_hdr);
    sync_bool!(
        "cefDirtyRects",
        imported.cef_dirty_rects,
        cfg.launch_params.cef_dirty_rects
    );

    changed
}

fn record_local_overrides(prev: &LauncherConfig, next: &mut LauncherConfig) {
    if !next.use_official_settings {
        return;
    }
    let mut mark = |key: &str| {
        if !next.official_overrides.iter().any(|k| k == key) {
            next.official_overrides.push(key.to_string());
        }
    };
    if prev.game_path != next.game_path {
        mark("gamePath");
    }
    if prev.launch_params.memory_mb != next.launch_params.memory_mb {
        mark("memoryMb");
    }
    if prev.launch_params.widescreen != next.launch_params.widescreen {
        mark("widescreen");
    }
    if prev.launch_params.autologin != next.launch_params.autologin {
        mark("autologin");
    }
    if prev.launch_params.window_mode != next.launch_params.window_mode {
        mark("windowMode");
    }
    if prev.launch_params.enable_grass != next.launch_params.enable_grass {
        mark("enableGrass");
    }
    if prev.launch_params.auth_cef_enable != next.launch_params.auth_cef_enable {
        mark("authCefEnable");
    }
    if prev.launch_params.weak_pc_ldo != next.launch_params.weak_pc_ldo {
        mark("weakPcLdo");
    }
    if prev.launch_params.preload_ldo != next.launch_params.preload_ldo {
        mark("preloadLdo");
    }
    if prev.launch_params.new_graphics != next.launch_params.new_graphics {
        mark("newGraphics");
    }
    if prev.launch_params.old_resolution != next.launch_params.old_resolution {
        mark("oldResolution");
    }
    if prev.launch_params.allow_hdr != next.launch_params.allow_hdr {
        mark("allowHdr");
    }
    if prev.launch_params.cef_dirty_rects != next.launch_params.cef_dirty_rects {
        mark("cefDirtyRects");
    }
}

pub fn read_official_launcher_settings() -> Option<OfficialImportResult> {
    let official_path = dirs::config_dir()?
        .join("arizona-launcher")
        .join("settings.json");
    let raw = fs::read_to_string(official_path).ok()?;
    parse_official_settings_json(&raw)
}

/// Reads mod IDs already installed via the official Arizona RP launcher (best-effort).
pub fn read_official_installed_mod_ids() -> Vec<i64> {
    let Some(path) = dirs::config_dir().map(|d| d.join("arizona-launcher").join("settings.json"))
    else {
        return Vec::new();
    };
    let Ok(raw) = fs::read_to_string(path) else {
        return Vec::new();
    };
    let Ok(root) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return Vec::new();
    };

    let mut ids = Vec::new();
    let arr = root
        .get("mods")
        .and_then(|m| m.get("arizona"))
        .and_then(|v| v.as_array())
        .or_else(|| {
            root.get("installedMods")
                .and_then(|m| m.get("arizona"))
                .and_then(|v| v.as_array())
        });

    if let Some(items) = arr {
        for item in items {
            if let Some(id) = item
                .get("id")
                .and_then(|v| v.as_i64())
                .or_else(|| item.get("modId").and_then(|v| v.as_i64()))
            {
                ids.push(id);
            }
        }
    }
    ids
}

#[tauri::command]
pub fn get_config(state: tauri::State<'_, AppState>) -> Result<LauncherConfig, String> {
    let guard = state
        .config
        .lock()
        .map_err(|_| "Ошибка блокировки конфига".to_string())?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn save_config(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    mut config: LauncherConfig,
) -> Result<LauncherConfig, String> {
    config.game_path = normalize_game_dir(&config.game_path);
    config.launch_params.memory_mb = config.launch_params.memory_mb.clamp(512, 8192);

    let saved_logins_changed = {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        // Always preserve backend-managed installed_mods so stale UI snapshots never drop mods
        config.installed_mods = guard.installed_mods.clone();
        // Preserve accumulated playtime tracked in background
        for (&srv, &secs) in &guard.server_playtime_secs {
            let entry = config.server_playtime_secs.entry(srv).or_insert(0);
            if secs > *entry {
                *entry = secs;
            }
        }
        // Preserve persistent client_user_id, last_exe_dir and track local overrides when official sync is ON
        if config.client_user_id.trim().is_empty() && !guard.client_user_id.trim().is_empty() {
            config.client_user_id = guard.client_user_id.clone();
        }
        if config.last_exe_dir.trim().is_empty() && !guard.last_exe_dir.trim().is_empty() {
            config.last_exe_dir = guard.last_exe_dir.clone();
        }
        if guard.use_official_settings && config.use_official_settings {
            if config.official_overrides.is_empty() && !guard.official_overrides.is_empty() {
                config.official_overrides = guard.official_overrides.clone();
            }
            record_local_overrides(&guard, &mut config);
        }
        let changed = guard.saved_logins != config.saved_logins;
        save_config_atomic(&state.config_path, &config)?;
        *guard = config.clone();
        changed
    };

    crate::playtime::ensure_moonloader_bridge(&config.game_path, &state.config_dir);
    if saved_logins_changed {
        crate::rebuild_tray_menu(&app);
    }
    Ok(config)
}

#[tauri::command]
pub fn toggle_official_settings_sync(
    state: tauri::State<'_, AppState>,
    enabled: bool,
) -> Result<OfficialSyncToggleResult, String> {
    let official = read_official_launcher_settings();
    let official_found = official.is_some();

    let updated = {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Ошибка блокировки конфига".to_string())?;
        guard.use_official_settings = enabled;
        guard.official_overrides.clear();
        if enabled {
            if let Some(ref imported) = official {
                let _ = apply_official_defaults_with_overrides(&mut guard, imported);
            }
        }
        save_config_atomic(&state.config_path, &guard)?;
        guard.clone()
    };

    crate::playtime::ensure_moonloader_bridge(&updated.game_path, &state.config_dir);
    Ok(OfficialSyncToggleResult {
        official_found,
        config: updated,
    })
}

#[tauri::command]
pub fn import_official_settings(
    state: tauri::State<'_, AppState>,
) -> Result<OfficialImportResult, String> {
    let Some(imported) = read_official_launcher_settings() else {
        return Ok(OfficialImportResult {
            found: false,
            fprint: None,
            game_path: None,
            nickname: None,
            selected_server: None,
            memory_mb: None,
            widescreen: None,
            autologin: None,
            window_mode: None,
            enable_grass: None,
            auth_cef_enable: None,
            weak_pc_ldo: None,
            preload_ldo: None,
            new_graphics: None,
            old_resolution: None,
            allow_hdr: None,
            cef_dirty_rects: None,
        });
    };

    let mut guard = state
        .config
        .lock()
        .map_err(|_| "Ошибка блокировки конфига".to_string())?;

    guard.official_overrides.clear();
    let _ = apply_official_defaults_with_overrides(&mut guard, &imported);
    if let Some(ref nick) = imported.nickname {
        guard.nickname = nick.clone();
    }
    if let Some(srv) = imported.selected_server {
        guard.selected_server = srv;
    }

    save_config_atomic(&state.config_path, &guard)?;
    Ok(imported)
}

#[tauri::command]
pub fn get_config_dir(state: tauri::State<'_, AppState>) -> String {
    state.config_dir.to_string_lossy().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn config_roundtrip_atomic_save() {
        let dir = std::env::temp_dir().join(format!("az-kutuzov-cfg-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let path = dir.join("config.json");

        let mut cfg = LauncherConfig {
            nickname: "Zukan_Kutuzov".to_string(),
            selected_server: 7,
            saved_logins: vec![SavedLogin {
                id: "1".to_string(),
                nickname: "Zukan_Kutuzov".to_string(),
                server_number: 7,
                autologin_password: "secret_123".to_string(),
            }],
            appearance: AppearanceConfig {
                wallpaper_id: "katana-black".to_string(),
                winter_mode: true,
                compact_mode: true,
                show_season_on_home: false,
            },
            ..Default::default()
        };

        save_config_atomic(&path, &cfg).expect("initial save");
        cfg.selected_server = 101;
        save_config_atomic(&path, &cfg).expect("overwrite save");

        let loaded = load_config_from_disk(&path).expect("load back");
        assert_eq!(loaded, cfg);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn parses_official_settings_json() {
        let sample = r#"{
            "arizona": {
                "userName": "Player_One",
                "gamePath": "C:\\Games\\Arizona launcher",
                "lastSelectedServerId": 8,
                "memory": { "value": 2048 },
                "options": [
                    { "id": "wideScreen", "value": true },
                    { "id": "autoLogin", "value": true },
                    { "id": "windowed", "value": false },
                    { "id": "grass", "value": true },
                    { "id": "shitPc", "value": true }
                ]
            }
        }"#;
        let parsed = parse_official_settings_json(sample).expect("should parse");
        assert_eq!(parsed.nickname.as_deref(), Some("Player_One"));
        assert_eq!(
            parsed.game_path.as_deref(),
            Some(r"C:\Games\Arizona launcher")
        );
        assert_eq!(parsed.selected_server, Some(8));
        assert_eq!(parsed.memory_mb, Some(2048));
        assert_eq!(parsed.widescreen, Some(true));
        assert_eq!(parsed.weak_pc_ldo, Some(true));
    }

    #[test]
    fn normalizes_gta_exe_path_to_dir() {
        assert_eq!(
            normalize_game_dir(r"C:\Games\Arizona launcher\gta_sa.exe"),
            r"C:\Games\Arizona launcher"
        );
    }

    #[test]
    fn defaults_use_official_settings_to_enabled() {
        let cfg = LauncherConfig::default();
        assert!(cfg.use_official_settings);
        let parsed: LauncherConfig = serde_json::from_str("{}").expect("empty json defaults");
        assert!(parsed.use_official_settings);
    }
}
