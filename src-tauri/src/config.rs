use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const APP_DATA_DIR_NAME: &str = "Arizona Launcher by Kutuzov";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PlayerProfile {
    pub id: String,
    pub label: String,
    pub nickname: String,
    pub server_number: u32,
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
    pub custom_wallpaper_path: Option<String>,
    #[serde(default)]
    pub winter_mode: bool,
    #[serde(default = "default_winter_wallpaper_mode")]
    pub winter_wallpaper_mode: String,
    #[serde(default = "default_true")]
    pub snow_effect: bool,
}

fn default_wallpaper_id() -> String {
    "mountain-dusk".to_string()
}

fn default_winter_wallpaper_mode() -> String {
    "winter-highway".to_string()
}

impl Default for AppearanceConfig {
    fn default() -> Self {
        Self {
            wallpaper_id: default_wallpaper_id(),
            custom_wallpaper_path: None,
            winter_mode: false,
            winter_wallpaper_mode: default_winter_wallpaper_mode(),
            snow_effect: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BehaviorConfig {
    #[serde(default = "default_true")]
    pub minimize_to_tray_on_launch: bool,
    #[serde(default)]
    pub close_to_tray: bool,
}

impl Default for BehaviorConfig {
    fn default() -> Self {
        Self {
            minimize_to_tray_on_launch: true,
            close_to_tray: false,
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
    #[serde(default = "default_favorites")]
    pub favorite_servers: Vec<u32>,
    #[serde(default = "default_profiles")]
    pub profiles: Vec<PlayerProfile>,
    #[serde(default = "default_profile_id")]
    pub active_profile_id: String,
    #[serde(default)]
    pub launch_params: LaunchParams,
    #[serde(default)]
    pub appearance: AppearanceConfig,
    #[serde(default)]
    pub behavior: BehaviorConfig,
}

fn default_server() -> u32 {
    1
}

fn default_favorites() -> Vec<u32> {
    vec![1, 2, 7, 101]
}

fn default_profile_id() -> String {
    "default".to_string()
}

fn default_profiles() -> Vec<PlayerProfile> {
    vec![PlayerProfile {
        id: default_profile_id(),
        label: "Основной".to_string(),
        nickname: String::new(),
        server_number: 1,
    }]
}

impl Default for LauncherConfig {
    fn default() -> Self {
        Self {
            game_path: String::new(),
            nickname: String::new(),
            selected_server: default_server(),
            favorite_servers: default_favorites(),
            profiles: default_profiles(),
            active_profile_id: default_profile_id(),
            launch_params: LaunchParams::default(),
            appearance: AppearanceConfig::default(),
            behavior: BehaviorConfig::default(),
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
}

impl AppState {
    pub fn init() -> Self {
        let config_dir = resolve_config_dir();
        let config_path = config_dir.join("config.json");
        let mut config = load_config_from_disk(&config_path).unwrap_or_default();

        // First-launch convenience: auto-detect existing Arizona RP installation & nickname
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
                        config.nickname = nick.clone();
                        if let Some(first) = config.profiles.first_mut() {
                            if first.nickname.is_empty() {
                                first.nickname = nick;
                            }
                        }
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
        if config.profiles.is_empty() {
            config.profiles = default_profiles();
            config.active_profile_id = default_profile_id();
            dirty = true;
        }
        if dirty {
            let _ = save_config_atomic(&config_path, &config);
        }

        Self {
            config: Mutex::new(config),
            config_dir,
            config_path,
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
    state: tauri::State<'_, AppState>,
    mut config: LauncherConfig,
) -> Result<LauncherConfig, String> {
    config.game_path = normalize_game_dir(&config.game_path);
    config.launch_params.memory_mb = config.launch_params.memory_mb.clamp(512, 8192);
    if config.profiles.is_empty() {
        config.profiles = default_profiles();
        config.active_profile_id = default_profile_id();
    }

    let mut guard = state
        .config
        .lock()
        .map_err(|_| "Ошибка блокировки конфига".to_string())?;
    save_config_atomic(&state.config_path, &config)?;
    *guard = config.clone();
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
        let active_id = guard.active_profile_id.clone();
        if let Some(active) = guard.profiles.iter_mut().find(|p| p.id == active_id) {
            active.nickname = nick.clone();
        }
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
pub fn set_custom_wallpaper(
    state: tauri::State<'_, AppState>,
    source_path: String,
) -> Result<LauncherConfig, String> {
    let src = PathBuf::from(source_path.trim());
    if !src.is_file() {
        return Err("Выбранный файл изображения не найден".to_string());
    }
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    if !matches!(ext.as_str(), "jpg" | "jpeg" | "png" | "webp") {
        return Err("Поддерживаются только изображения JPG, PNG или WEBP".to_string());
    }

    let wp_dir = state.config_dir.join("wallpapers");
    fs::create_dir_all(&wp_dir).map_err(|e| format!("Не удалось создать папку обоев: {e}"))?;

    // Clean old custom wallpaper variants before copying
    for old_ext in ["jpg", "jpeg", "png", "webp"] {
        let old_path = wp_dir.join(format!("custom.{old_ext}"));
        if old_path.exists() {
            let _ = fs::remove_file(old_path);
        }
    }

    let dest = wp_dir.join(format!("custom.{ext}"));
    fs::copy(&src, &dest).map_err(|e| format!("Не удалось скопировать изображение: {e}"))?;

    let mut guard = state
        .config
        .lock()
        .map_err(|_| "Ошибка блокировки конфига".to_string())?;
    guard.appearance.wallpaper_id = "custom".to_string();
    guard.appearance.custom_wallpaper_path = Some(dest.to_string_lossy().to_string());
    save_config_atomic(&state.config_path, &guard)?;
    Ok(guard.clone())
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
            appearance: AppearanceConfig {
                winter_mode: true,
                ..Default::default()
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
