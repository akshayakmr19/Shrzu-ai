export type VoiceState = 'standby' | 'listening' | 'thinking' | 'speaking' | 'live';

export type SmartTvType = 'samsung_tizen' | 'android_tv_adb';

export interface SmartTvState {
  name: string;
  power: boolean;
  volume: number;
  muted: boolean;
  activeApp: string;
  channel: number;
  lastCommand: string;
  ip: string;
  tvType: SmartTvType;
  port: number;
  tizenToken: string;
  connectionStatus: 'unconfigured' | 'connected' | 'unreachable';
}

export interface DeviceControlsState {
  wifi: boolean;
  bluetooth: boolean;
  screenMonitor: boolean;
  filesAccess: boolean;
  notifications: boolean;
}

export interface AppMonitorItem {
  id: string;
  name: string;
  monitored: boolean;
  lastEvent: string;
  accent: string;
  rule: string;
}

export interface SearchSource {
  url: string;
  title?: string;
}

export interface ProjectFile {
  id: string;
  filename: string;
  language: string;
  code: string;
  updatedAt: string;
}

export interface MemoryItem {
  id: string;
  fact: string;
  category: string;
  createdAt: string;
}

export interface ToolActionRecord {
  name: string;
  args: Record<string, unknown>;
  result: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  modelUsed?: string;
  sources?: SearchSource[];
  toolActions?: ToolActionRecord[];
}

export interface ActivityLogItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  kind: 'tv' | 'phone' | 'app' | 'code' | 'search' | 'memory' | 'voice';
}

export interface ShrzuSettings {
  voice: string;
  language: string;
  autoSpeak: boolean;
  liveMode: boolean;
  ownerLock: boolean;
  wakeWordEnabled: boolean;
  wallpaperActive: boolean;
  voiceprintEnrolled: boolean;
  voiceprintEnrolledAt: string | null;
  voiceprintThreshold: number;
  picovoiceAccessKey: string;
  picovoiceKeyword: string;
  extendUnlockEnabled: boolean;
  foregroundMicEnabled: boolean;
  lockScreenWakeEnabled: boolean;
}

export type ActiveModal =
  | null
  | 'remote'
  | 'code'
  | 'wallpaper'
  | 'brain'
  | 'apps'
  | 'settings'
  | 'voiceprint';
