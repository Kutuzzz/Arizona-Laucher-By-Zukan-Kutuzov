import { Check, ChevronDown, Loader2, Play, Plus, Star, Trash2, User } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { LauncherConfig, SavedLogin, ServerInfo } from "../types";
import { ButtonSnowCap, CapsuleFrostDecor } from "./FrostDecor";

interface LaunchViewProps {
  config: LauncherConfig;
  servers: ServerInfo[];
  selectedServer: ServerInfo | null;
  gtaRunning: boolean;
  launching: boolean;
  subbar: ReactNode;
  onNicknameChange: (nick: string) => void;
  onNicknameCommit: () => void;
  onOpenServersTab: () => void;
  onAddSavedLogin: () => void;
  onApplySavedLogin: (entry: SavedLogin) => void;
  onRemoveSavedLogin: (id: string) => void;
  onLaunch: () => void;
}

function formatServerNum(num: number): string {
  return num < 10 ? `0${num}` : String(num);
}

export function LaunchView({
  config,
  servers,
  selectedServer,
  gtaRunning,
  launching,
  subbar,
  onNicknameChange,
  onNicknameCommit,
  onOpenServersTab,
  onAddSavedLogin,
  onApplySavedLogin,
  onRemoveSavedLogin,
  onLaunch,
}: LaunchViewProps) {
  const [savedMenuOpen, setSavedMenuOpen] = useState(false);

  useEffect(() => {
    if (!savedMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest(".saved-logins-box") === null) {
        setSavedMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onOutside);
    return () => window.removeEventListener("mousedown", onOutside);
  }, [savedMenuOpen]);

  const srvNum = selectedServer ? formatServerNum(selectedServer.number) : "01";
  const srvName = selectedServer ? selectedServer.name : "Phoenix";
  const onlineText = selectedServer
    ? `${selectedServer.online} / ${selectedServer.maxPlayers} ОНЛАЙН`
    : "ОЖИДАНИЕ ДАННЫХ API";

  const winter = config.appearance.winterMode;

  const findServerLabel = (num: number) => {
    const match = servers.find((s) => s.number === num);
    if (!match) return `#${formatServerNum(num)}`;
    return match.isViceCity ? "VC · Vice City" : `${formatServerNum(match.number)} · ${match.name}`;
  };

  const activeSavedMatch = config.savedLogins.find(
    (entry) =>
      entry.serverNumber === config.selectedServer &&
      entry.nickname.toLowerCase() === config.nickname.trim().toLowerCase(),
  );

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        minHeight: 0,
      }}
    >
      <section className="hero-area">
        <div className="hero-badge tabular">
          <span className="status-dot" />
          <span>
            СЕРВЕР {srvNum} · {onlineText}
          </span>
        </div>

        <h1 className="hero-title">{srvName}</h1>

        <p className="hero-sub">
          {gtaRunning
            ? "Клиент GTA San Andreas сейчас запущен. Вы можете свернуть лаунчер в трей или изменить настройки для следующего входа."
            : "Чистый строгий клиент для быстрого входа на Arizona RP с избранными входами и каталогом модов."}
        </p>
      </section>

      <div className="bottom-zone">
        {subbar}
        <div className={`capsule-dock ${winter ? "frosted" : ""}`}>
          <CapsuleFrostDecor active={winter} />

          <div className="play-btn-wrap">
            <ButtonSnowCap active={winter} />
            <button
              type="button"
              className={`play-btn ${gtaRunning ? "running" : ""} ${winter ? "frosted" : ""}`}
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
          </div>

          <div className="dock-cell">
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

          <div className="dock-cell">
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

          <div className="dock-cell saved-logins-box">
            <div className="dock-field-label">Избранные</div>
            <div className="saved-row">
              <button
                type="button"
                className="dock-select-btn"
                style={{ flex: 1, minWidth: 0 }}
                onClick={() => setSavedMenuOpen((v) => !v)}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 7,
                    minWidth: 0,
                    overflow: "hidden",
                  }}
                >
                  <Star
                    size={13}
                    style={{
                      color: activeSavedMatch ? "var(--accent)" : "var(--text-muted)",
                      flexShrink: 0,
                    }}
                    fill={activeSavedMatch ? "currentColor" : "none"}
                  />
                  <span
                    style={{
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      color:
                        config.savedLogins.length === 0
                          ? "var(--text-muted)"
                          : "var(--text-primary)",
                      fontSize: 13,
                    }}
                  >
                    {activeSavedMatch
                      ? `${activeSavedMatch.nickname} · ${findServerLabel(activeSavedMatch.serverNumber)}`
                      : config.savedLogins.length > 0
                        ? `Выбрать вход (${config.savedLogins.length})`
                        : "Нет избранных"}
                  </span>
                </span>
                <ChevronDown size={13} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
              </button>

              <button
                type="button"
                className={`saved-add-btn ${winter ? "frosted" : ""}`}
                title="Сохранить текущий ник и сервер в избранные"
                aria-label="Добавить текущий вход в избранные"
                onClick={onAddSavedLogin}
              >
                <Plus size={15} strokeWidth={2.2} />
              </button>
            </div>

            {savedMenuOpen && (
              <div className="saved-popover">
                <div className="saved-popover-head">
                  <span className="section-heading">Избранные входы</span>
                  <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Ник + сервер</span>
                </div>
                {config.savedLogins.length === 0 ? (
                  <div className="saved-empty">
                    Введите ник, выберите сервер и нажмите «+», чтобы сохранить вход.
                  </div>
                ) : (
                  <div className="saved-list">
                    {config.savedLogins.map((entry) => {
                      const isCurrent =
                        entry.serverNumber === config.selectedServer &&
                        entry.nickname.toLowerCase() === config.nickname.trim().toLowerCase();
                      return (
                        <div key={entry.id} className={`saved-item ${isCurrent ? "active" : ""}`}>
                          <button
                            type="button"
                            className="saved-item-btn"
                            onClick={() => {
                              onApplySavedLogin(entry);
                              setSavedMenuOpen(false);
                            }}
                          >
                            <span className="saved-item-nick">{entry.nickname}</span>
                            <span className="saved-item-srv">
                              {findServerLabel(entry.serverNumber)}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="star-btn"
                            title="Удалить из избранных"
                            onClick={() => onRemoveSavedLogin(entry.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
