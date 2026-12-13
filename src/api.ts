import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  GameCheckStatus,
  LauncherConfig,
  LaunchResult,
  MoonScriptsOverview,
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
  selectedServer: 1,
  favoriteServers: [1, 2, 7, 101],
  profiles: [
    { id: "default", label: "Основной", nickname: "Zukan_Kutuzov", serverNumber: 1 },
    { id: "reserve", label: "Запасной", nickname: "Artem_Torbov", serverNumber: 8 },
  ],
  activeProfileId: "default",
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
    customWallpaperPath: null,
    winterMode: false,
    winterWallpaperMode: "winter-highway",
    snowEffect: true,
  },
  behavior: {
    minimizeToTrayOnLaunch: true,
    closeToTray: false,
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

let previewConfigState: LauncherConfig = structuredClone(PREVIEW_CONFIG);
let previewScripts: MoonScriptsOverview = {
  moonloaderFound: true,
  moonloaderPath: "C:\\Games\\Arizona launcher\\moonloader",
  scripts: [
    {
      fileName: "AutoReboot.lua",
      displayName: "AutoReboot",
      enabled: true,
      compiled: false,
      sizeBytes: 2410,
    },
    {
      fileName: "SF Integration.lua",
      displayName: "SF Integration",
      enabled: true,
      compiled: false,
      sizeBytes: 4120,
    },
    {
      fileName: "reload_all.lua",
      displayName: "reload_all",
      enabled: true,
      compiled: false,
      sizeBytes: 1180,
    },
    {
      fileName: "fast_connect.luac",
      displayName: "fast_connect",
      enabled: true,
      compiled: true,
      sizeBytes: 18400,
    },
    {
      fileName: "hud_helper.lua.disabled",
      displayName: "hud_helper",
      enabled: false,
      compiled: false,
      sizeBytes: 9820,
    },
  ],
};

export function toAssetUrl(localPath: string | null): string | null {
  if (!localPath) return null;
  if (!isTauriRuntime()) return null;
  return convertFileSrc(localPath);
}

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

export async function setCustomWallpaper(sourcePath: string): Promise<LauncherConfig> {
  if (!isTauriRuntime()) return structuredClone(previewConfigState);
  return invoke<LauncherConfig>("set_custom_wallpaper", { sourcePath });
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
    const activeCount = previewScripts.scripts.filter((s) => s.enabled).length;
    return {
      valid: true,
      gameDir: gamePathOverride || previewConfigState.gamePath,
      hasGtaExe: true,
      hasArizonaAsi: true,
      hasMoonloader: true,
      missingCritical: [],
      activeScriptsCount: activeCount,
      totalScriptsCount: previewScripts.scripts.length,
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

export async function listMoonloaderScripts(
  gamePathOverride?: string,
): Promise<MoonScriptsOverview> {
  if (!isTauriRuntime()) return structuredClone(previewScripts);
  return invoke<MoonScriptsOverview>("list_moonloader_scripts", {
    gamePathOverride: gamePathOverride ?? null,
  });
}

export async function toggleMoonloaderScript(
  fileName: string,
  enable: boolean,
): Promise<MoonScriptsOverview> {
  if (!isTauriRuntime()) {
    previewScripts = {
      ...previewScripts,
      scripts: previewScripts.scripts.map((s) => {
        if (s.fileName !== fileName) return s;
        const nextName = enable ? s.fileName.replace(/\.disabled$/i, "") : `${s.fileName}.disabled`;
        return { ...s, fileName: nextName, enabled: enable };
      }),
    };
    return structuredClone(previewScripts);
  }
  return invoke<MoonScriptsOverview>("toggle_moonloader_script", { fileName, enable });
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

export async function pickWallpaperFile(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    directory: false,
    multiple: false,
    title: "Выберите изображение для фона лаунчера",
    filters: [{ name: "Изображения", extensions: ["jpg", "jpeg", "png", "webp"] }],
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

export async function startWindowDrag(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().startDragging();
}
