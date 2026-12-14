import { Minus, Snowflake, Square, X } from "lucide-react";
import { closeWindow, minimizeWindow, toggleMaximizeWindow } from "../api";

interface TitleBarProps {
  winterMode: boolean;
  showWinterToggle: boolean;
  onToggleWinterMode: () => void;
}

export function TitleBar({ winterMode, showWinterToggle, onToggleWinterMode }: TitleBarProps) {
  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="brand-wrap" data-tauri-drag-region>
        <div className={`brand-mark ${winterMode ? "frosted" : ""}`} data-tauri-drag-region>
          <span className="brand-letter" data-tauri-drag-region>
            K
          </span>
          {winterMode && (
            <svg className="brand-ice-glint" viewBox="0 0 26 26" aria-hidden="true">
              <path
                d="M2,7 C6,4 11,5 15,3 C19,1 22,3 24,5 L24,2 L2,2 Z"
                fill="#f0f9ff"
                fillOpacity="0.65"
              />
              <path
                d="M3,19 L9,14 M22,9 L17,13 M19,22 L23,18"
                stroke="#ffffff"
                strokeOpacity="0.55"
                strokeWidth="0.9"
                fill="none"
              />
            </svg>
          )}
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
        {showWinterToggle && (
          <button
            type="button"
            className={`snow-icon-btn ${winterMode ? "winter-active" : ""}`}
            title={winterMode ? "Отключить зимний режим" : "Включить зимний режим"}
            aria-label="Зимний режим"
            onClick={onToggleWinterMode}
          >
            <Snowflake size={14} strokeWidth={1.9} />
          </button>
        )}

        {showWinterToggle && <div className="top-divider" />}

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
  );
}
