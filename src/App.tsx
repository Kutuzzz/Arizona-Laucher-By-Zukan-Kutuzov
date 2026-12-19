import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Play,
  Snowflake,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  cancelGameUpdate,
  checkGameDir,
  checkGameUpdates,
  completeSplash,
  fetchArizonaMods,
  fetchServerSeason,
  fetchServers,
  getAllSeasons,
  getConfig,
  getGamePhase,
  getPlaytimeSnapshot,
  installArizonaMod,
  installGameUpdates,
  isGtaRunning,
  isTauriRuntime,
  onGamePhaseUpdated,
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
  updateSplashProgress,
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
  GamePhase,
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
  const [gamePhase, setGamePhase] = useState<GamePhase>("idle");
  const [launching, setLaunching] = useState(false);
  const [savedMenuOpen, setSavedMenuOpen] = useState(false);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [editingPassId, setEditingPassId] = useState<string | null>(null);
  const [savedPassDraft, setSavedPassDraft] = useState("");
  const [showSavedPass, setShowSavedPass] = useState(false);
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
    const initStartedAt = performance.now();

    const preloadImage = (url: string, timeoutMs = 800) =>
      new Promise<void>((resolve) => {
        if (!url) {
          resolve();
          return;
        }
        const img = new Image();
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        const timer = window.setTimeout(done, timeoutMs);
        img.onload = () => {
          window.clearTimeout(timer);
          done();
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          done();
        };
        img.src = url;
      });

    const init = async () => {
      try {
        void updateSplashProgress(28, "Загрузка конфигурации...");
        const loaded = await getConfig();
        if (!mounted) return;
        if (!isTauriRuntime()) {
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
          if (qs.get("savedOpen") === "1") {
            setSavedMenuOpen(true);
          }
          if (qs.get("savedPassOpen") === "1") {
            setSavedMenuOpen(true);
            if (loaded.savedLogins[0]) {
              setEditingPassId(loaded.savedLogins[0].id);
              setSavedPassDraft(loaded.savedLogins[0].autologinPassword ?? "");
            }
          }
          if (qs.get("navOpen") === "1") {
            setNavDrawerOpen(true);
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
          const qPhase = qs.get("gamePhase");
          if (qPhase === "starting" || qPhase === "connecting" || qPhase === "in_game") {
            setGamePhase(qPhase);
          }
        }
        setConfig(loaded);

        void updateSplashProgress(56, "Получение списка серверов...");
        const wallpaperUrl = resolveWallpaperUrl(loaded.appearance.wallpaperId);

        const startupDataPromise = Promise.all([
          getPlaytimeSnapshot().catch(() => null),
          getAllSeasons().catch(() => ({}) as Record<number, SeasonInfo>),
          getGamePhase().catch(() => "idle" as GamePhase),
          refreshServers(true),
          refreshGameCheck(loaded.gamePath),
          preloadImage(wallpaperUrl, 850),
        ]);

        const softTimeout = new Promise<null>((resolve) => {
          window.setTimeout(() => resolve(null), 2200);
        });

        const startupRes = await Promise.race([startupDataPromise, softTimeout]);
        if (mounted && startupRes) {
          const [ptSnap, cachedSeasons, initialPhase] = startupRes;
          if (cachedSeasons && Object.keys(cachedSeasons).length > 0) {
            for (const key of Object.keys(cachedSeasons)) {
              seasonLoadedRef.current.add(Number(key));
            }
            setSeasonMap((prev) => ({ ...prev, ...cachedSeasons }));
          }
          if (ptSnap) {
            setPlaytime(ptSnap);
          }
          if (isTauriRuntime()) {
            setGamePhase(initialPhase);
          }
        } else {
          // Still hydrate playtime/seasons when the slower network call completes in background
          void startupDataPromise.then(([ptSnap, cachedSeasons, initialPhase]) => {
            if (!mounted) return;
            if (cachedSeasons && Object.keys(cachedSeasons).length > 0) {
              for (const key of Object.keys(cachedSeasons)) {
                seasonLoadedRef.current.add(Number(key));
              }
              setSeasonMap((prev) => ({ ...prev, ...cachedSeasons }));
            }
            if (ptSnap) {
              setPlaytime(ptSnap);
            }
            if (isTauriRuntime()) {
              setGamePhase(initialPhase);
            }
          });
        }

        ensureSeason(loaded.selectedServer);
        void refreshMods(true);

        void updateSplashProgress(90, "Подготовка интерфейса...");
        const elapsed = performance.now() - initStartedAt;
        if (isTauriRuntime() && elapsed < 680) {
          await new Promise((resolve) => window.setTimeout(resolve, 680 - elapsed));
        }
        await completeSplash();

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
        await completeSplash();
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
    if (!savedMenuOpen && !navDrawerOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        savedMenuOpen &&
        target.closest(".saved-popover") === null &&
        target.closest(".saved-logins-box") === null
      ) {
        setSavedMenuOpen(false);
        setEditingPassId(null);
      }
      if (
        navDrawerOpen &&
        target.closest(".nav-drawer") === null &&
        target.closest(".nav-toggle-btn") === null
      ) {
        setNavDrawerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (editingPassId) {
        setEditingPassId(null);
      } else if (savedMenuOpen) {
        setSavedMenuOpen(false);
      } else if (navDrawerOpen) {
        setNavDrawerOpen(false);
      }
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [savedMenuOpen, navDrawerOpen, editingPassId]);

  useEffect(() => {
    let cancelled = false;
    let unlistenMod: (() => void) | null = null;
    let unlistenUpd: (() => void) | null = null;
    let unlistenPt: (() => void) | null = null;
    let unlistenPhase: (() => void) | null = null;
    let unlistenTray: (() => void) | null = null;
    let unlistenSeasons: (() => void) | null = null;

    const attach = (promise: Promise<() => void>, assign: (fn: () => void) => void) => {
      void promise.then((fn) => {
        if (cancelled) {
          fn();
        } else {
          assign(fn);
        }
      });
    };

    attach(
      onModProgress((prog) => setModProgress(prog)),
      (fn) => {
        unlistenMod = fn;
      },
    );
    attach(
      onGameUpdateProgress((prog) => setUpdateProgress(prog)),
      (fn) => {
        unlistenUpd = fn;
      },
    );
    attach(
      onPlaytimeUpdated((snap) => setPlaytime(snap)),
      (fn) => {
        unlistenPt = fn;
      },
    );
    attach(
      onGamePhaseUpdated((phase) => setGamePhase(phase)),
      (fn) => {
        unlistenPhase = fn;
      },
    );
    attach(
      onTrayLaunchResult((res) => {
        if (res.success) {
          setGamePhase((prev) => (prev === "idle" ? "starting" : prev));
        } else {
          showToast(res.message, true);
        }
      }),
      (fn) => {
        unlistenTray = fn;
      },
    );
    attach(
      onSeasonsUpdated((map) => {
        for (const key of Object.keys(map)) {
          seasonLoadedRef.current.add(Number(key));
        }
        setSeasonMap((prev) => ({ ...prev, ...map }));
      }),
      (fn) => {
        unlistenSeasons = fn;
      },
    );

    return () => {
      cancelled = true;
      if (unlistenMod) unlistenMod();
      if (unlistenUpd) unlistenUpd();
      if (unlistenPt) unlistenPt();
      if (unlistenPhase) unlistenPhase();
      if (unlistenTray) unlistenTray();
      if (unlistenSeasons) unlistenSeasons();
    };
  }, [showToast]);

  useEffect(() => {
    const srvTimer = window.setInterval(() => {
      void refreshServers(true);
    }, 45_000);
    const gtaTimer = window.setInterval(() => {
      if (!isTauriRuntime()) return;
      void getGamePhase()
        .then(setGamePhase)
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
      if (!match) return `№${padNum(num)}`;
      return match.isViceCity ? "VC · Vice City" : `${padNum(match.number)} · ${match.name}`;
    },
    [servers],
  );

  const handleLaunchForServer = useCallback(
    async (
      targetServer: ServerInfo | null,
      overrides?: { nickname?: string; autologinPassword?: string },
    ) => {
      if (!config) return;
      const srv = targetServer ?? selectedServer;
      if (!srv) {
        showToast("Список серверов ещё не загружен — обновите список на вкладке «Серверы»", true);
        return;
      }
      const launchNick = (overrides?.nickname ?? config.nickname).trim();
      setLaunching(true);
      try {
        const res = await startGame({
          nickname: launchNick,
          serverNumber: srv.number,
          serverIp: srv.ip,
          serverPort: srv.port,
          gamePath: config.gamePath,
          autologinPassword: overrides?.autologinPassword,
        });
        if (res.success) {
          setGamePhase((prev) => (prev === "idle" ? "starting" : prev));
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

  const handleLaunchSavedLogin = useCallback(
    async (entry: SavedLogin) => {
      if (!config) return;
      const srv = servers.find((s) => s.number === entry.serverNumber) ?? null;
      if (!srv) {
        showToast("Сервер не найден в списке — обновите список серверов", true);
        return;
      }
      setSavedMenuOpen(false);
      setEditingPassId(null);
      setNavDrawerOpen(false);
      await persistConfig({
        ...config,
        nickname: entry.nickname,
        selectedServer: entry.serverNumber,
      });
      await handleLaunchForServer(srv, {
        nickname: entry.nickname,
        autologinPassword: entry.autologinPassword?.trim() || undefined,
      });
    },
    [config, servers, persistConfig, handleLaunchForServer, showToast],
  );

  const handleSaveSavedLoginPassword = useCallback(
    (entryId: string, rawPassword: string) => {
      if (!config) return;
      const clean = rawPassword.trim();
      const nextLogins = config.savedLogins.map((item) =>
        item.id === entryId ? { ...item, autologinPassword: clean } : item,
      );
      void persistConfig({ ...config, savedLogins: nextLogins });
      setEditingPassId(null);
      setShowSavedPass(false);
      showToast(
        clean.length > 0
          ? "Уникальный пароль сохранён для этого входа"
          : "Уникальный пароль очищен — будет использоваться стандартный",
      );
    },
    [config, persistConfig, showToast],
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
      autologinPassword: "",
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
      if (editingPassId === id) {
        setEditingPassId(null);
      }
      void persistConfig({
        ...config,
        savedLogins: config.savedLogins.filter((item) => item.id !== id),
      });
    },
    [config, editingPassId, persistConfig],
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
      <div className="app-shell compact-mode" data-winter={winter ? "true" : "false"}>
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
            gamePhase={gamePhase}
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
            onLaunch={() => {
              if (gamePhase === "in_game") {
                showToast("Игра уже запущена");
                return;
              }
              void handleLaunchForServer(selectedServer);
            }}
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

  const navPill = (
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
            setEditingPassId(null);
            setNavDrawerOpen(false);
            setTab(item.id);
          }}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );

  const favChipsRow =
    favoriteServerObjects.length > 0 ? (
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
    ) : null;

  const launchFavBar = favChipsRow ? (
    <div
      className={`launch-fav-bar ${navDrawerOpen ? "dimmed-hidden" : ""} ${savedMenuOpen ? "with-saved" : ""}`}
    >
      {favChipsRow}
    </div>
  ) : null;

  const launchNavDrawer = (
    <div className={`nav-drawer ${navDrawerOpen ? "open" : ""}`} aria-hidden={!navDrawerOpen}>
      {navPill}
    </div>
  );

  const launchSavedPopover = savedMenuOpen ? (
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
            const hasUniquePass = Boolean(entry.autologinPassword?.trim());
            const isEditingPass = editingPassId === entry.id;
            return (
              <div key={entry.id} className={`saved-item ${isCurrent ? "active" : ""}`}>
                <div className="saved-item-main">
                  <button
                    type="button"
                    className="saved-item-btn"
                    onClick={() => {
                      handleApplySavedLogin(entry);
                      setSavedMenuOpen(false);
                      setEditingPassId(null);
                    }}
                  >
                    <span className="saved-item-nick">{entry.nickname}</span>
                    <span className="saved-item-srv">{findServerLabel(entry.serverNumber)}</span>
                  </button>
                  <div className="saved-item-actions">
                    <button
                      type="button"
                      className="saved-act-btn play"
                      title="Быстрый запуск с этим ником и сервером"
                      aria-label={`Быстрый запуск ${entry.nickname}`}
                      disabled={launching}
                      onClick={() => void handleLaunchSavedLogin(entry)}
                    >
                      <Play size={12} fill="currentColor" />
                    </button>
                    <button
                      type="button"
                      className={`saved-act-btn key ${hasUniquePass ? "has-pass" : ""} ${isEditingPass ? "editing" : ""}`}
                      title={
                        hasUniquePass
                          ? "Уникальный пароль задан (нажмите, чтобы изменить)"
                          : "Задать уникальный пароль автологина"
                      }
                      aria-label={`Уникальный пароль для ${entry.nickname}`}
                      onClick={() => {
                        if (isEditingPass) {
                          setEditingPassId(null);
                          setShowSavedPass(false);
                        } else {
                          setEditingPassId(entry.id);
                          setSavedPassDraft(entry.autologinPassword ?? "");
                          setShowSavedPass(false);
                        }
                      }}
                    >
                      <KeyRound size={12.5} />
                    </button>
                    <button
                      type="button"
                      className="saved-act-btn danger"
                      title="Удалить из избранных"
                      aria-label={`Удалить ${entry.nickname}`}
                      onClick={() => handleRemoveSavedLogin(entry.id)}
                    >
                      <Trash2 size={12.5} />
                    </button>
                  </div>
                </div>

                {isEditingPass && (
                  <div className="saved-pass-editor">
                    <div className="saved-pass-input-wrap">
                      <input
                        type={showSavedPass ? "text" : "password"}
                        className="saved-pass-input"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="Уникальный пароль"
                        value={savedPassDraft}
                        onChange={(e) => setSavedPassDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            handleSaveSavedLoginPassword(entry.id, savedPassDraft);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="saved-pass-eye"
                        title={showSavedPass ? "Скрыть пароль" : "Показать пароль"}
                        onClick={() => setShowSavedPass((v) => !v)}
                      >
                        {showSavedPass ? <EyeOff size={12.5} /> : <Eye size={12.5} />}
                      </button>
                    </div>
                    <button
                      type="button"
                      className="saved-pass-save"
                      title="Сохранить пароль"
                      onClick={() => handleSaveSavedLoginPassword(entry.id, savedPassDraft)}
                    >
                      <Check size={13} strokeWidth={2.4} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  ) : null;

  const bottomSubbar = (
    <div className={`subbar ${favoriteServerObjects.length === 0 ? "nav-only" : ""}`}>
      {favChipsRow}
      <div className="nav-cluster">{navPill}</div>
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
              season={seasonMap[config.selectedServer] ?? null}
              showSeasonOnHome={config.appearance.showSeasonOnHome}
              gamePhase={gamePhase}
              launching={launching}
              savedMenuOpen={savedMenuOpen}
              navDrawerOpen={navDrawerOpen}
              favChips={launchFavBar}
              navDrawer={launchNavDrawer}
              savedPopover={launchSavedPopover}
              onNicknameChange={(nick) => setConfig({ ...config, nickname: nick })}
              onNicknameCommit={() => void persistConfig(config)}
              onOpenServersTab={() => {
                setSavedMenuOpen(false);
                setEditingPassId(null);
                setNavDrawerOpen(false);
                setTab("servers");
              }}
              onToggleSavedMenu={() => {
                setNavDrawerOpen(false);
                setSavedMenuOpen((v) => {
                  if (v) setEditingPassId(null);
                  return !v;
                });
              }}
              onToggleNavDrawer={() => {
                setSavedMenuOpen(false);
                setEditingPassId(null);
                setNavDrawerOpen((v) => !v);
              }}
              onAddSavedLogin={handleAddSavedLogin}
              onLaunch={() => {
                if (gamePhase === "in_game") {
                  showToast("Игра уже запущена");
                  return;
                }
                void handleLaunchForServer(selectedServer);
              }}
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
