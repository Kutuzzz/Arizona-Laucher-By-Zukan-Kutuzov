import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  ArizonaModItem,
  ChatlogContent,
  ChatlogFileInfo,
  ChatlogSearchHit,
  GameCheckStatus,
  GamePhase,
  GameUpdateCheckResult,
  GameUpdateInstallResult,
  GameUpdateProgress,
  LauncherConfig,
  LaunchResult,
  ModActionResult,
  ModInstallProgress,
  MonitoringSearchRequest,
  MonitoringSearchResult,
  MonServerBlock,
  OfficialImportResult,
  OfficialSyncToggleResult,
  PlaytimeSnapshot,
  PropertyIdEntry,
  PropertyIdRequest,
  SeasonInfo,
  ServerInfo,
} from "./types";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

const PREVIEW_CONFIG: LauncherConfig = {
  gamePath: "C:\\Games\\Arizona launcher",
  nickname: "Zukan_Kutuzov",
  selectedServer: 8,
  favoriteServers: [1, 8],
  savedLogins: [
    {
      id: "login-1",
      nickname: "Zukan_Kutuzov",
      serverNumber: 8,
      autologinPassword: "",
    },
    { id: "login-2", nickname: "Player_One", serverNumber: 8, autologinPassword: "" },
    { id: "login-3", nickname: "Player_Two", serverNumber: 1, autologinPassword: "" },
  ],
  installedMods: {},
  serverPlaytimeSecs: {
    "8": 52_320, // 14ч 32мин
    "1": 11_700, // 3ч 15мин
    "10": 4_200, // 1ч 10мин
  },
  autoUpdateOnLaunch: false,
  useOfficialSettings: true,
  officialOverrides: [],
  clientUserId: "",
  launchParams: {
    memoryMb: 2048,
    widescreen: true,
    autologin: true,
    autologinPassword: "",
    windowMode: false,
    oldWindow: false,
    enableGrass: true,
    authCefEnable: true,
    weakPcLdo: false,
    preloadLdo: false,
    newGraphics: true,
    oldResolution: false,
    allowHdr: false,
    cefDirtyRects: false,
    seasons: false,
    modernScale: true,
    showDialogIds: false,
    skipMonitorDialog: true,
    cdn: "1,1,1",
  },
  appearance: {
    wallpaperId: "mountain-dusk",
    winterMode: false,
    compactMode: false,
    showSeasonOnHome: true,
  },
};

