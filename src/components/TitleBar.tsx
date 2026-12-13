import { Image as ImageIcon, Minus, Snowflake, Square, Upload, X } from "lucide-react";
import { closeWindow, minimizeWindow, toggleMaximizeWindow } from "../api";
import { WALLPAPER_PRESETS } from "../wallpapers";

interface TitleBarProps {
  winterMode: boolean;
  wallpaperId: string;
  showWallpaperMenu: boolean;
  onToggleWallpaperMenu: () => void;
  onToggleWinterMode: () => void;
  onSelectWallpaper: (id: string) => void;
  onUploadWallpaper: () => void;
}

export function TitleBar({
  winterMode,
  wallpaperId,
  showWallpaperMenu,
  onToggleWallpaperMenu,
  onToggleWinterMode,
  onSelectWallpaper,
  onUploadWallpaper,
}: TitleBarProps) {
  return (
    <>
      <header className="titlebar" data-tauri-drag-region>
        <div className="brand-wrap" data-tauri-drag-region>
          <div className="brand-mark" data-tauri-drag-region>
            K
          </div>
          <div data-tauri-drag-region>
            <div className="brand-title" data-tauri-drag-region>
              Arizona Launcher
            </div>
            <div className="brand-sub" data-tauri-drag-region>
              by Kutuzov
            </div>
          </div>
        </div>

        <div className="titlebar-actions">
          <button
            type="button"
            className={`top-pill ${showWallpaperMenu ? "winter-active" : ""}`}
            onClick={onToggleWallpaperMenu}
          >
            <ImageIcon size={13} strokeWidth={1.9} />
            <span>Сменить фото</span>
          </button>

          <button
            type="button"
            className={`top-pill ${winterMode ? "winter-active" : ""}`}
            onClick={onToggleWinterMode}
          >
            <Snowflake size={13} strokeWidth={1.9} />
            <span>Зимняя тема</span>
            <span className="winter-dot" />
          </button>

          <div className="top-divider" />

          <div className="win-controls">
            <button
              type="button"
              className="win-btn"
              title="Свернуть"
              onClick={() => void minimizeWindow()}
            >
              <Minus size={13} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="win-btn"
              title="Развернуть"
              onClick={() => void toggleMaximizeWindow()}
            >
              <Square size={11} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="win-btn close"
              title="Закрыть"
              onClick={() => void closeWindow()}
            >
              <X size={14} strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </header>

      {showWallpaperMenu && (
        <div className="wp-popover">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span className="section-heading">Фон лаунчера</span>
            <button type="button" className="btn-ghost" onClick={onUploadWallpaper}>
              <Upload size={13} />
              <span>Своё фото</span>
            </button>
          </div>
          <div className="wp-popover-grid">
            {WALLPAPER_PRESETS.map((wp) => (
              <button
                key={wp.id}
                type="button"
                className={`wp-card ${wallpaperId === wp.id ? "selected" : ""}`}
                style={{ backgroundImage: `url('${wp.url}')` }}
                onClick={() => onSelectWallpaper(wp.id)}
              >
                <span>{wp.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
