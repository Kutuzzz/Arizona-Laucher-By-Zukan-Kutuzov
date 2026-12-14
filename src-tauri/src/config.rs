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
    pub window_mode: bool,
    #[serde(default)]
    pub old_window: bool,
    #[serde(default = "default_true")]
    pub enable_grass: bool,
    #[serde(default = "default_true")]
    pub auth_cef_enable: bool,
    #[serde(default)]
    pub weak_pc_ldo: bool,
    #[serde(default)]
    pub allow_hdr: bool,
    #[serde(default)]
    pub seasons: bool,
    #[serde(default)]
    pub modern_scale: bool,
    #[serde(default)]
    pub show_dialog_ids: bool,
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
            window_mode: false,
            old_window: false,
            enable_grass: true,
            auth_cef_enable: true,
            weak_pc_ldo: false,
            allow_hdr: false,
            seasons: false,
            modern_scale: false,
            show_dialog_ids: false,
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
            launch_params: LaunchParams::default(),
            appearance: AppearanceConfig::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OfficialImportResult {
    pub found: bool,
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
    pub allow_hdr: Option<bool>,
}

pub struct AppState {
    pub config: Mutex<LauncherConfig>,
    pub config_dir: PathBuf,
    pub config_path: PathBuf,
    pub update_cancel: Arc<AtomicBool>,
    pub last_launched_server: Mutex<Option<u32>>,
    pub active_playing_server: Mutex<Option<u32>>,
}

impl AppState {
    pub fn init() -> Self {
        let config_dir = resolve_config_dir();
        let config_path = config_dir.join("config.json");
        let mut config = load_config_from_disk(&config_path).unwrap_or_default();

        let mut dirty = false;
        if config.game_path.trim().is_empty() {
            if let Some(detected) = auto_detect_game_dir() {
                config.game_path = detected;
                dirty = true;
            }
        }
        if config.nickname.trim().is_empty() {
            if let Some(imported) = read_official_launcher_settings() {
                if let Some(nick) = imported.nickname {
                    if !nick.trim().is_empty() {
                        config.nickname = nick;
                        dirty = true;
                    }
                }
                if config.game_path.trim().is_empty() {
                    if let Some(gp) = imported.game_path {
                        config.game_path = gp;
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

pub fn auto_detect_game_dir() -> Option<String> {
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
        allow_hdr: find_opt("hdrResolution"),
    })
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
        // Preserve installed_mods updated by backend mod installer
        if config.installed_mods.is_empty() && !guard.installed_mods.is_empty() {
            config.installed_mods = guard.installed_mods.clone();
        }
        // Preserve accumulated playtime tracked in background
        for (&srv, &secs) in &guard.server_playtime_secs {
            let entry = config.server_playtime_secs.entry(srv).or_insert(0);
            if secs > *entry {
                *entry = secs;
            }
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
pub fn import_official_settings(
    state: tauri::State<'_, AppState>,
) -> Result<OfficialImportResult, String> {
    let Some(imported) = read_official_launcher_settings() else {
        return Ok(OfficialImportResult {
            found: false,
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
            allow_hdr: None,
        });
    };

    let mut guard = state
        .config
        .lock()
        .map_err(|_| "Ошибка блокировки конфига".to_string())?;

    if let Some(ref gp) = imported.game_path {
        guard.game_path = gp.clone();
    }
    if let Some(ref nick) = imported.nickname {
        guard.nickname = nick.clone();
    }
    if let Some(srv) = imported.selected_server {
        guard.selected_server = srv;
    }
    if let Some(mem) = imported.memory_mb {
        guard.launch_params.memory_mb = mem.clamp(512, 8192);
    }
    if let Some(v) = imported.widescreen {
        guard.launch_params.widescreen = v;
    }
    if let Some(v) = imported.autologin {
        guard.launch_params.autologin = v;
    }
    if let Some(v) = imported.window_mode {
        guard.launch_params.window_mode = v;
    }
    if let Some(v) = imported.enable_grass {
        guard.launch_params.enable_grass = v;
    }
    if let Some(v) = imported.auth_cef_enable {
        guard.launch_params.auth_cef_enable = v;
    }
    if let Some(v) = imported.weak_pc_ldo {
        guard.launch_params.weak_pc_ldo = v;
    }
    if let Some(v) = imported.allow_hdr {
        guard.launch_params.allow_hdr = v;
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
                "userName": "Artem_Torbov",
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
        assert_eq!(parsed.nickname.as_deref(), Some("Artem_Torbov"));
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
}
