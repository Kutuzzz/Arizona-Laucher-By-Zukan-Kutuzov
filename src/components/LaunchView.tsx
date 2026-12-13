import { AlertTriangle, Check, ChevronDown, Loader2, Play, Snowflake, User } from "lucide-react";
import type { ReactNode } from "react";
import type { GameCheckStatus, LauncherConfig, ServerInfo } from "../types";

interface LaunchViewProps {
  config: LauncherConfig;
  selectedServer: ServerInfo | null;
  gameCheck: GameCheckStatus | null;
  gtaRunning: boolean;
  launching: boolean;
  subbar: ReactNode;
  onNicknameChange: (nick: string) => void;
  onNicknameCommit: () => void;
  onOpenServersTab: () => void;
  onOpenSettingsTab: () => void;
  onLaunch: () => void;
}

function formatServerNum(num: number): string {
  return num < 10 ? `0${num}` : String(num);
}

function pluralScripts(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} скриптов Lua`;
  if (mod10 === 1) return `${count} скрипт Lua`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} скрипта Lua`;
  return `${count} скриптов Lua`;
}

export function LaunchView({
  config,
  selectedServer,
  gameCheck,
  gtaRunning,
  launching,
  subbar,
  onNicknameChange,
  onNicknameCommit,
  onOpenServersTab,
  onOpenSettingsTab,
  onLaunch,
}: LaunchViewProps) {
  const srvNum = selectedServer ? formatServerNum(selectedServer.number) : "01";
  const srvName = selectedServer ? selectedServer.name : "Phoenix";
  const onlineText = selectedServer
    ? `${selectedServer.online} / ${selectedServer.maxPlayers} ОНЛАЙН`
    : "ОЖИДАНИЕ ДАННЫХ API";

  return (
    <div
      style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}
    >
      <section className="hero-area">
        <div className="hero-badge tabular">
          <span className={`status-dot ${gtaRunning ? "" : gameCheck?.valid ? "" : "warn"}`} />
          <span>
            СЕРВЕР {srvNum} · {onlineText}
          </span>
        </div>

        <h1 className="hero-title">{srvName}</h1>

        <p className="hero-sub">
          {gtaRunning
            ? "Клиент GTA San Andreas сейчас запущен. Вы можете свернуть лаунчер в трей или сменить настройки для следующего входа."
            : "Чистый строгий клиент для быстрого входа на Arizona RP с профилями, локальным менеджером MoonLoader и переключаемой зимней темой."}
        </p>

        <div className="hero-meta-row">
          {selectedServer && (
            <span className="mono tabular">
              {selectedServer.ip}:{selectedServer.port}
            </span>
          )}
          {config.appearance.winterMode && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                color: "var(--accent)",
              }}
            >
              <Snowflake size={13} />
              Зимняя тема активна
            </span>
          )}
        </div>
      </section>

      <div className="bottom-zone">
        {subbar}
        <div className="capsule-dock">
          <button
            type="button"
            className={`play-btn ${gtaRunning ? "running" : ""}`}
            disabled={launching}
            onClick={onLaunch}
          >
            {launching ? (
              <>
                <Loader2 size={15} className="spin" />
                <span>Запуск...</span>
              </>
            ) : gtaRunning ? (
              <>
                <Check size={15} strokeWidth={2.5} />
                <span>В игре</span>
              </>
            ) : (
              <>
                <Play size={14} fill="currentColor" />
                <span>Играть</span>
              </>
            )}
          </button>

          <div>
            <div className="dock-field-label">Никнейм</div>
            <div className="dock-input-wrap">
              <User size={15} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
              <input
                type="text"
                className="dock-input"
                maxLength={20}
                placeholder="Name_Surname"
                value={config.nickname}
                onChange={(e) => onNicknameChange(e.target.value)}
                onBlur={onNicknameCommit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    onNicknameCommit();
                    onLaunch();
                  }
                }}
              />
            </div>
          </div>

          <div>
            <div className="dock-field-label">Сервер</div>
            <button type="button" className="dock-select-btn" onClick={onOpenServersTab}>
              <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {srvNum} · {srvName}
              </span>
              <span
                className="tabular"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 11.5,
                  color: "var(--text-muted)",
                  flexShrink: 0,
                }}
              >
                {selectedServer ? selectedServer.online : "—"}
                <ChevronDown size={13} />
              </span>
            </button>
          </div>

          <div className="dock-status">
            {gameCheck?.valid ? (
              <>
                <div className="dock-status-top">
                  <Check size={14} style={{ color: "var(--ok)", flexShrink: 0 }} />
                  <span>Сборка проверена · {pluralScripts(gameCheck.activeScriptsCount)}</span>
                </div>
                <div className="dock-status-path mono" title={gameCheck.gameDir}>
                  {gameCheck.gameDir}
                </div>
              </>
            ) : (
              <>
                <div className="dock-status-top" style={{ color: "var(--warn)" }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                  <span>
                    {gameCheck?.hasGtaExe
                      ? `Не хватает файлов (${gameCheck.missingCritical.length})`
                      : "Папка игры не указана"}
                  </span>
                </div>
                <button type="button" className="dock-status-link" onClick={onOpenSettingsTab}>
                  Указать папку Arizona RP в настройках →
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
