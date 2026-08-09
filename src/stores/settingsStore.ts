import { create } from 'zustand';
import {
  AppSettings,
  DEFAULT_SETTINGS,
  ThemeMode,
  CloudAIConfig,
  VerseRotationMode,
} from '../types/settings';
import type { TranslationId } from '../types/bible';
import { storageUtils } from '../services/storage';

const SETTINGS_KEY = 'app-settings';

interface SettingsActions {
  setTheme: (theme: ThemeMode) => void;
  setTranslation: (translation: TranslationId) => void;
  setFontSize: (fontSize: number) => void;
  setLineHeight: (lineHeight: number) => void;
  setAIEnabled: (enabled: boolean) => void;
  setAIModelDownloaded: (downloaded: boolean) => void;
  setAIMode: (mode: 'on-device' | 'cloud') => void;
  setPreferredOnDeviceBackend: (backend: 'auto' | 'apple-fm' | 'llama-rn') => void;
  setCloudAIConfig: (config: CloudAIConfig) => void;
  setActiveModelId: (modelId: string) => void;
  setOnboardingCompleted: (completed: boolean) => void;
  setDailyQuoteEnabled: (enabled: boolean) => void;
  setVerseTagFilter: (tag: string) => void;
  setVerseRotationMode: (mode: VerseRotationMode) => void;
  clearAllData: () => void;
  loadSettings: () => void;
}

type SettingsState = AppSettings & SettingsActions;

function toAppSettings(state: SettingsState): AppSettings {
  return {
    theme: state.theme,
    translation: state.translation,
    reader: state.reader,
    ai: state.ai,
    notificationsEnabled: state.notificationsEnabled,
    notificationTime: state.notificationTime,
    dailyQuoteEnabled: state.dailyQuoteEnabled,
    verseTagFilter: state.verseTagFilter,
    verseRotationMode: state.verseRotationMode,
    onboardingCompleted: state.onboardingCompleted,
  };
}

function persistSettings(state: SettingsState) {
  storageUtils.set(SETTINGS_KEY, toAppSettings(state));
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,

  setTheme: (theme: ThemeMode) => {
    set({ theme });
    persistSettings(get());
  },

  setTranslation: (translation: TranslationId) => {
    set({ translation });
    persistSettings(get());
  },

  setFontSize: (fontSize: number) => {
    set((state) => ({ reader: { ...state.reader, fontSize } }));
    persistSettings(get());
  },

  setLineHeight: (lineHeight: number) => {
    set((state) => ({ reader: { ...state.reader, lineHeight } }));
    persistSettings(get());
  },

  setAIEnabled: (enabled: boolean) => {
    set((state) => ({ ai: { ...state.ai, enabled } }));
    persistSettings(get());
  },

  setAIModelDownloaded: (downloaded: boolean) => {
    set((state) => ({ ai: { ...state.ai, modelDownloaded: downloaded } }));
    persistSettings(get());
  },

  setAIMode: (mode: 'on-device' | 'cloud') => {
    set((state) => ({ ai: { ...state.ai, mode } }));
    persistSettings(get());
  },

  setPreferredOnDeviceBackend: (backend: 'auto' | 'apple-fm' | 'llama-rn') => {
    set((state) => ({ ai: { ...state.ai, preferredOnDeviceBackend: backend } }));
    persistSettings(get());
  },

  setCloudAIConfig: (config: CloudAIConfig) => {
    set((state) => ({ ai: { ...state.ai, cloudAI: config } }));
    persistSettings(get());
  },

  setActiveModelId: (modelId: string) => {
    set((state) => ({ ai: { ...state.ai, activeModelId: modelId } }));
    persistSettings(get());
  },

  setOnboardingCompleted: (completed: boolean) => {
    set({ onboardingCompleted: completed });
    persistSettings(get());
  },

  setDailyQuoteEnabled: (enabled: boolean) => {
    set({ dailyQuoteEnabled: enabled });
    persistSettings(get());
  },

  setVerseTagFilter: (tag: string) => {
    set({ verseTagFilter: tag });
    persistSettings(get());
  },

  setVerseRotationMode: (mode: VerseRotationMode) => {
    set({ verseRotationMode: mode });
    persistSettings(get());
  },

  clearAllData: () => {
    set(DEFAULT_SETTINGS);
    storageUtils.set(SETTINGS_KEY, DEFAULT_SETTINGS);
  },

  loadSettings: () => {
    const stored = storageUtils.get<AppSettings>(SETTINGS_KEY);
    if (stored) {
      set(stored);
      // Migrate deprecated 'claude' provider to 'openai'
      const state = get();
      if ((state.ai.cloudAI as unknown as { provider: string } | undefined)?.provider === 'claude') {
        set({
          ai: {
            ...state.ai,
            cloudAI: {
              provider: 'openai',
              baseUrl: 'https://api.openai.com/v1',
              model: 'gpt-4o-mini',
              apiKey: (state.ai.cloudAI as unknown as { apiKey: string }).apiKey,
            },
          },
        });
        persistSettings(get());
      }
      // Migrate legacy model IDs to expo-ai-kit ID
      const legacyModelIds = ['gemma-2b-it', 'gemma-4-e2b-it'];
      if (legacyModelIds.includes(state.ai.activeModelId)) {
        set({ ai: { ...state.ai, activeModelId: 'gemma-e2b' } });
        persistSettings(get());
      }
      // Migrate: add preferredOnDeviceBackend if missing (upgrade from older version)
      const state2 = get();
      if (!state2.ai.preferredOnDeviceBackend) {
        set({ ai: { ...state2.ai, preferredOnDeviceBackend: 'auto' } });
        persistSettings(get());
      }
    }
  },
}));