export type TabId = "launch" | "servers" | "mods" | "monitoring" | "taxes" | "chatlog" | "settings";

export type GamePhase = "idle" | "starting" | "connecting" | "in_game";

export interface SavedLogin {
  id: string;
  nickname: string;
  serverNumber: number;
  autologinPassword?: string;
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
  autologinPassword: string;
  windowMode: boolean;
  oldWindow: boolean;
  enableGrass: boolean;
  authCefEnable: boolean;
  weakPcLdo: boolean;
  preloadLdo: boolean;
  newGraphics: boolean;
  oldResolution: boolean;
  allowHdr: boolean;
  cefDirtyRects: boolean;
  seasons: boolean;
  modernScale: boolean;
  showDialogIds: boolean;
  skipMonitorDialog: boolean;
  cdn: string;
}

export interface AppearanceConfig {
  wallpaperId: string;
  winterMode: boolean;
  compactMode: boolean;
  showSeasonOnHome: boolean;
}

export interface LauncherConfig {
  gamePath: string;
  nickname: string;
  selectedServer: number;
  favoriteServers: number[];
  savedLogins: SavedLogin[];
  installedMods: Record<string, InstalledModRecord>;
  serverPlaytimeSecs: Record<string, number>;
  autoUpdateOnLaunch: boolean;
  useOfficialSettings: boolean;
  officialOverrides: string[];
  clientUserId: string;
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
  fprint: string | null;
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
  preloadLdo: boolean | null;
  newGraphics: boolean | null;
  oldResolution: boolean | null;
  allowHdr: boolean | null;
  cefDirtyRects: boolean | null;
}

export interface OfficialSyncToggleResult {
  officialFound: boolean;
  config: LauncherConfig;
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

export interface SeasonInfo {
  serverNumber: number;
  seasonId: number | null;
  label: string;
}

export interface PlaytimeSnapshot {
  perServerSecs: Record<string, number>;
  activeServer: number | null;
  inGameActive: boolean;
}

export interface MonPropItem {
  id: number;
  apiId: number;
  name: string;
  owner: string;
  status: string;
  auStartPrice: number;
  auMinBet: number;
  auTimeEnd: number;
}

export interface MonOwnerGroup {
  owner: string;
  items: MonPropItem[];
}

export interface MonServerBlock {
  serverNumber: number;
  serverLabel: string;
  houses: MonPropItem[];
  businesses: MonPropItem[];
}

export interface MonitoringSearchRequest {
  serverNumber: number;
  propType: "all" | "house" | "business";
  criterion: "owner" | "range" | "count" | "all";
  nickname: string;
  allServers: boolean;
  rangeFrom: number;
  rangeTo: number;
  countTarget: number;
  countUseRange: boolean;
  countRangeFrom: number;
  countRangeTo: number;
  countExact: boolean;
}

export interface MonitoringSearchResult {
  criterion: string;
  allServers: boolean;
  houses: MonPropItem[];
  businesses: MonPropItem[];
  groupedHouses: MonOwnerGroup[];
  groupedBusinesses: MonOwnerGroup[];
  serverBlocks: MonServerBlock[];
}

export interface PropertyIdRequest {
  propType: "house" | "business";
  propId: number;
  serverNumber: number;
  allServers: boolean;
}

export interface PropertyIdEntry {
  serverNumber: number;
  serverLabel: string;
  propType: string;
  item: MonPropItem;
}

export interface ChatlogFileInfo {
  filename: string;
  displayDate: string;
  sizeBytes: number;
  modifiedTs: number;
}

export interface ChatlogLine {
  lineNumber: number;
  raw: string;
  clean: string;
}

export interface ChatlogContent {
  filename: string;
  totalLines: number;
  matchedLines: number;
  truncated: boolean;
  lines: ChatlogLine[];
}

export interface ChatlogSearchHit {
  filename: string;
  displayDate: string;
  lineNumber: number;
  raw: string;
  clean: string;
}
