import { Activity, Clock, Lock, Play, RefreshCw, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { pingServer } from "../api";
import type { PlaytimeSnapshot, SavedLogin, SeasonInfo, ServerInfo } from "../types";
import { PanelFrostDecor } from "./FrostDecor";
import { seasonAccentColor } from "./LaunchView";

interface ServersViewProps {
  servers: ServerInfo[];
  selectedServerNumber: number;
  favoriteServers: number[];
  savedLogins: SavedLogin[];
  currentNickname: string;
  playtime: PlaytimeSnapshot;
  seasonMap: Record<number, SeasonInfo>;
  loading: boolean;
  winterMode: boolean;
  launching: boolean;
  onRefresh: () => void;
  onSelectServer: (num: number, goToLaunch?: boolean) => void;
  onToggleFavorite: (num: number) => void;
  onSelectSavedNickname: (nick: string, serverNumber: number) => void;
  onLaunchServer: (srv: ServerInfo) => void;
  onEnsureSeason: (serverNumber: number) => void;
}

type FilterMode = "all" | "favorites";

function padNum(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function serverInitials(name: string): string {
  return name
    .replace(/-/g, " ")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

function formatPlaytime(totalSecs: number): string {
  if (!totalSecs || totalSecs < 60) {
    return totalSecs > 0 ? `${totalSecs} сек` : "0 мин";
  }
  const totalMin = Math.floor(totalSecs / 60);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours === 0) return `${mins} мин`;
  if (mins === 0) return `${hours} ч`;
  return `${hours} ч ${mins} мин`;
}

function pingColor(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "var(--text-muted)";
  if (ms <= 75) return "#4ade80";
  if (ms <= 140) return "#fbbf24";
  return "#f87171";
}

function ServerEmblem({ srv, size }: { srv: ServerInfo; size: number }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span
      className="s2-emblem-circle"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.34)),
      }}
    >
      {srv.iconUrl && !imgFailed ? (
        <img
          src={srv.iconUrl}
          alt={srv.name}
          className="server-icon"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span className="s2-emblem-fallback">{serverInitials(srv.name)}</span>
      )}
    </span>
  );
}

