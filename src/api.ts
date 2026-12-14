import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  ArizonaModItem,
  GameCheckStatus,
  GameUpdateCheckResult,
  GameUpdateInstallResult,
  GameUpdateProgress,
  LauncherConfig,
  LaunchResult,
  ModActionResult,
  ModInstallProgress,
  OfficialImportResult,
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
  favoriteServers: [],
  savedLogins: [
    { id: "login-1", nickname: "Zukan_Kutuzov", serverNumber: 8 },
    { id: "login-2", nickname: "Artem_Torbov", serverNumber: 1 },
  ],
  installedMods: {},
  launchParams: {
    memoryMb: 2048,
    widescreen: true,
    autologin: true,
    windowMode: false,
    oldWindow: false,
    enableGrass: true,
    authCefEnable: true,
    weakPcLdo: false,
    allowHdr: false,
    seasons: false,
    modernScale: false,
    showDialogIds: false,
    cdn: "1,1,1",
  },
  appearance: {
    wallpaperId: "mountain-dusk",
    winterMode: false,
    compactMode: false,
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
    online: 719,
    maxPlayers: 1000,
    password: false,
    iconUrl: "",
    isViceCity: false,
  },
  {
    number: 101,
    name: "Vice City",
    ip: "80.66.82.147",
    port: 7777,
    online: 571,
    maxPlayers: 750,
    password: true,
    iconUrl: "",
    isViceCity: true,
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
  {
    id: 75,
    title: "Arizona Helper",
    author: "MTG MODS",
    version: "1.9.1",
    shortDescription: "Универсальный хелпер для игроков Arizona Online с биндером и меню /helper.",
    description: "Универсальный хелпер для фракций и удобного управления.",
    category: "script",
    imageUrl: "",
    monthDownloads: 1268,
    totalDownloads: 13667,
    dependencyModsIds: [1],
    isTopOfMonth: false,
    installed: false,
  },
  {
    id: 23,
    title: "Смена времени и погоды",
    author: "Cosmo",
    version: "3",
    shortDescription: "Скрипт для локальной смены времени (/st) и погоды (/sw) в игре.",
    description: "Позволяет задать и зафиксировать комфортное время суток и погоду.",
    category: "script",
    imageUrl: "",
    monthDownloads: 1172,
    totalDownloads: 145268,
    dependencyModsIds: [1],
    isTopOfMonth: false,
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

export async function importOfficialSettings(): Promise<OfficialImportResult> {
  if (!isTauriRuntime()) {
    return {
      found: true,
      gamePath: "C:\\Games\\Arizona launcher",
      nickname: "Artem_Torbov",
      selectedServer: 8,
      memoryMb: 2048,
      widescreen: true,
      autologin: true,
      windowMode: false,
      enableGrass: true,
      authCefEnable: true,
      weakPcLdo: false,
      allowHdr: false,
    };
  }
  return invoke<OfficialImportResult>("import_official_settings");
}

export async function getConfigDir(): Promise<string> {
  if (!isTauriRuntime()) return "C:\\Users\\pavel\\AppData\\Roaming\\Arizona Launcher by Kutuzov";
  return invoke<string>("get_config_dir");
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
}): Promise<LaunchResult> {
  if (!isTauriRuntime()) {
    return {
      success: true,
      message: `Тестовый запуск для ${params.nickname}`,
      pid: 4242,
    };
  }
  return invoke<LaunchResult>("start_game", params);
}

export async function isGtaRunning(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>("is_gta_running");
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
  if (!isTauriRuntime()) {
    return () => {};
  }
  return listen<ModInstallProgress>("arizona-mod-progress", (event) => {
    handler(event.payload);
  });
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
  if (!isTauriRuntime()) {
    return () => {};
  }
  return listen<GameUpdateProgress>("game-update-progress", (event) => {
    handler(event.payload);
  });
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
  await getCurrentWindow().toggleMaximize();
}

export async function closeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().close();
}
