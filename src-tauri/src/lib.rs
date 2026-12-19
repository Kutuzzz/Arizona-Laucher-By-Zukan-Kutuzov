mod chatlog;
mod config;
mod game_update;
mod launcher;
mod mods;
mod monitoring;
mod ping;
mod playtime;
mod servers;

use config::AppState;
use monitoring::ARIZONA_SERVERS_STATIC;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, LogicalSize, Manager, Size, WindowEvent,
};

const TRAY_ID: &str = "main-tray";

struct SplashState(AtomicBool);

async fn reveal_main_and_close_splash(app: &tauri::AppHandle) {
    let already_done = app.state::<SplashState>().0.swap(true, Ordering::SeqCst);
    if already_done {
        return;
    }

    if let Some(splash) = app.get_webview_window("splash") {
        let _ = splash.eval("window.__finishSplash && window.__finishSplash()");
        tokio::time::sleep(Duration::from_millis(220)).await;
    }

    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.show();
        let _ = main_win.unminimize();
        let _ = main_win.set_focus();
    }

    tokio::time::sleep(Duration::from_millis(50)).await;

    if let Some(splash) = app.get_webview_window("splash") {
        let _ = splash.close();
    }
}

#[tauri::command]
fn update_splash_progress(app: tauri::AppHandle, percent: u8, status: String) {
    if app.state::<SplashState>().0.load(Ordering::SeqCst) {
        return;
    }
    if let Some(splash) = app.get_webview_window("splash") {
        let clamped = percent.min(100);
        let status_json = serde_json::to_string(&status).unwrap_or_else(|_| "\"\"".to_string());
        let js = format!("window.__setSplash && window.__setSplash({clamped}, {status_json})");
        let _ = splash.eval(&js);
    }
}

#[tauri::command]
async fn complete_splash(app: tauri::AppHandle) {
    reveal_main_and_close_splash(&app).await;
}

const BASE_WIDTH: f64 = 1024.0;
const BASE_HEIGHT: f64 = 600.0;
const EXPANDED_WIDTH: f64 = 1200.0;
const EXPANDED_HEIGHT: f64 = 720.0;

fn apply_window_mode(window: &tauri::WebviewWindow, compact: bool) {
    let _ = window.unmaximize();
    if compact {
        let _ = window.set_min_size(Some(Size::Logical(LogicalSize::new(420.0, 440.0))));
        let _ = window.set_max_size(Some(Size::Logical(LogicalSize::new(460.0, 520.0))));
        let _ = window.set_size(Size::Logical(LogicalSize::new(440.0, 476.0)));
    } else {
        let _ = window.set_min_size(Some(Size::Logical(LogicalSize::new(
            BASE_WIDTH,
            BASE_HEIGHT,
        ))));
        let _ = window.set_max_size(Some(Size::Logical(LogicalSize::new(
            EXPANDED_WIDTH,
            EXPANDED_HEIGHT,
        ))));
        let _ = window.set_size(Size::Logical(LogicalSize::new(BASE_WIDTH, BASE_HEIGHT)));
    }
    let _ = window.center();
}

#[tauri::command]
fn set_compact_mode(window: tauri::WebviewWindow, compact: bool) {
    apply_window_mode(&window, compact);
}

#[tauri::command]
fn toggle_window_size(window: tauri::WebviewWindow) {
    let scale = window.scale_factor().unwrap_or(1.0);
    let logical_w = window
        .inner_size()
        .map(|s| f64::from(s.width) / scale)
        .unwrap_or(BASE_WIDTH);
    let _ = window.unmaximize();
    if logical_w < 1120.0 {
        let _ = window.set_size(Size::Logical(LogicalSize::new(
            EXPANDED_WIDTH,
            EXPANDED_HEIGHT,
        )));
    } else {
        let _ = window.set_size(Size::Logical(LogicalSize::new(BASE_WIDTH, BASE_HEIGHT)));
    }
    let _ = window.center();
}

fn resolve_server_endpoint(server_number: u32) -> (String, u16, String) {
    if let Some(live) = servers::get_cached_server(server_number) {
        let label = if live.is_vice_city {
            "VC · Vice City".to_string()
        } else {
            format!("{:02} · {}", live.number, live.name)
        };
        return (live.ip, live.port, label);
    }
    if server_number == 101 {
        return (
            "80.66.82.147".to_string(),
            7777,
            "VC · Vice City".to_string(),
        );
    }
    if let Some((_, name, ip)) = ARIZONA_SERVERS_STATIC
        .iter()
        .find(|(num, _, _)| *num == server_number)
    {
        return (
            (*ip).to_string(),
            7777,
            format!("{server_number:02} · {name}"),
        );
    }
    (String::new(), 7777, format!("№{server_number:02}"))
}

