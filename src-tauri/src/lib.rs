mod config;
mod game_update;
mod launcher;
mod mods;
mod servers;

use config::AppState;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    LogicalSize, Manager, Size,
};

fn apply_window_mode(window: &tauri::WebviewWindow, compact: bool) {
    let _ = window.unmaximize();
    if compact {
        let _ = window.set_min_size(Some(Size::Logical(LogicalSize::new(420.0, 440.0))));
        let _ = window.set_size(Size::Logical(LogicalSize::new(440.0, 476.0)));
    } else {
        let _ = window.set_min_size(Some(Size::Logical(LogicalSize::new(1024.0, 600.0))));
        let _ = window.set_size(Size::Logical(LogicalSize::new(1200.0, 720.0)));
    }
    let _ = window.center();
}

#[tauri::command]
fn set_compact_mode(window: tauri::WebviewWindow, compact: bool) {
    apply_window_mode(&window, compact);
}

fn restore_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::init())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            restore_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let open_item = MenuItem::with_id(app, "open", "Открыть лаунчер", true, None::<&str>)?;
            let hide_item = MenuItem::with_id(app, "hide", "Свернуть в трей", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &hide_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Arizona Launcher by Kutuzov")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => restore_main_window(app),
                    "hide" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.hide();
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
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

            let start_compact = app
                .state::<AppState>()
                .config
                .lock()
                .map(|c| c.appearance.compact_mode)
                .unwrap_or(false);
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
            set_compact_mode,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Arizona Launcher by Kutuzov");
}
