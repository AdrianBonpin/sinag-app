import type { TranslationId } from './bible';

export type ThemeMode = 'light' | 'sepia' | 'dark' | 'system';

export type VerseRotationMode = 'hourly' | 'daily';

export type CloudAIProvider = 'openai' | 'ollama' | 'custom';

export interface CloudAIConfig {
  provider: CloudAIProvider;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

export interface AISettings {
  enabled: boolean;
  modelDownloaded: boolean;
  autoUnloadMinutes: number;
  showInContextMenu: boolean;
  mode: 'on-device' | 'cloud';
  /** Which on-device backend to prefer. 'auto' uses detection logic. */
  preferredOnDeviceBackend: 'auto' | 'apple-fm' | 'llama-rn';
  cloudAI?: CloudAIConfig;
  /** No longer user-configurable. Kept for migration compatibility. */
  activeModelId: string;
  /** Persisted download progress for crash recovery. */
  modelDownloadProgress?: {
    fraction: number;
    lastUpdated: string;
  };
}

export interface ReaderSettings {
  fontSize: number;
  lineHeight: number;
  fontFamily: 'Ovo' | 'Cabin';
}

export interface AppSettings {
  theme: ThemeMode;
  translation: TranslationId;
  reader: ReaderSettings;
  ai: AISettings;
  notificationsEnabled: boolean;
  notificationTime: string;
  dailyQuoteEnabled: boolean;
  verseTagFilter: string;
  verseRotationMode: VerseRotationMode;
  onboardingCompleted: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  translation: 'WEB',
  reader: {
    fontSize: 18,
    lineHeight: 1.9,
    fontFamily: 'Cabin',
  },
  ai: {
    enabled: false,
    modelDownloaded: false,
    autoUnloadMinutes: 5,
    showInContextMenu: true,
    mode: 'on-device',
    preferredOnDeviceBackend: 'auto',
    activeModelId: 'gemma-e2b', // locked — not user-changeable
  },
  notificationsEnabled: false,
  notificationTime: '08:00',
  dailyQuoteEnabled: true,
  verseTagFilter: 'all',
  verseRotationMode: 'hourly',
  onboardingCompleted: false,
};