const PREVIEW_SERVERS: ServerInfo[] = [
  {
    number: 1,
    name: "Phoenix",
    ip: "185.169.134.3",
    port: 7777,
    online: 842,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
  {
    number: 2,
    name: "Tucson",
    ip: "185.169.134.4",
    port: 7777,
    online: 791,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
  {
    number: 3,
    name: "Scottdale",
    ip: "185.169.134.43",
    port: 7777,
    online: 685,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
  {
    number: 4,
    name: "Chandler",
    ip: "185.169.134.44",
    port: 7777,
    online: 612,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
  {
    number: 5,
    name: "Brainburg",
    ip: "185.169.134.45",
    port: 7777,
    online: 704,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
  {
    number: 6,
    name: "Saint Rose",
    ip: "185.169.134.5",
    port: 7777,
    online: 648,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
  {
    number: 7,
    name: "Mesa",
    ip: "185.169.134.59",
    port: 7777,
    online: 763,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
  {
    number: 8,
    name: "Red-Rock",
    ip: "185.169.134.61",
    port: 7777,
    online: 918,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
  {
    number: 9,
    name: "Yuma",
    ip: "185.169.134.107",
    port: 7777,
    online: 589,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
  {
    number: 10,
    name: "Surprise",
    ip: "185.169.134.109",
    port: 7777,
    online: 731,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
];

let previewMods: ArizonaModItem[] = [
  {
    id: 1,
    title: "Moonloader",
    author: "FYP",
    version: "26.7.1",
    shortDescription:
      "MoonLoader — современный мод для GTA San Andreas для загрузки Lua-скриптов и плагинов.",
    description:
      "MoonLoader вносит возможность загрузки Lua-скриптов в игру, поддерживает библиотеки CLEO и SAMPFUNCS.",
    category: "script",
    imageUrl: "",
    monthDownloads: 1563,
    totalDownloads: 185696,
    dependencyModsIds: [],
    isTopOfMonth: true,
    installed: true,
  },
  {
    id: 72,
    title: "Anti-AFK",
    author: "Arizona",
    version: "1",
    shortDescription: "Плагин предотвращает уход в AFK при сворачивании игры.",
    description: "Плагин предотвращает уход в AFK при сворачивании игры.",
    category: "script",
    imageUrl: "",
    monthDownloads: 1451,
    totalDownloads: 62087,
    dependencyModsIds: [],
    isTopOfMonth: true,
    installed: false,
  },
];

let previewConfigState: LauncherConfig = structuredClone(PREVIEW_CONFIG);

export async function getConfig(): Promise<LauncherConfig> {
  if (!isTauriRuntime()) return structuredClone(previewConfigState);
  return invoke<LauncherConfig>("get_config");
}

export async function saveConfig(config: LauncherConfig): Promise<LauncherConfig> {
  if (!isTauriRuntime()) {
    previewConfigState = structuredClone(config);
    return structuredClone(previewConfigState);
  }
  return invoke<LauncherConfig>("save_config", { config });
}

export async function toggleOfficialSettingsSync(
  enabled: boolean,
): Promise<OfficialSyncToggleResult> {
  if (!isTauriRuntime()) {
    previewConfigState = {
      ...previewConfigState,
      useOfficialSettings: enabled,
      officialOverrides: [],
    };
    return { officialFound: true, config: structuredClone(previewConfigState) };
  }
  return invoke<OfficialSyncToggleResult>("toggle_official_settings_sync", { enabled });
}

export async function importOfficialSettings(): Promise<OfficialImportResult> {
  if (!isTauriRuntime()) {
    return {
      found: true,
      fprint: null,
      gamePath: "C:\\Games\\Arizona launcher",
      nickname: "Player_One",
      selectedServer: 8,
      memoryMb: 2048,
      widescreen: true,
      autologin: true,
      windowMode: false,
      enableGrass: true,
      authCefEnable: true,
      weakPcLdo: false,
      preloadLdo: false,
      newGraphics: true,
      oldResolution: false,
      allowHdr: false,
      cefDirtyRects: false,
    };
  }
  return invoke<OfficialImportResult>("import_official_settings");
}

export async function fetchServers(): Promise<ServerInfo[]> {
  if (!isTauriRuntime()) return PREVIEW_SERVERS;
  return invoke<ServerInfo[]>("fetch_servers");
}

export async function checkGameDir(gamePathOverride?: string): Promise<GameCheckStatus> {
  if (!isTauriRuntime()) {
    return {
      valid: true,
      gameDir: gamePathOverride || previewConfigState.gamePath,
      hasGtaExe: true,
      hasArizonaAsi: true,
      missingCritical: [],
    };
  }
  return invoke<GameCheckStatus>("check_game_dir", {
    gamePathOverride: gamePathOverride ?? null,
  });
}

export async function startGame(params: {
  nickname: string;
  serverNumber: number;
  serverIp: string;
  serverPort: number;
  gamePath?: string;
  autologinPassword?: string;
}): Promise<LaunchResult> {
  if (!isTauriRuntime()) {
    return {
      success: true,
      message: `Тестовый запуск для ${params.nickname}`,
      pid: 4242,
    };
  }
  return invoke<LaunchResult>("start_game", {
    nickname: params.nickname,
    serverNumber: params.serverNumber,
    serverIp: params.serverIp,
    serverPort: params.serverPort,
    gamePath: params.gamePath ?? null,
    autologinPassword: params.autologinPassword ?? null,
  });
}

export async function isGtaRunning(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>("is_gta_running");
}

export async function getGamePhase(): Promise<GamePhase> {
  if (!isTauriRuntime()) return "idle";
  const raw = await invoke<string>("get_game_phase");
  if (raw === "starting" || raw === "connecting" || raw === "in_game") {
    return raw;
  }
  return "idle";
}

export async function onGamePhaseUpdated(handler: (phase: GamePhase) => void): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<string>("game-phase-updated", (event) => {
    const raw = event.payload;
    if (raw === "starting" || raw === "connecting" || raw === "in_game" || raw === "idle") {
      handler(raw);
    }
  });
}

export async function openFolder(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("open_folder", { path });
}

export async function fetchArizonaMods(): Promise<ArizonaModItem[]> {
  if (!isTauriRuntime()) return structuredClone(previewMods);
  return invoke<ArizonaModItem[]>("fetch_arizona_mods");
}

export async function installArizonaMod(params: {
  modId: number;
  version: string;
  title: string;
}): Promise<ModActionResult> {
  if (!isTauriRuntime()) {
    previewMods = previewMods.map((m) => (m.id === params.modId ? { ...m, installed: true } : m));
    return { success: true, message: `Мод «${params.title}» установлен`, filesCount: 3 };
  }
  return invoke<ModActionResult>("install_arizona_mod", params);
}

export async function uninstallArizonaMod(params: {
  modId: number;
  version: string;
  title: string;
}): Promise<ModActionResult> {
  if (!isTauriRuntime()) {
    previewMods = previewMods.map((m) => (m.id === params.modId ? { ...m, installed: false } : m));
    return { success: true, message: `Мод «${params.title}» удалён`, filesCount: 3 };
  }
  return invoke<ModActionResult>("uninstall_arizona_mod", params);
}

export async function onModProgress(
  handler: (progress: ModInstallProgress) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<ModInstallProgress>("arizona-mod-progress", (event) => handler(event.payload));
}

export async function checkGameUpdates(): Promise<GameUpdateCheckResult> {
  if (!isTauriRuntime()) {
    return {
      upToDate: false,
      totalManifestFiles: 1842,
      okFiles: 1839,
      filesToDownload: 3,
      downloadBytes: 48_750_000,
      filesToDelete: 0,
      dateFixCount: 1,
      cdnUsed: "https://pc.az-ins.com/release",
      sampleFiles: ["arizona.asi", "models/arizona_items.img", "cef/assets/hud.pak"],
    };
  }
  return invoke<GameUpdateCheckResult>("check_game_updates");
}

export async function installGameUpdates(): Promise<GameUpdateInstallResult> {
  if (!isTauriRuntime()) {
    return {
      success: true,
      message: "Обновление завершено: скачано 3 файлов (46.5 МБ)",
      downloadedFiles: 3,
      downloadedBytes: 48_750_000,
      deletedFiles: 0,
      fixedDates: 1,
    };
  }
  return invoke<GameUpdateInstallResult>("install_game_updates");
}

export async function cancelGameUpdate(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("cancel_game_update");
}

export async function onGameUpdateProgress(
  handler: (progress: GameUpdateProgress) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<GameUpdateProgress>("game-update-progress", (event) => handler(event.payload));
}

export async function getAllSeasons(): Promise<Record<number, SeasonInfo>> {
  if (!isTauriRuntime()) {
    const out: Record<number, SeasonInfo> = {};
    const labels = [
      { id: 0, label: "По инфе" },
      { id: 1, label: "Скорострелы" },
      { id: 2, label: "Автогонки" },
      { id: 3, label: "По новому" },
    ];
    for (const srv of PREVIEW_SERVERS) {
      const m =
        srv.number === 8
          ? { id: 3, label: "По новому" }
          : srv.number === 1
            ? { id: 2, label: "Автогонки" }
            : labels[srv.number % labels.length];
      out[srv.number] = { serverNumber: srv.number, seasonId: m.id, label: m.label };
    }
    return out;
  }
  return invoke<Record<number, SeasonInfo>>("get_all_seasons");
}

export async function onSeasonsUpdated(
  handler: (seasons: Record<number, SeasonInfo>) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<Record<number, SeasonInfo>>("seasons-updated", (event) => handler(event.payload));
}

export async function fetchServerSeason(serverNumber: number): Promise<SeasonInfo> {
  if (!isTauriRuntime()) {
    const map: Record<number, { id: number; label: string }> = {
      1: { id: 2, label: "Автогонки" },
      8: { id: 3, label: "По новому" },
      10: { id: 1, label: "Скорострелы" },
    };
    const m = map[serverNumber] ?? { id: 3, label: "По новому" };
    return { serverNumber, seasonId: m.id, label: m.label };
  }
  return invoke<SeasonInfo>("fetch_server_season", { serverNumber });
}

export async function pingServer(ip: string, port: number): Promise<number | null> {
  if (!isTauriRuntime()) {
    return ip.endsWith(".61") ? 58 : 44;
  }
  return invoke<number | null>("ping_server", { ip, port });
}

export async function getPlaytimeSnapshot(): Promise<PlaytimeSnapshot> {
  if (!isTauriRuntime()) {
    return {
      perServerSecs: previewConfigState.serverPlaytimeSecs,
      activeServer: null,
      inGameActive: false,
    };
  }
  return invoke<PlaytimeSnapshot>("get_playtime_snapshot");
}

export async function onPlaytimeUpdated(
  handler: (snapshot: PlaytimeSnapshot) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<PlaytimeSnapshot>("playtime-updated", (event) => handler(event.payload));
}

export async function onTrayLaunchResult(
  handler: (result: LaunchResult) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<LaunchResult>("tray-launch-result", (event) => handler(event.payload));
}

export async function searchMonitoring(
  request: MonitoringSearchRequest,
): Promise<MonitoringSearchResult> {
  if (!isTauriRuntime()) {
    return {
      criterion: request.criterion,
      allServers: request.allServers,
      houses: [
        {
          id: 214,
          apiId: 215,
          name: "VineWood Mansion",
          owner: request.nickname || "Zukan_Kutuzov",
          status: "owned",
          auStartPrice: 0,
          auMinBet: 0,
          auTimeEnd: 0,
        },
        {
          id: 508,
          apiId: 509,
          name: "Red-Rock Villa",
          owner: request.nickname || "Zukan_Kutuzov",
          status: "owned",
          auStartPrice: 0,
          auMinBet: 0,
          auTimeEnd: 0,
        },
      ],
      businesses: [
        {
          id: 42,
          apiId: 43,
          name: "Магазин 24/7",
          owner: request.nickname || "Zukan_Kutuzov",
          status: "owned",
          auStartPrice: 0,
          auMinBet: 0,
          auTimeEnd: 0,
        },
      ],
      groupedHouses: [],
      groupedBusinesses: [],
      serverBlocks: [],
    };
  }
  return invoke<MonitoringSearchResult>("search_monitoring", { request });
}

export async function fetchSpecialProperties(mode: "state" | "auction"): Promise<MonServerBlock[]> {
  if (!isTauriRuntime()) {
    return [
      {
        serverNumber: 8,
        serverLabel: "08 · Red-Rock",
        houses: [
          {
            id: 20,
            apiId: 21,
            name: "Nosell",
            owner: mode === "auction" ? "Kedroviy_Oreh" : "The State",
            status: mode,
            auStartPrice: 500_123_123,
            auMinBet: 100_123,
            auTimeEnd: Math.floor(Date.now() / 1000) + 7400,
          },
        ],
        businesses: [],
      },
    ];
  }
  return invoke<MonServerBlock[]>("fetch_special_properties", { mode });
}

export async function searchPropertyById(request: PropertyIdRequest): Promise<PropertyIdEntry[]> {
  if (!isTauriRuntime()) {
    return [
      {
        serverNumber: request.serverNumber,
        serverLabel: "08 · Red-Rock",
        propType: request.propType,
        item: {
          id: request.propId,
          apiId: request.propId + 1,
          name: request.propType === "house" ? "VineWood" : "Амуниция/Тир",
          owner: "Misha_Smail",
          status: "owned",
          auStartPrice: 0,
          auMinBet: 0,
          auTimeEnd: 0,
        },
      },
    ];
  }
  return invoke<PropertyIdEntry[]>("search_property_by_id", { request });
}

export async function listChatlogFiles(): Promise<ChatlogFileInfo[]> {
  if (!isTauriRuntime()) {
    return [
      {
        filename: "2026-12-14 02-44-29.txt",
        displayDate: "14.12.2026 02:44",
        sizeBytes: 3384,
        modifiedTs: 1_797_205_469,
      },
      {
        filename: "2026-12-13 23-14-12.txt",
        displayDate: "13.12.2026 23:14",
        sizeBytes: 2998,
        modifiedTs: 1_797_192_852,
      },
    ];
  }
  return invoke<ChatlogFileInfo[]>("list_chatlog_files");
}

export async function readChatlogFile(
  filename: string,
  query?: string,
  filter?: string,
): Promise<ChatlogContent> {
  if (!isTauriRuntime()) {
    const sample = [
      {
        lineNumber: 1,
        raw: "[02:44:29] Добро пожаловать на {862626}Arizona Role Play {9999CC}(0.3.7 R3)",
        clean: "[02:44:29] Добро пожаловать на Arizona Role Play (0.3.7 R3)",
      },
      {
        lineNumber: 5,
        raw: "[02:44:41] Успешный вход. Приятной игры на сервере",
        clean: "[02:44:41] Успешный вход. Приятной игры на сервере",
      },
      {
        lineNumber: 12,
        raw: "[02:45:12] {DFCFCF}[Подсказка] {DC4747}На сервере есть инвентарь, используйте клавишу Y.",
        clean: "[02:45:12] [Подсказка] На сервере есть инвентарь, используйте клавишу Y.",
      },
      {
        lineNumber: 24,
        raw: "[02:48:00] {73B461}[PayDay] {FFFFFF}Вы получили зарплату $145,000 и 12 AZ-Coins.",
        clean: "[02:48:00] [PayDay] Вы получили зарплату $145,000 и 12 AZ-Coins.",
      },
    ];
    return {
      filename,
      totalLines: sample.length,
      matchedLines: sample.length,
      truncated: false,
      lines: sample,
    };
  }
  return invoke<ChatlogContent>("read_chatlog_file", {
    filename,
    query: query || null,
    filter: filter || null,
  });
}

export async function searchAllChatlogs(query: string): Promise<ChatlogSearchHit[]> {
  if (!isTauriRuntime()) {
    return [
      {
        filename: "2026-12-14 02-44-29.txt",
        displayDate: "14.12.2026 02:44",
        lineNumber: 24,
        raw: "[02:48:00] {73B461}[PayDay] {FFFFFF}Вы получили зарплату $145,000 и 12 AZ-Coins.",
        clean: "[02:48:00] [PayDay] Вы получили зарплату $145,000 и 12 AZ-Coins.",
      },
    ];
  }
  return invoke<ChatlogSearchHit[]>("search_all_chatlogs", { query });
}

export async function openChatlogFolder(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("open_chatlog_folder");
}

export async function setCompactModeWindow(compact: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_compact_mode", { compact });
}

export async function pickGameDirectory(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Выберите папку с игрой Arizona RP (где находится gta_sa.exe)",
  });
  return typeof selected === "string" ? selected : null;
}

export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("toggle_window_size");
}

export async function closeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().close();
}

export async function updateSplashProgress(percent: number, status: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("update_splash_progress", { percent, status });
  } catch {
    // ignore if splash already closed
  }
}

export async function completeSplash(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("complete_splash");
  } catch {
    // ignore if splash already closed
  }
}
