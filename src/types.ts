export type TabId = "launch" | "servers" | "mods" | "settings";

export interface PlayerProfile {
  id: string;
  label: string;
  nickname: string;
  serverNumber: number;
}

export interface LaunchParams {
  memoryMb: number;
  widescreen: boolean;
  autologin: boolean;
  windowMode: boolean;
  oldWindow: boolean;
  enableGrass: boolean;
  authCefEnable: boolean;
  weakPcLdo: boolean;
  allowHdr: boolean;
  seasons: boolean;
  modernScale: boolean;
  showDialogIds: boolean;
  cdn: string;
}

export interface AppearanceConfig {
  wallpaperId: string;
  customWallpaperPath: string | null;
  winterMode: boolean;
  winterWallpaperMode: "winter-highway" | "winter-city" | "keep-current" | string;
  snowEffect: boolean;
}

export interface BehaviorConfig {
  minimizeToTrayOnLaunch: boolean;
  closeToTray: boolean;
}

export interface LauncherConfig {
  gamePath: string;
  nickname: string;
  selectedServer: number;
  favoriteServers: number[];
  profiles: PlayerProfile[];
  activeProfileId: string;
  launchParams: LaunchParams;
  appearance: AppearanceConfig;
  behavior: BehaviorConfig;
}

export interface ServerInfo {
  number: number;
  name: string;
  ip: string;
  port: number;
  online: number;
  maxPlayers: number;
  password: boolean;
  iconUrl: string;
  isViceCity: boolean;
}

export interface GameCheckStatus {
  valid: boolean;
  gameDir: string;
  hasGtaExe: boolean;
  hasArizonaAsi: boolean;
  hasMoonloader: boolean;
  missingCritical: string[];
  activeScriptsCount: number;
  totalScriptsCount: number;
}

export interface MoonScript {
  fileName: string;
  displayName: string;
  enabled: boolean;
  compiled: boolean;
  sizeBytes: number;
}

export interface MoonScriptsOverview {
  moonloaderFound: boolean;
  moonloaderPath: string;
  scripts: MoonScript[];
}

export interface LaunchResult {
  success: boolean;
  message: string;
  pid: number | null;
}

export interface OfficialImportResult {
  found: boolean;
  gamePath: string | null;
  nickname: string | null;
  selectedServer: number | null;
  memoryMb: number | null;
  widescreen: boolean | null;
  autologin: boolean | null;
  windowMode: boolean | null;
  enableGrass: boolean | null;
  authCefEnable: boolean | null;
  weakPcLdo: boolean | null;
  allowHdr: boolean | null;
}

export interface WallpaperPreset {
  id: string;
  label: string;
  url: string;
  winterRecommended?: boolean;
}
