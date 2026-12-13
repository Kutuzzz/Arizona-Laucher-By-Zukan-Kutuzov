import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  checkGameDir,
  fetchServers,
  getConfig,
  getConfigDir,
  importOfficialSettings,
  isGtaRunning,
  listMoonloaderScripts,
  openFolder,
  pickGameDirectory,
  pickWallpaperFile,
  saveConfig,
  setCustomWallpaper,
  startGame,
  toAssetUrl,
  toggleMoonloaderScript,
} from "./api";
import { LaunchView } from "./components/LaunchView";
import { ModsView } from "./components/ModsView";
import { ServersView } from "./components/ServersView";
import { SettingsView } from "./components/SettingsView";
import { SnowOverlay } from "./components/SnowOverlay";
import { TitleBar } from "./components/TitleBar";
import type {
  GameCheckStatus,
  LauncherConfig,
  MoonScriptsOverview,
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
  const [modsOverview, setModsOverview] = useState<MoonScriptsOverview | null>(null);
  const [modsLoading, setModsLoading] = useState(false);
  const [gtaRunning, setGtaRunning] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [showWallpaperMenu, setShowWallpaperMenu] = useState(false);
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

  const refreshGameAndMods = useCallback(async (gamePath?: string) => {
    setModsLoading(true);
    try {
      const [status, mods] = await Promise.all([
        checkGameDir(gamePath),
        listMoonloaderScripts(gamePath),
      ]);
      setGameCheck(status);
      setModsOverview(mods);
    } finally {
      setModsLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const loaded = await getConfig();
        if (!mounted) return;
        // Support query params for headless visual QA preview (?tab=servers&winter=1)
        const qs = new URLSearchParams(window.location.search);
        const qTab = qs.get("tab") as TabId | null;
        if (qTab && ["launch", "servers", "mods", "settings"].includes(qTab)) {
          setTab(qTab);
        }
        if (qs.get("winter") === "1") {
          loaded.appearance.winterMode = true;
        }
        setConfig(loaded);
        await Promise.all([refreshServers(true), refreshGameAndMods(loaded.gamePath)]);
      } catch (err) {
        showToast(`Ошибка загрузки конфига: ${String(err)}`, true);
      }
    };
    void init();
    return () => {
      mounted = false;
    };
  }, [refreshServers, refreshGameAndMods, showToast]);

  // Periodic server online refresh (every 45s) & GTA process watcher (every 3s)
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

  useEffect(() => {
    if (!showWallpaperMenu) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        target.closest(".wp-popover") === null &&
        target.closest(".titlebar-actions") === null
      ) {
        setShowWallpaperMenu(false);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [showWallpaperMenu]);

  const persistConfig = useCallback(
    async (next: LauncherConfig, recheckPath = false) => {
      setConfig(next);
      try {
        const saved = await saveConfig(next);
        setConfig(saved);
        if (recheckPath) {
          await refreshGameAndMods(saved.gamePath);
        }
      } catch (err) {
        showToast(`Не удалось сохранить настройки: ${String(err)}`, true);
      }
    },
    [refreshGameAndMods, showToast],
  );

  const selectedServer = useMemo(() => {
    if (!config || servers.length === 0) return null;
    return servers.find((s) => s.number === config.selectedServer) ?? servers[0] ?? null;
  }, [config, servers]);

  const favoriteServerObjects = useMemo(() => {
    if (!config) return [];
    const mapped = config.favoriteServers
      .map((num) => servers.find((s) => s.number === num))
      .filter((s): s is ServerInfo => Boolean(s));
    if (mapped.length > 0) return mapped.slice(0, 5);
    return servers.slice(0, 4);
  }, [config, servers]);

  const handleLaunch = useCallback(async () => {
    if (!config) return;
    if (!selectedServer) {
      showToast("Список серверов ещё не загружен — нажмите «Обновить онлайн»", true);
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

  const handleUploadWallpaper = useCallback(async () => {
    try {
      const chosen = await pickWallpaperFile();
      if (!chosen) return;
      const updated = await setCustomWallpaper(chosen);
      setConfig(updated);
      setShowWallpaperMenu(false);
      showToast("Пользовательский фон применён");
    } catch (err) {
      showToast(String(err), true);
    }
  }, [showToast]);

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
      await refreshGameAndMods(fresh.gamePath);
      showToast("Настройки импортированы из официального лаунчера");
    } catch (err) {
      showToast(`Ошибка импорта: ${String(err)}`, true);
    }
  }, [refreshGameAndMods, showToast]);

  const handleToggleScript = useCallback(
    async (fileName: string, enable: boolean) => {
      try {
        const updated = await toggleMoonloaderScript(fileName, enable);
        setModsOverview(updated);
        if (config) {
          const check = await checkGameDir(config.gamePath);
          setGameCheck(check);
        }
      } catch (err) {
        showToast(String(err), true);
      }
    },
    [config, showToast],
  );

  if (!config) {
    return <div className="app-shell" />;
  }

  const customAssetUrl = toAssetUrl(config.appearance.customWallpaperPath);
  const bgUrl = resolveWallpaperUrl(
    config.appearance.wallpaperId,
    customAssetUrl,
    config.appearance.winterMode,
    config.appearance.winterWallpaperMode,
  );

  const bottomSubbar = (
    <div className="subbar">
      <div className="fav-chips">
        {favoriteServerObjects.map((srv) => {
          const active = srv.number === config.selectedServer;
          return (
            <button
              key={srv.number}
              type="button"
              className={`fav-chip tabular ${active ? "active" : ""}`}
              onClick={() => {
                void persistConfig({ ...config, selectedServer: srv.number });
                if (tab !== "launch") setTab("launch");
              }}
            >
              <span>
                {padNum(srv.number)} · {srv.name}
              </span>
              <span className="fav-chip-online">{srv.online}</span>
            </button>
          );
        })}
      </div>

      <nav className="seg-nav" aria-label="Разделы лаунчера">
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
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );

  return (
    <div
      className={`app-shell ${tab !== "launch" ? "panel-open" : ""}`}
      data-winter={config.appearance.winterMode ? "true" : "false"}
    >
      <div className="bg-photo" style={{ backgroundImage: `url('${bgUrl}')` }} />
      <div className="bg-scrim" />
      <SnowOverlay
        active={config.appearance.winterMode}
        snowEnabled={config.appearance.snowEffect}
      />

      <div className="foreground">
        <TitleBar
          winterMode={config.appearance.winterMode}
          wallpaperId={config.appearance.wallpaperId}
          showWallpaperMenu={showWallpaperMenu}
          onToggleWallpaperMenu={() => setShowWallpaperMenu((v) => !v)}
          onToggleWinterMode={() =>
            void persistConfig({
              ...config,
              appearance: {
                ...config.appearance,
                winterMode: !config.appearance.winterMode,
              },
            })
          }
          onSelectWallpaper={(id) => {
            setShowWallpaperMenu(false);
            void persistConfig({
              ...config,
              appearance: {
                ...config.appearance,
                wallpaperId: id,
                winterMode:
                  id === "winter-highway" || id === "winter-city"
                    ? true
                    : config.appearance.winterMode,
                winterWallpaperMode:
                  id === "winter-highway" || id === "winter-city"
                    ? id
                    : config.appearance.winterWallpaperMode,
              },
            });
          }}
          onUploadWallpaper={() => void handleUploadWallpaper()}
        />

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
              selectedServer={selectedServer}
              gameCheck={gameCheck}
              gtaRunning={gtaRunning}
              launching={launching}
              subbar={bottomSubbar}
              onNicknameChange={(nick) => setConfig({ ...config, nickname: nick })}
              onNicknameCommit={() => void persistConfig(config)}
              onOpenServersTab={() => setTab("servers")}
              onOpenSettingsTab={() => setTab("settings")}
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
                  overview={modsOverview}
                  loading={modsLoading}
                  onRefresh={() => void refreshGameAndMods(config.gamePath)}
                  onToggleScript={(name, enable) => void handleToggleScript(name, enable)}
                  onOpenMoonloaderFolder={() => {
                    if (modsOverview?.moonloaderPath) {
                      void openFolder(modsOverview.moonloaderPath).catch((err) =>
                        showToast(String(err), true),
                      );
                    }
                  }}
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
                    void refreshGameAndMods(config.gamePath).then(() =>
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
                  onUploadWallpaper={() => void handleUploadWallpaper()}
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
