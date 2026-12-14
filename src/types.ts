export type TabId = "launch" | "servers" | "mods" | "settings";

export interface SavedLogin {
  id: string;
  nickname: string;
  serverNumber: number;
}

export interface InstalledModRecord {
  version: string;
  title: string;
  files: string[];
  replaced: string[];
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
  winterMode: boolean;
  compactMode: boolean;
}

export interface LauncherConfig {
  gamePath: string;
  nickname: string;
  selectedServer: number;
  favoriteServers: number[];
  savedLogins: SavedLogin[];
  installedMods: Record<string, InstalledModRecord>;
  launchParams: LaunchParams;
  appearance: AppearanceConfig;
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
  missingCritical: string[];
}

export interface ArizonaModItem {
  id: number;
  title: string;
  author: string;
  version: string;
  shortDescription: string;
  description: string;
  category: string;
  imageUrl: string;
  monthDownloads: number;
  totalDownloads: number;
  dependencyModsIds: number[];
  isTopOfMonth: boolean;
  installed: boolean;
}

export interface ModInstallProgress {
  modId: number;
  stage: string;
  filesDone: number;
  filesTotal: number;
  bytesDone: number;
  bytesTotal: number;
}

export interface ModActionResult {
  success: boolean;
  message: string;
  filesCount: number;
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

export interface GameUpdateCheckResult {
  upToDate: boolean;
  totalManifestFiles: number;
  okFiles: number;
  filesToDownload: number;
  downloadBytes: number;
  filesToDelete: number;
  dateFixCount: number;
  cdnUsed: string;
  sampleFiles: string[];
}

export interface GameUpdateInstallResult {
  success: boolean;
  message: string;
  downloadedFiles: number;
  downloadedBytes: number;
  deletedFiles: number;
  fixedDates: number;
}

export interface GameUpdateProgress {
  stage: string;
  filesDone: number;
  filesTotal: number;
  bytesDone: number;
  bytesTotal: number;
  currentFile: string;
  speedBps: number;
}
