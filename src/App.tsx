import { AlertCircle, CheckCircle2, Snowflake, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  cancelGameUpdate,
  checkGameDir,
  checkGameUpdates,
  fetchArizonaMods,
  fetchServerSeason,
  fetchServers,
  getAllSeasons,
  getConfig,
  getPlaytimeSnapshot,
  installArizonaMod,
  installGameUpdates,
  isGtaRunning,
  isTauriRuntime,
  onGameUpdateProgress,
  onModProgress,
  onPlaytimeUpdated,
  onSeasonsUpdated,
  onTrayLaunchResult,
  openFolder,
  pickGameDirectory,
  saveConfig,
  setCompactModeWindow,
  startGame,
  toggleOfficialSettingsSync,
  uninstallArizonaMod,
} from "./api";
import { ChatlogView } from "./components/ChatlogView";
import { CompactView } from "./components/CompactView";
import { MiniSnowCap, PanelFrostDecor, PillFrostOverlay } from "./components/FrostDecor";
import { LaunchView } from "./components/LaunchView";
import { ModsView } from "./components/ModsView";
import { MonitoringView } from "./components/MonitoringView";
import { ServersView } from "./components/ServersView";
import { SettingsView } from "./components/SettingsView";
import { SnowOverlay } from "./components/SnowOverlay";
import { TaxCalculatorView } from "./components/TaxCalculatorView";
import { TitleBar } from "./components/TitleBar";
import type {
  ArizonaModItem,
  GameCheckStatus,
  GameUpdateCheckResult,
  GameUpdateProgress,
  LauncherConfig,
  LaunchParams,
  ModInstallProgress,
  PlaytimeSnapshot,
  SavedLogin,
  SeasonInfo,
  ServerInfo,
  TabId,
} from "./types";
import { resolveWallpaperUrl } from "./wallpapers";

interface ToastState {
  message: string;
  isError: boolean;
}

