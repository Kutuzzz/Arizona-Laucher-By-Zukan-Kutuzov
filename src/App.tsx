import { AlertCircle, CheckCircle2, Snowflake, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  checkGameDir,
  fetchArizonaMods,
  fetchServers,
  getConfig,
  getConfigDir,
  importOfficialSettings,
  installArizonaMod,
  isGtaRunning,
  onModProgress,
  openFolder,
  pickGameDirectory,
  saveConfig,
  startGame,
  uninstallArizonaMod,
} from "./api";
import { MiniSnowCap, PillFrostOverlay } from "./components/FrostDecor";
import { LaunchView } from "./components/LaunchView";
import { ModsView } from "./components/ModsView";
import { ServersView } from "./components/ServersView";
import { SettingsView } from "./components/SettingsView";
import { SnowOverlay } from "./components/SnowOverlay";
import { TitleBar } from "./components/TitleBar";
import type {
  ArizonaModItem,
  GameCheckStatus,
  LauncherConfig,
  ModInstallProgress,
  SavedLogin,
  ServerInfo,
  TabId,
} from "./types";
import { resolveWallpaperUrl } from "./wallpapers";

interface ToastState {
  message: string;
  isError: boolean;
}

function padNum(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function App() {
  const [tab, setTab] = useState<TabId>("launch");
  const [config, setConfig] = useState<LauncherConfig | null>(null);
  const [servers, setServers] = useState<ServerInfo[]>([]);
  const [serversLoading, setServersLoading] = useState(false);
  const [gameCheck, setGameCheck] = useState<GameCheckStatus | null>(null);
  const [mods, setMods] = useState<ArizonaModItem[]>([]);
  const [modsLoading, setModsLoading] = useState(false);
  const [busyModId, setBusyModId] = useState<number | null>(null);
  const [modProgress, setModProgress] = useState<ModInstallProgress | null>(null);
  const [gtaRunning, setGtaRunning] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [savedMenuOpen, setSavedMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    if (toastTimer.current !== null) {
      window.clearTimeout(toastTimer.current);
    }
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  const refreshServers = useCallback(
    async (silent = false) => {
      setServersLoading(true);
      try {
        const list = await fetchServers();
        setServers(list);
      } catch (err) {
        if (!silent) {
          showToast(String(err), true);
        }
      } finally {
        setServersLoading(false);
      }
    },
    [showToast],
  );

  const refreshMods = useCallback(
    async (silent = false) => {
      setModsLoading(true);
      try {
        const list = await fetchArizonaMods();
        setMods(list);
      } catch (err) {
        if (!silent) {
          showToast(String(err), true);
        }
      } finally {
        setModsLoading(false);
      }
    },
    [showToast],
  );

  const refreshGameCheck = useCallback(async (gamePath?: string) => {
    try {
      const status = await checkGameDir(gamePath);
      setGameCheck(status);
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const loaded = await getConfig();
        if (!mounted) return;
        const qs = new URLSearchParams(window.location.search);
        const qTab = qs.get("tab") as TabId | null;
        if (qTab && ["launch", "servers", "mods", "settings"].includes(qTab)) {
          setTab(qTab);
        }
        if (qs.get("winter") === "1") {
          loaded.appearance.winterMode = true;
        }
        const qBg = qs.get("bg");
        if (qBg) {
          loaded.appearance.wallpaperId = qBg;
        }
        if (qs.get("savedOpen") === "1") {
          setSavedMenuOpen(true);
        }
        if (qs.get("demoFav") === "1" && loaded.favoriteServers.length === 0) {
          loaded.favoriteServers = [1, 8];
        }
        setConfig(loaded);
        await Promise.all([
          refreshServers(true),
          refreshGameCheck(loaded.gamePath),
          refreshMods(true),
        ]);
      } catch (err) {
        showToast(`Ошибка загрузки конфига: ${String(err)}`, true);
      }
    };
    void init();
    return () => {
      mounted = false;
    };
  }, [refreshServers, refreshGameCheck, refreshMods, showToast]);

  useEffect(() => {
    if (!savedMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        target.closest(".saved-popover") === null &&
        target.closest(".saved-logins-box") === null
      ) {
        setSavedMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onOutside);
    return () => window.removeEventListener("mousedown", onOutside);
  }, [savedMenuOpen]);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    void onModProgress((prog) => {
      setModProgress(prog);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  useEffect(() => {
    const srvTimer = window.setInterval(() => {
      void refreshServers(true);
    }, 45_000);
    const gtaTimer = window.setInterval(() => {
      void isGtaRunning()
        .then(setGtaRunning)
        .catch(() => {});
    }, 3000);
    return () => {
      window.clearInterval(srvTimer);
      window.clearInterval(gtaTimer);
    };
  }, [refreshServers]);

  const persistConfig = useCallback(
    async (next: LauncherConfig, recheckPath = false) => {
      setConfig(next);
      try {
        const saved = await saveConfig(next);
        setConfig(saved);
        if (recheckPath) {
          await refreshGameCheck(saved.gamePath);
        }
      } catch (err) {
        showToast(`Не удалось сохранить настройки: ${String(err)}`, true);
      }
    },
    [refreshGameCheck, showToast],
  );

  const selectedServer = useMemo(() => {
    if (!config || servers.length === 0) return null;
    return servers.find((s) => s.number === config.selectedServer) ?? servers[0] ?? null;
  }, [config, servers]);

  const favoriteServerObjects = useMemo(() => {
    if (!config || config.favoriteServers.length === 0) return [];
    return config.favoriteServers
      .map((num) => servers.find((s) => s.number === num))
      .filter((s): s is ServerInfo => Boolean(s))
      .slice(0, 5);
  }, [config, servers]);

  const findServerLabel = useCallback(
    (num: number) => {
      const match = servers.find((s) => s.number === num);
      if (!match) return `#${padNum(num)}`;
      return match.isViceCity ? "VC · Vice City" : `${padNum(match.number)} · ${match.name}`;
    },
    [servers],
  );

  const handleLaunch = useCallback(async () => {
    if (!config) return;
    if (!selectedServer) {
      showToast("Список серверов ещё не загружен — обновите список на вкладке «Серверы»", true);
      return;
    }
    setLaunching(true);
    try {
      const res = await startGame({
        nickname: config.nickname,
        serverNumber: selectedServer.number,
        serverIp: selectedServer.ip,
        serverPort: selectedServer.port,
      });
      if (res.success) {
        showToast(res.message);
        setGtaRunning(true);
      } else {
        showToast(res.message, true);
      }
    } catch (err) {
      showToast(`Ошибка запуска: ${String(err)}`, true);
    } finally {
      setLaunching(false);
    }
  }, [config, selectedServer, showToast]);

  const handleAddSavedLogin = useCallback(() => {
    if (!config) return;
    const nick = config.nickname.trim();
    if (nick.length < 3) {
      showToast("Введите никнейм (минимум 3 символа), чтобы добавить в избранные", true);
      return;
    }
    const exists = config.savedLogins.some(
      (item) =>
        item.serverNumber === config.selectedServer &&
        item.nickname.toLowerCase() === nick.toLowerCase(),
    );
    if (exists) {
      showToast("Эта пара уже есть в избранных");
      return;
    }
    const entry: SavedLogin = {
      id: `login-${Date.now()}`,
      nickname: nick,
      serverNumber: config.selectedServer,
    };
    void persistConfig({
      ...config,
      savedLogins: [...config.savedLogins, entry],
    });
    showToast(`Сохранено в избранные: ${nick}`);
  }, [config, persistConfig, showToast]);

  const handleApplySavedLogin = useCallback(
    (entry: SavedLogin) => {
      if (!config) return;
      void persistConfig({
        ...config,
        nickname: entry.nickname,
        selectedServer: entry.serverNumber,
      });
    },
    [config, persistConfig],
  );

  const handleRemoveSavedLogin = useCallback(
    (id: string) => {
      if (!config) return;
      void persistConfig({
        ...config,
        savedLogins: config.savedLogins.filter((item) => item.id !== id),
      });
    },
    [config, persistConfig],
  );

  const handlePickGameDir = useCallback(async () => {
    if (!config) return;
    const chosen = await pickGameDirectory();
    if (!chosen) return;
    await persistConfig({ ...config, gamePath: chosen }, true);
    showToast("Папка игры обновлена");
  }, [config, persistConfig, showToast]);

  const handleImportOfficial = useCallback(async () => {
    try {
      const res = await importOfficialSettings();
      if (!res.found) {
        showToast("Официальный файл settings.json не найден", true);
        return;
      }
      const fresh = await getConfig();
      setConfig(fresh);
      await refreshGameCheck(fresh.gamePath);
      showToast("Настройки импортированы из официального лаунчера");
    } catch (err) {
      showToast(`Ошибка импорта: ${String(err)}`, true);
    }
  }, [refreshGameCheck, showToast]);

  const handleInstallMod = useCallback(
    async (mod: ArizonaModItem) => {
      setBusyModId(mod.id);
      setModProgress(null);
      try {
        const res = await installArizonaMod({
          modId: mod.id,
          version: mod.version,
          title: mod.title,
        });
        if (res.success) {
          showToast(res.message);
          setMods((prev) => prev.map((m) => (m.id === mod.id ? { ...m, installed: true } : m)));
        } else {
          showToast(res.message, true);
        }
      } catch (err) {
        showToast(`Ошибка установки: ${String(err)}`, true);
      } finally {
        setBusyModId(null);
        setModProgress(null);
      }
    },
    [showToast],
  );

  const handleUninstallMod = useCallback(
    async (mod: ArizonaModItem) => {
      setBusyModId(mod.id);
      try {
        const res = await uninstallArizonaMod({
          modId: mod.id,
          version: mod.version,
          title: mod.title,
        });
        if (res.success) {
          showToast(res.message);
          setMods((prev) => prev.map((m) => (m.id === mod.id ? { ...m, installed: false } : m)));
        } else {
          showToast(res.message, true);
        }
      } catch (err) {
        showToast(`Ошибка удаления: ${String(err)}`, true);
      } finally {
        setBusyModId(null);
      }
    },
    [showToast],
  );

  if (!config) {
    return <div className="app-shell" />;
  }

  const bgUrl = resolveWallpaperUrl(config.appearance.wallpaperId);
  const winter = config.appearance.winterMode;

  const bottomSubbar = (
    <div className={`subbar ${favoriteServerObjects.length === 0 ? "nav-only" : ""}`}>
      {favoriteServerObjects.length > 0 && (
        <div className="fav-chips">
          {favoriteServerObjects.map((srv) => {
            const active = srv.number === config.selectedServer;
            return (
              <button
                key={srv.number}
                type="button"
                className={`fav-chip tabular ${active ? "active" : ""} ${winter ? "frosted" : ""}`}
                onClick={() => {
                  void persistConfig({ ...config, selectedServer: srv.number });
                  if (tab !== "launch") setTab("launch");
                }}
              >
                <MiniSnowCap active={winter} variant="chip" />
                <PillFrostOverlay active={winter} />
                <span style={{ position: "relative", zIndex: 2 }}>
                  {srv.isViceCity ? "VC" : padNum(srv.number)} · {srv.name}
                </span>
                <span className="fav-chip-online" style={{ position: "relative", zIndex: 2 }}>
                  {srv.online}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="nav-cluster">
        {tab === "launch" && savedMenuOpen && (
          <div className={`saved-popover ${winter ? "frosted" : ""}`}>
            <div className="saved-popover-head">
              <span className="section-heading">Избранные входы</span>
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
                          handleApplySavedLogin(entry);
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
                        onClick={() => handleRemoveSavedLogin(entry.id)}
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

        <nav className={`seg-nav ${winter ? "frosted" : ""}`} aria-label="Разделы лаунчера">
          <MiniSnowCap active={winter} variant="nav" />
          <PillFrostOverlay active={winter} />
          {tab === "launch" && (
            <button
              type="button"
              className={`snow-nav-btn ${winter ? "winter-active" : ""}`}
              title={winter ? "Отключить зимний режим" : "Включить зимний режим"}
              aria-label="Зимний режим"
              onClick={() =>
                void persistConfig({
                  ...config,
                  appearance: {
                    ...config.appearance,
                    winterMode: !winter,
                  },
                })
              }
            >
              <Snowflake size={14} strokeWidth={1.9} />
            </button>
          )}
          {(
            [
              { id: "launch", label: "Запуск" },
              { id: "servers", label: "Серверы" },
              { id: "mods", label: "Моды" },
              { id: "settings", label: "Настройки" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              className={`seg-btn ${tab === item.id ? "active" : ""}`}
              onClick={() => {
                setSavedMenuOpen(false);
                setTab(item.id);
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );

  return (
    <div
      className={`app-shell ${tab !== "launch" ? "panel-open" : ""}`}
      data-winter={winter ? "true" : "false"}
    >
      <div className="bg-photo" style={{ backgroundImage: `url('${bgUrl}')` }} />
      <div className="bg-scrim" />
      <SnowOverlay active={winter} />

      <div className="foreground">
        <TitleBar winterMode={winter} />

        {toast && (
          <div className={`toast ${toast.isError ? "error" : ""}`} role="status">
            {toast.isError ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
            <span>{toast.message}</span>
          </div>
        )}

        <main className="stage-wrap">
          {tab === "launch" ? (
            <LaunchView
              config={config}
              servers={servers}
              selectedServer={selectedServer}
              gtaRunning={gtaRunning}
              launching={launching}
              savedMenuOpen={savedMenuOpen}
              subbar={bottomSubbar}
              onNicknameChange={(nick) => setConfig({ ...config, nickname: nick })}
              onNicknameCommit={() => void persistConfig(config)}
              onOpenServersTab={() => {
                setSavedMenuOpen(false);
                setTab("servers");
              }}
              onToggleSavedMenu={() => setSavedMenuOpen((v) => !v)}
              onAddSavedLogin={handleAddSavedLogin}
              onLaunch={() => void handleLaunch()}
            />
          ) : (
            <>
              {tab === "servers" ? (
                <ServersView
                  servers={servers}
                  selectedServerNumber={config.selectedServer}
                  favoriteServers={config.favoriteServers}
                  loading={serversLoading}
                  onRefresh={() => void refreshServers(false)}
                  onSelectServer={(num, goToLaunch) => {
                    void persistConfig({ ...config, selectedServer: num });
                    if (goToLaunch) setTab("launch");
                  }}
                  onToggleFavorite={(num) => {
                    const exists = config.favoriteServers.includes(num);
                    const nextFavs = exists
                      ? config.favoriteServers.filter((n) => n !== num)
                      : [...config.favoriteServers, num];
                    void persistConfig({ ...config, favoriteServers: nextFavs });
                  }}
                />
              ) : tab === "mods" ? (
                <ModsView
                  mods={mods}
                  loading={modsLoading}
                  busyModId={busyModId}
                  progress={modProgress}
                  onRefresh={() => void refreshMods(false)}
                  onInstallMod={(mod) => void handleInstallMod(mod)}
                  onUninstallMod={(mod) => void handleUninstallMod(mod)}
                />
              ) : (
                <SettingsView
                  config={config}
                  gameCheck={gameCheck}
                  onUpdateConfig={(next) =>
                    void persistConfig(next, next.gamePath !== config.gamePath)
                  }
                  onPickGameDir={() => void handlePickGameDir()}
                  onImportOfficial={() => void handleImportOfficial()}
                  onRecheckGame={() => {
                    void refreshGameCheck(config.gamePath).then(() =>
                      showToast("Проверка папки игры завершена"),
                    );
                  }}
                  onOpenGameFolder={() => {
                    if (config.gamePath) {
                      void openFolder(config.gamePath).catch((err) => showToast(String(err), true));
                    }
                  }}
                  onOpenConfigFolder={() => {
                    void getConfigDir()
                      .then((dir) => openFolder(dir))
                      .catch((err) => showToast(String(err), true));
                  }}
                />
              )}
              {bottomSubbar}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
