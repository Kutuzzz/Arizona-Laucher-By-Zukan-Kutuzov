import { Minus, Square, X } from "lucide-react";
import { closeWindow, minimizeWindow, toggleMaximizeWindow } from "../api";

interface TitleBarProps {
  winterMode: boolean;
}

export function TitleBar({ winterMode }: TitleBarProps) {
  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="brand-wrap" data-tauri-drag-region>
        <div className={`vegas-logo ${winterMode ? "frosted" : ""}`} data-tauri-drag-region>
          <svg
            className="vegas-logo-svg"
            viewBox="0 0 40 40"
            aria-hidden="true"
            data-tauri-drag-region
          >
            <defs>
              <linearGradient id="vegasNormal" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" style={{ stopColor: "var(--logo-start)" }} />
                <stop offset="55%" style={{ stopColor: "var(--logo-mid)" }} />
                <stop offset="100%" style={{ stopColor: "var(--logo-end)" }} />
              </linearGradient>
              <linearGradient id="vegasIce" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f0faff" />
                <stop offset="48%" stopColor="#93dcfe" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
            </defs>
            <rect
              x="2"
              y="2"
              width="36"
              height="36"
              rx="2.5"
              className="vegas-frame-normal"
              fill="#05070a"
              stroke="url(#vegasNormal)"
              strokeWidth="2.6"
            />
            <path
              className="vegas-letter-normal"
              d="M13 10 H16.8 V19 L25 10 H29.5 L20.8 19.6 L30 30.5 H25.2 L17.9 21.8 L16.8 23.1 V30.5 H13 Z"
              fill="url(#vegasNormal)"
            />
            <rect
              x="2"
              y="2"
              width="36"
              height="36"
              rx="2.5"
              className="vegas-frame-ice"
              fill="rgba(7, 17, 30, 0.92)"
              stroke="url(#vegasIce)"
              strokeWidth="2.6"
            />
            <path
              className="vegas-letter-ice"
              d="M13 10 H16.8 V19 L25 10 H29.5 L20.8 19.6 L30 30.5 H25.2 L17.9 21.8 L16.8 23.1 V30.5 H13 Z"
              fill="url(#vegasIce)"
            />
          </svg>
          {winterMode && (
            <>
              <svg
                className="vegas-snow-cap"
                viewBox="0 0 36 8"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M1,8 C6,2 12,1 18,4 C24,6 29,2 35,8 Z" fill="#eff8ff" fillOpacity="0.94" />
              </svg>
              <img
                src="/frost-pill.png"
                alt=""
                className="vegas-frost-overlay"
                aria-hidden="true"
                draggable={false}
              />
            </>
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
            title="Переключить размер окна"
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