const VALID_TABS: TabId[] = [
  "launch",
  "servers",
  "mods",
  "monitoring",
  "taxes",
  "chatlog",
  "settings",
];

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
  const [updateCheck, setUpdateCheck] = useState<GameUpdateCheckResult | null>(null);
  const [updateProgress, setUpdateProgress] = useState<GameUpdateProgress | null>(null);
  const [updateBusy, setUpdateBusy] = useState<"idle" | "checking" | "installing">("idle");
  const [seasonMap, setSeasonMap] = useState<Record<number, SeasonInfo>>({});
  const [playtime, setPlaytime] = useState<PlaytimeSnapshot>({
    perServerSecs: {},
    activeServer: null,
    inGameActive: false,
  });
  const [gtaRunning, setGtaRunning] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [savedMenuOpen, setSavedMenuOpen] = useState(false);
  const [previewAccent, setPreviewAccent] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);
  const seasonFetchingRef = useRef<Set<number>>(new Set());
  const seasonLoadedRef = useRef<Set<number>>(new Set());
  const autoUpdateRanRef = useRef(false);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    if (toastTimer.current !== null) {
      window.clearTimeout(toastTimer.current);
    }
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  const ensureSeason = useCallback((serverNumber: number) => {
    if (serverNumber <= 0 || serverNumber > 99) return;
    if (seasonLoadedRef.current.has(serverNumber) || seasonFetchingRef.current.has(serverNumber)) {
      return;
    }
    seasonFetchingRef.current.add(serverNumber);
    void fetchServerSeason(serverNumber)
      .then((info) => {
        seasonLoadedRef.current.add(serverNumber);
        setSeasonMap((prev) => ({ ...prev, [serverNumber]: info }));
      })
      .catch(() => {
        seasonFetchingRef.current.delete(serverNumber);
      });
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
        if (qTab && VALID_TABS.includes(qTab)) {
          setTab(qTab);
        }
        if (qs.get("winter") === "1") {
          loaded.appearance.winterMode = true;
        }
        if (qs.get("compact") === "1") {
          loaded.appearance.compactMode = true;
        }
        const qBg = qs.get("bg");
        if (qBg) {
          loaded.appearance.wallpaperId = qBg;
        }
        const qAccent = qs.get("accent");
        if (qAccent) {
          setPreviewAccent(qAccent);
        }
        if (qs.get("savedOpen") === "1") {
          setSavedMenuOpen(true);
        }
        if (qs.get("demoFav") === "1" && loaded.favoriteServers.length === 0) {
          loaded.favoriteServers = [1, 8];
        }
        if (qs.get("demoUpdate") === "1") {
          setUpdateCheck({
            upToDate: false,
            totalManifestFiles: 1842,
            okFiles: 1839,
            filesToDownload: 3,
            downloadBytes: 48_750_000,
            filesToDelete: 0,
            dateFixCount: 1,
            cdnUsed: "https://pc.az-ins.com/release",
            sampleFiles: ["arizona.asi", "models/arizona_items.img", "cef/assets/hud.pak"],
          });
        }
        setConfig(loaded);
        const [ptSnap, cachedSeasons] = await Promise.all([
          getPlaytimeSnapshot().catch(() => null),
          getAllSeasons().catch(() => ({}) as Record<number, SeasonInfo>),
          refreshServers(true),
          refreshGameCheck(loaded.gamePath),
          refreshMods(true),
        ]);
        if (mounted && cachedSeasons && Object.keys(cachedSeasons).length > 0) {
          for (const key of Object.keys(cachedSeasons)) {
            seasonLoadedRef.current.add(Number(key));
          }
          setSeasonMap((prev) => ({ ...prev, ...cachedSeasons }));
        }
        ensureSeason(loaded.selectedServer);
        if (mounted && ptSnap) {
          setPlaytime(ptSnap);
        }

        // Auto-check and auto-download missing game updates on launcher start if enabled
        if (
          mounted &&
          isTauriRuntime() &&
          loaded.autoUpdateOnLaunch &&
          loaded.gamePath.trim().length > 0 &&
          !autoUpdateRanRef.current
        ) {
          autoUpdateRanRef.current = true;
          const runningNow = await isGtaRunning().catch(() => false);
          if (!runningNow && mounted) {
            setUpdateBusy("checking");
            try {
              const checkRes = await checkGameUpdates();
              if (!mounted) return;
              setUpdateCheck(checkRes);
              if (!checkRes.upToDate) {
                showToast(`Автообновление: загружаем ${checkRes.filesToDownload} файлов...`);
                setUpdateBusy("installing");
                const instRes = await installGameUpdates();
                if (!mounted) return;
                showToast(instRes.message, !instRes.success);
                if (instRes.success) {
                  setUpdateCheck({
                    ...checkRes,
                    upToDate: true,
                    filesToDownload: 0,
                    downloadBytes: 0,
                    filesToDelete: 0,
                    sampleFiles: [],
                  });
                }
              }
            } catch {
              // Silent fail on startup auto-update check
            } finally {
              if (mounted) {
                setUpdateBusy("idle");
                setUpdateProgress(null);
              }
            }
          }
        }
      } catch (err) {
        showToast(`Ошибка загрузки конфига: ${String(err)}`, true);
      }
    };
    void init();
    return () => {
      mounted = false;
    };
  }, [ensureSeason, refreshServers, refreshGameCheck, refreshMods, showToast]);

  useEffect(() => {
    if (!config) return;
    ensureSeason(config.selectedServer);
  }, [config, ensureSeason]);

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
    let unlistenMod: (() => void) | null = null;
    let unlistenUpd: (() => void) | null = null;
    let unlistenPt: (() => void) | null = null;
    let unlistenTray: (() => void) | null = null;
    let unlistenSeasons: (() => void) | null = null;

    void onModProgress((prog) => setModProgress(prog)).then((fn) => {
      unlistenMod = fn;
    });
    void onGameUpdateProgress((prog) => setUpdateProgress(prog)).then((fn) => {
      unlistenUpd = fn;
    });
    void onPlaytimeUpdated((snap) => setPlaytime(snap)).then((fn) => {
      unlistenPt = fn;
    });
    void onTrayLaunchResult((res) => {
      if (res.success) {
        setGtaRunning(true);
      } else {
        showToast(res.message, true);
      }
    }).then((fn) => {
      unlistenTray = fn;
    });
    void onSeasonsUpdated((map) => {
      for (const key of Object.keys(map)) {
        seasonLoadedRef.current.add(Number(key));
      }
      setSeasonMap((prev) => ({ ...prev, ...map }));
    }).then((fn) => {
      unlistenSeasons = fn;
    });

    return () => {
      if (unlistenMod) unlistenMod();
      if (unlistenUpd) unlistenUpd();
      if (unlistenPt) unlistenPt();
      if (unlistenTray) unlistenTray();
      if (unlistenSeasons) unlistenSeasons();
    };
  }, [showToast]);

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
      .slice(0, 4);
  }, [config, servers]);

  const findServerLabel = useCallback(
    (num: number) => {
      const match = servers.find((s) => s.number === num);
      if (!match) return `#${padNum(num)}`;
      return match.isViceCity ? "VC · Vice City" : `${padNum(match.number)} · ${match.name}`;
    },
    [servers],
  );

  const handleLaunchForServer = useCallback(
    async (targetServer: ServerInfo | null) => {
      if (!config) return;
      const srv = targetServer ?? selectedServer;
      if (!srv) {
        showToast("Список серверов ещё не загружен — обновите список на вкладке «Серверы»", true);
        return;
      }
      setLaunching(true);
      try {
        const res = await startGame({
          nickname: config.nickname,
          serverNumber: srv.number,
          serverIp: srv.ip,
          serverPort: srv.port,
          gamePath: config.gamePath,
        });
        if (res.success) {
          setGtaRunning(true);
        } else {
          showToast(res.message, true);
        }
      } catch (err) {
        showToast(`Ошибка запуска: ${String(err)}`, true);
      } finally {
        setLaunching(false);
      }
    },
    [config, selectedServer, showToast],
  );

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

  const handleToggleCompactMode = useCallback(
    async (compact: boolean) => {
      if (!config) return;
      setSavedMenuOpen(false);
      await persistConfig({
        ...config,
        appearance: {
          ...config.appearance,
          compactMode: compact,
        },
      });
      try {
        await setCompactModeWindow(compact);
      } catch (err) {
        showToast(`Ошибка смены размера окна: ${String(err)}`, true);
      }
    },
    [config, persistConfig, showToast],
  );

  const handleToggleOfficialSettingsSync = useCallback(
    async (enabled: boolean) => {
      try {
        const res = await toggleOfficialSettingsSync(enabled);
        setConfig(res.config);
        await refreshGameCheck(res.config.gamePath);
        if (enabled) {
          showToast(
            res.officialFound
              ? "Настройки подтянуты из официального лаунчера"
              : "Официальный лаунчер не найден — синхронизация включена",
            !res.officialFound,
          );
        } else {
          showToast("Синхронизация с официальным лаунчером отключена");
        }
      } catch (err) {
        showToast(`Ошибка синхронизации настроек: ${String(err)}`, true);
      }
    },
    [refreshGameCheck, showToast],
  );

  const handleCheckUpdates = useCallback(async () => {
    setUpdateBusy("checking");
    setUpdateProgress(null);
    try {
      const res = await checkGameUpdates();
      setUpdateCheck(res);
      if (res.upToDate) {
        showToast("Установлена актуальная версия игры");
      } else {
        showToast(`Найдено обновлений: ${res.filesToDownload} файлов`);
      }
    } catch (err) {
      showToast(String(err), true);
    } finally {
      setUpdateBusy("idle");
      setUpdateProgress(null);
    }
  }, [showToast]);

  const handleInstallUpdates = useCallback(async () => {
    setUpdateBusy("installing");
    setUpdateProgress(null);
    try {
      const res = await installGameUpdates();
      showToast(res.message, !res.success);
      if (res.success) {
        setUpdateCheck((prev) =>
          prev
            ? {
                ...prev,
                upToDate: true,
                filesToDownload: 0,
                downloadBytes: 0,
                filesToDelete: 0,
                sampleFiles: [],
              }
            : null,
        );
        await refreshGameCheck(config?.gamePath);
      }
    } catch (err) {
      showToast(String(err), true);
    } finally {
      setUpdateBusy("idle");
      setUpdateProgress(null);
    }
  }, [config?.gamePath, refreshGameCheck, showToast]);

  const handleCancelUpdate = useCallback(() => {
    void cancelGameUpdate();
    showToast("Отмена операции...");
  }, [showToast]);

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

  const handleUpdateLaunchParam = useCallback(
    <K extends keyof LaunchParams>(key: K, value: LaunchParams[K]) => {
      if (!config) return;
      const nextParams: LaunchParams = { ...config.launchParams, [key]: value };
      if (key === "windowMode" && value === true) {
        nextParams.oldWindow = false;
      }
      if (key === "oldWindow" && value === true) {
        nextParams.windowMode = false;
      }
      if (key === "weakPcLdo" && value === true) {
        nextParams.newGraphics = false;
      }
      if (key === "newGraphics" && value === true) {
        nextParams.weakPcLdo = false;
      }
      void persistConfig({ ...config, launchParams: nextParams });
    },
    [config, persistConfig],
  );

  if (!config) {
    return <div className="app-shell" />;
  }

  const bgUrl = resolveWallpaperUrl(config.appearance.wallpaperId);
  const winter = config.appearance.winterMode;
  const compact = config.appearance.compactMode;

  if (compact) {
    return (
      <div
        className="app-shell compact-mode"
        data-winter={winter ? "true" : "false"}
        data-accent={!winter && previewAccent ? previewAccent : undefined}
      >
        <div className="bg-photo" style={{ backgroundImage: `url('${bgUrl}')` }} />
        <div className="bg-scrim compact-scrim" />
        <SnowOverlay active={winter} />

        <div className="foreground">
          {toast && (
            <div className={`toast compact-toast ${toast.isError ? "error" : ""}`} role="status">
              {toast.isError ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
              <span>{toast.message}</span>
            </div>
          )}

          <CompactView
            config={config}
            servers={servers}
            selectedServer={selectedServer}
            serversLoading={serversLoading}
            gtaRunning={gtaRunning}
            launching={launching}
            onNicknameChange={(nick) => setConfig({ ...config, nickname: nick })}
            onNicknameCommit={() => void persistConfig(config)}
            onSelectServer={(num) => void persistConfig({ ...config, selectedServer: num })}
            onRefreshServers={() => void refreshServers(false)}
            onAddSavedLogin={handleAddSavedLogin}
            onApplySavedLogin={handleApplySavedLogin}
            onUpdateLaunchParam={handleUpdateLaunchParam}
            onToggleWinter={() =>
              void persistConfig({
                ...config,
                appearance: { ...config.appearance, winterMode: !winter },
              })
            }
            onExitCompact={() => void handleToggleCompactMode(false)}
            onLaunch={() => void handleLaunchForServer(selectedServer)}
          />
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: TabId; label: string }> = [
    { id: "launch", label: "Запуск" },
    { id: "servers", label: "Серверы" },
    { id: "mods", label: "Моды" },
    { id: "monitoring", label: "Мониторинг" },
    { id: "taxes", label: "Налоги" },
    { id: "chatlog", label: "Чатлог" },
    { id: "settings", label: "Настройки" },
  ];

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
            <PanelFrostDecor active={winter} variant="popover" />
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
          {navItems.map((item) => (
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
      data-accent={!winter && previewAccent ? previewAccent : undefined}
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
              season={seasonMap[config.selectedServer] ?? null}
              showSeasonOnHome={config.appearance.showSeasonOnHome}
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
              onLaunch={() => void handleLaunchForServer(selectedServer)}
            />
          ) : (
            <>
              {tab === "servers" ? (
                <ServersView
                  servers={servers}
                  selectedServerNumber={config.selectedServer}
                  favoriteServers={config.favoriteServers}
                  savedLogins={config.savedLogins}
                  currentNickname={config.nickname}
                  playtime={playtime}
                  seasonMap={seasonMap}
                  loading={serversLoading}
                  winterMode={winter}
                  launching={launching}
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
                  onSelectSavedNickname={(nick, srvNum) => {
                    void persistConfig({
                      ...config,
                      nickname: nick,
                      selectedServer: srvNum,
                    });
                    showToast(`Выбран ник: ${nick}`);
                  }}
                  onLaunchServer={(srv) => void handleLaunchForServer(srv)}
                  onEnsureSeason={ensureSeason}
                />
              ) : tab === "mods" ? (
                <ModsView
                  mods={mods}
                  loading={modsLoading}
                  busyModId={busyModId}
                  progress={modProgress}
                  winterMode={winter}
                  onRefresh={() => void refreshMods(false)}
                  onInstallMod={(mod) => void handleInstallMod(mod)}
                  onUninstallMod={(mod) => void handleUninstallMod(mod)}
                />
              ) : tab === "monitoring" ? (
                <MonitoringView
                  servers={servers}
                  defaultServerNumber={config.selectedServer}
                  winterMode={winter}
                  onNotify={showToast}
                />
              ) : tab === "taxes" ? (
                <TaxCalculatorView winterMode={winter} onNotify={showToast} />
              ) : tab === "chatlog" ? (
                <ChatlogView winterMode={winter} onNotify={showToast} />
              ) : (
                <SettingsView
                  config={config}
                  gameCheck={gameCheck}
                  winterMode={winter}
                  updateCheck={updateCheck}
                  updateProgress={updateProgress}
                  updateBusy={updateBusy}
                  onUpdateConfig={(next) =>
                    void persistConfig(next, next.gamePath !== config.gamePath)
                  }
                  onPickGameDir={() => void handlePickGameDir()}
                  onRecheckGame={(pathOverride) => {
                    const target =
                      pathOverride && pathOverride.length > 0 ? pathOverride : config.gamePath;
                    void refreshGameCheck(target).then(() =>
                      showToast("Проверка папки игры завершена"),
                    );
                  }}
                  onOpenGameFolder={() => {
                    if (config.gamePath) {
                      void openFolder(config.gamePath).catch((err) => showToast(String(err), true));
                    }
                  }}
                  onCheckUpdates={() => void handleCheckUpdates()}
                  onInstallUpdates={() => void handleInstallUpdates()}
                  onCancelUpdate={handleCancelUpdate}
                  onToggleCompactMode={(nextCompact) => void handleToggleCompactMode(nextCompact)}
                  onToggleOfficialSettingsSync={(enabled) =>
                    void handleToggleOfficialSettingsSync(enabled)
                  }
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
