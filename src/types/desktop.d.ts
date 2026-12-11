export type DesktopUpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up-to-date'
  | 'downloading'
  | 'downloaded'
  | 'dev-mode'
  | 'error';

export interface DesktopUpdateStatus {
  status: DesktopUpdatePhase;
  version?: string;
  currentVersion?: string;
  percent?: number;
  bytesPerSecond?: number;
  releaseNotes?: string;
  message?: string;
}

export interface DesktopRepoConfig {
  owner: string;
  repo: string;
  configured: boolean;
}

export interface DesktopUpdaterBridge {
  isDesktop: boolean;
  platform: string;
  getAppVersion: () => Promise<string>;
  getRepoConfig: () => Promise<DesktopRepoConfig>;
  checkForUpdates: () => Promise<{ started: boolean; reason?: string }>;
  downloadUpdate: () => Promise<{ started: boolean; reason?: string }>;
  installUpdate: () => Promise<void>;
  openReleasesPage: () => Promise<void>;
  onUpdateStatus: (callback: (payload: DesktopUpdateStatus) => void) => () => void;
  onOpenSettings: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    desktopUpdater?: DesktopUpdaterBridge;
  }
}