export function ServersView({
  servers,
  selectedServerNumber,
  favoriteServers,
  savedLogins,
  currentNickname,
  playtime,
  seasonMap,
  loading,
  winterMode,
  launching,
  onRefresh,
  onSelectServer,
  onToggleFavorite,
  onSelectSavedNickname,
  onLaunchServer,
  onEnsureSeason,
}: ServersViewProps) {
  const [filter, setFilter] = useState<FilterMode>("all");
  const [pingMap, setPingMap] = useState<Record<number, number | null | "loading">>({});

  const filtered = useMemo(() => {
    if (filter === "favorites") {
      return servers.filter((s) => favoriteServers.includes(s.number));
    }
    return servers;
  }, [servers, filter, favoriteServers]);

  const activeServer = useMemo(() => {
    return (
      servers.find((s) => s.number === selectedServerNumber) ?? filtered[0] ?? servers[0] ?? null
    );
  }, [servers, filtered, selectedServerNumber]);

  const activeServerNum = activeServer?.number ?? null;
  const activeServerIp = activeServer?.ip ?? "";
  const activeServerPort = activeServer?.port ?? 7777;

  useEffect(() => {
    if (activeServerNum === null) return;
    onEnsureSeason(activeServerNum);
  }, [activeServerNum, onEnsureSeason]);

  useEffect(() => {
    if (activeServerNum === null || !activeServerIp) return;
    let cancelled = false;
    setPingMap((prev) => ({ ...prev, [activeServerNum]: "loading" }));
    void pingServer(activeServerIp, activeServerPort)
      .then((ms) => {
        if (!cancelled) {
          setPingMap((prev) => ({ ...prev, [activeServerNum]: ms }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPingMap((prev) => ({ ...prev, [activeServerNum]: null }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeServerNum, activeServerIp, activeServerPort]);

  const triggerReping = () => {
    if (!activeServer) return;
    const num = activeServer.number;
    setPingMap((prev) => ({ ...prev, [num]: "loading" }));
    void pingServer(activeServer.ip, activeServer.port)
      .then((ms) => setPingMap((prev) => ({ ...prev, [num]: ms })))
      .catch(() => setPingMap((prev) => ({ ...prev, [num]: null })));
  };

  const activeFav = activeServer ? favoriteServers.includes(activeServer.number) : false;
  const activePct = activeServer
    ? Math.min(100, Math.round((activeServer.online / Math.max(1, activeServer.maxPlayers)) * 100))
    : 0;
  const activeSecs = activeServer ? (playtime.perServerSecs[String(activeServer.number)] ?? 0) : 0;
  const isCurrentlyPlayingHere =
    activeServer !== null && playtime.inGameActive && playtime.activeServer === activeServer.number;
  const activeSeason = activeServer ? seasonMap[activeServer.number] : undefined;
  const activePing = activeServer ? pingMap[activeServer.number] : undefined;
  const serverSavedLogins = activeServer
    ? savedLogins.filter((entry) => entry.serverNumber === activeServer.number)
    : [];

  return (
    <section className={`panel-surface ${winterMode ? "frosted" : ""}`}>
      <PanelFrostDecor active={winterMode} variant="panel" />
      <div className="panel-header">
        <h2 className="panel-title">Серверы Arizona RP</h2>

        <div className="filter-group">
          <button
            type="button"
            className={`btn-ghost ${filter === "all" ? "active" : ""}`}
            onClick={() => setFilter("all")}
          >
            Все
          </button>
          <button
            type="button"
            className={`btn-ghost ${filter === "favorites" ? "active" : ""}`}
            onClick={() => setFilter("favorites")}
          >
            Избранное
          </button>
          <button type="button" className="btn-ghost" onClick={onRefresh} disabled={loading}>
            <RefreshCw size={13} className={loading ? "spin" : ""} />
            <span>{loading ? "Обновление..." : "Обновить онлайн"}</span>
          </button>
        </div>
      </div>

      <div className="s2-split">
        <div className="s2-list scroll-body">
          {filtered.length === 0 ? (
            <div className="empty-state">
              <span>
                {filter === "favorites"
                  ? "Нет избранных серверов — добавьте сервер звёздочкой справа."
                  : "Список серверов пока пуст."}
              </span>
            </div>
          ) : (
            filtered.map((srv) => {
              const selected = activeServer?.number === srv.number;
              const isFav = favoriteServers.includes(srv.number);
              const pct = Math.min(
                100,
                Math.round((srv.online / Math.max(1, srv.maxPlayers)) * 100),
              );
              const playingHere = playtime.inGameActive && playtime.activeServer === srv.number;

              return (
                <button
                  key={`${srv.isViceCity ? "vc" : "az"}-${srv.number}`}
                  type="button"
                  className={`s2-list-item ${selected ? "selected" : ""}`}
                  onClick={() => onSelectServer(srv.number, false)}
                  onDoubleClick={() => onSelectServer(srv.number, true)}
                >
                  <ServerEmblem srv={srv} size={30} />

                  <div className="s2-item-meta">
                    <div className="s2-item-title-row">
                      <span className="s2-item-num tabular">
                        {srv.isViceCity ? "VC" : `#${padNum(srv.number)}`}
                      </span>
                      <span className="s2-item-name">{srv.name}</span>
                      {srv.password && (
                        <Lock size={11} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                      )}
                      {playingHere && <span className="s2-live-dot" title="Вы сейчас на сервере" />}
                    </div>
                    <div className="bar-track" style={{ height: 3 }}>
                      <div className="bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div className="s2-item-right tabular">
                    {isFav && <Star size={12} fill="currentColor" className="s2-star-mini" />}
                    <span>{srv.online}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {activeServer ? (
          <div className="s2-detail">
            <div>
              <div className="s2-detail-top">
                <ServerEmblem srv={activeServer} size={62} />
                <div style={{ minWidth: 0 }}>
                  <div className="s2-detail-kicker tabular">
                    {activeServer.isViceCity
                      ? "VICE CITY · ОНЛАЙН"
                      : `СЕРВЕР #${padNum(activeServer.number)} · ОНЛАЙН`}
                  </div>
                  <h3 className="s2-detail-title">{activeServer.name}</h3>
                </div>
              </div>

              <div className="s2-stats-grid tabular">
                <div className="s2-stat-tile">
                  <div className="s2-stat-label">Игроков сейчас</div>
                  <div className="s2-stat-val">
                    {activeServer.online}
                    <span className="s2-stat-sub"> / {activeServer.maxPlayers}</span>
                  </div>
                  <div className="bar-track" style={{ marginTop: 8 }}>
                    <div className="bar-fill" style={{ width: `${activePct}%` }} />
                  </div>
                </div>

                <div className="s2-stat-tile">
                  <div className="s2-stat-label">
                    <Clock size={12} />
                    <span>Наиграно на сервере</span>
                    {isCurrentlyPlayingHere && <span className="s2-live-badge">В игре</span>}
                  </div>
                  <div className="s2-stat-val">{formatPlaytime(activeSecs)}</div>
                  <div className="s2-stat-hint">С учётом всех аккаунтов и реконнектов</div>
                </div>

                <div className="s2-stat-tile">
                  <div className="s2-stat-label">Сезон ловли</div>
                  <div
                    className="s2-stat-val s2-season-val"
                    style={{
                      color: activeSeason
                        ? seasonAccentColor(activeSeason.seasonId)
                        : "var(--text-secondary)",
                    }}
                  >
                    {activeSeason ? (
                      <>
                        <span
                          className="season-dot"
                          style={{ background: seasonAccentColor(activeSeason.seasonId) }}
                        />
                        <span>{activeSeason.label}</span>
                      </>
                    ) : (
                      "Загрузка..."
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className="s2-stat-tile s2-ping-tile"
                  title="Нажмите, чтобы перемерить пинг"
                  onClick={triggerReping}
                >
                  <div className="s2-stat-label">
                    <Activity size={12} />
                    <span>Пинг сервера</span>
                  </div>
                  <div
                    className="s2-stat-val"
                    style={{
                      color:
                        activePing === "loading" ? "var(--text-secondary)" : pingColor(activePing),
                    }}
                  >
                    {activePing === "loading"
                      ? "..."
                      : typeof activePing === "number"
                        ? `${activePing} мс`
                        : "—"}
                  </div>
                  <div className="s2-stat-hint">SA:MP UDP · нажмите для замера</div>
                </button>
              </div>

              <div className="s2-saved-box">
                <div className="s2-stat-label" style={{ marginBottom: 8 }}>
                  Сохранённые ники на {activeServer.name}
                </div>
                {serverSavedLogins.length === 0 ? (
                  <div className="s2-stat-hint">
                    Пока нет сохранённых ников для этого сервера — добавьте их кнопкой «+» на
                    главном экране.
                  </div>
                ) : (
                  <div className="s2-nick-chips">
                    {serverSavedLogins.map((entry) => {
                      const isCur =
                        entry.nickname.toLowerCase() === currentNickname.trim().toLowerCase();
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          className={`btn-ghost ${isCur ? "active" : ""}`}
                          onClick={() => onSelectSavedNickname(entry.nickname, activeServer.number)}
                        >
                          {entry.nickname}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="s2-detail-foot">
              <button
                type="button"
                className={`s2-play-btn ${winterMode ? "frosted" : ""}`}
                disabled={launching}
                onClick={() => onLaunchServer(activeServer)}
              >
                <Play size={14} fill="currentColor" />
                <span>Играть на {activeServer.name}</span>
              </button>

              <button
                type="button"
                className={`s2-fav-btn ${activeFav ? "active" : ""}`}
                onClick={() => onToggleFavorite(activeServer.number)}
              >
                <Star size={14} fill={activeFav ? "currentColor" : "none"} />
                <span>{activeFav ? "В избранном" : "В избранное"}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="s2-detail empty-state">Выберите сервер из списка слева</div>
        )}
      </div>
    </section>
  );
}