fn build_tray_menu(app: &tauri::AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::new(app)?;
    let open_item = MenuItem::with_id(app, "open", "Открыть лаунчер", true, None::<&str>)?;
    menu.append(&open_item)?;

    let saved_logins = app
        .state::<AppState>()
        .config
        .lock()
        .map(|c| c.saved_logins.clone())
        .unwrap_or_default();

    if !saved_logins.is_empty() {
        let sep1 = PredefinedMenuItem::separator(app)?;
        menu.append(&sep1)?;

        for (idx, entry) in saved_logins.iter().take(10).enumerate() {
            let (_, _, srv_label) = resolve_server_endpoint(entry.server_number);
            let label = format!("▶ {} · {}", entry.nickname, srv_label);
            let item = MenuItem::with_id(app, format!("quick:{idx}"), label, true, None::<&str>)?;
            menu.append(&item)?;
        }
    }

    let sep2 = PredefinedMenuItem::separator(app)?;
    let hide_item = MenuItem::with_id(app, "hide", "Свернуть в трей", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
    menu.append(&sep2)?;
    menu.append(&hide_item)?;
    menu.append(&quit_item)?;
    Ok(menu)
}

pub fn rebuild_tray_menu(app: &tauri::AppHandle) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        if let Ok(menu) = build_tray_menu(app) {
            let _ = tray.set_menu(Some(menu));
        }
    }
}

fn restore_main_window(app: &tauri::AppHandle) {
    if !app.state::<SplashState>().0.load(Ordering::SeqCst) {
        if let Some(splash) = app.get_webview_window("splash") {
            let _ = splash.show();
            let _ = splash.set_focus();
            return;
        }
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn handle_tray_quick_launch(app: &tauri::AppHandle, idx: usize) {
    let entry = app
        .state::<AppState>()
        .config
        .lock()
        .ok()
        .and_then(|c| c.saved_logins.get(idx).cloned());

    let Some(login) = entry else {
        return;
    };
    let (ip, port, _) = resolve_server_endpoint(login.server_number);
    if ip.is_empty() {
        return;
    }

    let app_handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let state = app_handle.state::<AppState>();
        if let Ok(res) = launcher::launch_game_for_state(
            &state,
            login.nickname,
            login.server_number,
            ip,
            port,
            None,
            Some(login.autologin_password),
        )
        .await
        {
            let _ = app_handle.emit("tray-launch-result", res);
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::init())
        .manage(SplashState(AtomicBool::new(false)))
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            restore_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let menu = build_tray_menu(app.handle())?;

            let mut tray_builder = TrayIconBuilder::with_id(TRAY_ID)
                .menu(&menu)
                .tooltip("Arizona Launcher by Kutuzov")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| {
                    let id = event.id().as_ref();
                    if let Some(rest) = id.strip_prefix("quick:") {
                        if let Ok(idx) = rest.parse::<usize>() {
                            handle_tray_quick_launch(app, idx);
                        }
                        return;
                    }
                    match id {
                        "open" => restore_main_window(app),
                        "hide" => {
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.hide();
                            }
                        }
                        "quit" => app.exit(0),
                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        restore_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _ = tray_builder.build(app)?;

            for label in ["main", "splash"] {
                if let Some(win) = app.get_webview_window(label) {
                    if let Ok(win_icon) =
                        tauri::image::Image::from_bytes(include_bytes!("../icons/128x128.png"))
                    {
                        let _ = win.set_icon(win_icon);
                    }
                }
            }

            if let Some(splash) = app.get_webview_window("splash") {
                let app_for_close = app.handle().clone();
                splash.on_window_event(move |event| {
                    if matches!(event, WindowEvent::Destroyed)
                        && !app_for_close
                            .state::<SplashState>()
                            .0
                            .load(Ordering::SeqCst)
                    {
                        app_for_close.exit(0);
                    }
                });
            }

            // Safety watchdog: never leave splash open indefinitely if frontend init fails
            let watchdog_app = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_millis(6500)).await;
                reveal_main_and_close_splash(&watchdog_app).await;
            });

            let (start_compact, selected_server, game_path, config_dir) = {
                let state = app.state::<AppState>();
                let cfg = state.config.lock().ok();
                (
                    cfg.as_ref().is_some_and(|c| c.appearance.compact_mode),
                    cfg.as_ref().map(|c| c.selected_server).unwrap_or(1),
                    cfg.as_ref()
                        .map(|c| c.game_path.clone())
                        .unwrap_or_default(),
                    state.config_dir.clone(),
                )
            };

            playtime::ensure_moonloader_bridge(&game_path, &config_dir);
            playtime::spawn_playtime_monitor(app.handle().clone());
            monitoring::spawn_seasons_preloader(app.handle().clone(), selected_server, config_dir);

            if start_compact {
                if let Some(win) = app.get_webview_window("main") {
                    apply_window_mode(&win, true);
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            config::get_config,
            config::save_config,
            config::toggle_official_settings_sync,
            config::import_official_settings,
            config::get_config_dir,
            servers::fetch_servers,
            launcher::check_game_dir,
            launcher::start_game,
            launcher::is_gta_running,
            launcher::open_folder,
            mods::fetch_arizona_mods,
            mods::install_arizona_mod,
            mods::uninstall_arizona_mod,
            game_update::check_game_updates,
            game_update::install_game_updates,
            game_update::cancel_game_update,
            monitoring::get_all_seasons,
            monitoring::fetch_server_season,
            monitoring::search_monitoring,
            monitoring::fetch_special_properties,
            monitoring::search_property_by_id,
            ping::ping_server,
            chatlog::list_chatlog_files,
            chatlog::read_chatlog_file,
            chatlog::search_all_chatlogs,
            chatlog::open_chatlog_folder,
            playtime::get_playtime_snapshot,
            playtime::get_game_phase,
            set_compact_mode,
            toggle_window_size,
            update_splash_progress,
            complete_splash,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Arizona Launcher by Kutuzov");
}
