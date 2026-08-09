import { create } from 'zustand';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used in Phase 3 (CDN fetch) and Phase 4 (download)
import { Asset } from 'expo-asset';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used in Phase 4 (download/delete)
import * as FileSystem from 'expo-file-system/legacy';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used in Phase 4 (download path resolution)
import { defaultDatabaseDirectory } from 'expo-sqlite';
import type { TranslationEntry, TranslationState } from '@/src/types/bible';
import { downloadTranslationDb, deleteTranslationDb } from '@/src/services/translationDownload';
import { storageUtils } from '@/src/services/storage';
import bundledTranslations from '../../assets/translations.json';

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used in Phase 3 (CDN metadata fetch)
const METADATA_CACHE_KEY = 'translation-metadata-cache';
const TRANSLATION_STATES_KEY = 'translation-states';
const ACTIVE_TRANSLATION_KEY = 'active-translation-id';
const MIGRATION_KEY = 'translation-store-migrated';

interface TranslationStoreState {
  translations: TranslationEntry[];
  states: Record<string, TranslationState>;
  activeId: string;
  metadataLoaded: boolean;
}

interface TranslationStoreActions {
  loadMetadata: () => Promise<void>;
  setActive: (id: string) => void;
  download: (id: string) => Promise<void>;
  cancelDownload: (id: string) => void;
  deleteTranslation: (id: string) => void;
  getAvailableTranslations: () => TranslationEntry[];
  isTranslationReady: (id: string) => boolean;
  migrateFromSettingsStore: () => void;
  persistState: () => void;
}

type TranslationStore = TranslationStoreState & TranslationStoreActions;

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used in Phase 4 (download path handling)
function toFileUri(path: string): string {
  if (path.startsWith('file://')) return path;
  return `file://${path}`;
}

export const useTranslationStore = create<TranslationStore>((set, get) => ({
  translations: [],
  states: {},
  activeId: 'WEB',
  metadataLoaded: false,

  migrateFromSettingsStore: () => {
    const migrated = storageUtils.get<boolean>(MIGRATION_KEY);
    if (migrated) return;

    // Read the old settingsStore translation value
    // We import lazily to avoid circular deps at module level
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useSettingsStore } = require('./settingsStore');
    const oldTranslation = useSettingsStore.getState().translation;

    if (oldTranslation) {
      set({ activeId: oldTranslation });
      storageUtils.set(ACTIVE_TRANSLATION_KEY, oldTranslation);
    }

    storageUtils.set(MIGRATION_KEY, true);
  },

  loadMetadata: async () => {
    const state = get();
    if (state.metadataLoaded) return;

    // 1. Load bundled metadata
    const bundled: TranslationEntry[] = bundledTranslations.translations as TranslationEntry[];

    // 2. Try fetching remote metadata (CDN)
    // Merge with bundled: bundled takes precedence for conflicts (same ID)
    let merged: TranslationEntry[] = [...bundled];
    try {
      const cachedEtag = storageUtils.get<string>('translation-metadata-etag');
      const headers: Record<string, string> = {};
      if (cachedEtag) {
        headers['If-None-Match'] = cachedEtag;
      }

      const response = await fetch('https://cdn.sinag.app/translations.json', {
        headers,
      });

      if (response.status === 304) {
        // Not modified — use cached metadata
        const cached = storageUtils.get<TranslationEntry[]>('translation-metadata-cache');
        if (cached && Array.isArray(cached)) {
          // Merge: bundled wins conflicts
          const bundledIds = new Set(bundled.map((t) => t.id));
          const remoteOnly = cached.filter((t) => !bundledIds.has(t.id));
          merged = [...bundled, ...remoteOnly];
        }
      } else if (response.ok) {
        const text = await response.text();
        let remoteData: { version: number; translations: TranslationEntry[] };

        try {
          remoteData = JSON.parse(text);
        } catch {
          throw new Error('Invalid JSON from metadata endpoint');
        }

        // Basic schema validation
        if (
          !remoteData ||
          typeof remoteData.version !== 'number' ||
          !Array.isArray(remoteData.translations)
        ) {
          throw new Error('Invalid metadata schema');
        }

        const remoteEntries = remoteData.translations.filter(
          (t: TranslationEntry) =>
            typeof t.id === 'string' &&
            typeof t.name === 'string' &&
            typeof t.fullName === 'string' &&
            typeof t.source === 'string'
        );

        // Merge: bundled entries win conflicts (same ID)
        const bundledIds = new Set(bundled.map((t) => t.id));
        const remoteOnly = remoteEntries.filter((t) => !bundledIds.has(t.id));
        merged = [...bundled, ...remoteOnly];

        // Cache the merged result
        storageUtils.set('translation-metadata-cache', merged);

        // Store ETag for conditional requests
        const etag = response.headers.get('ETag');
        if (etag) {
          storageUtils.set('translation-metadata-etag', etag);
        }
      }
    } catch (e) {
      // Network failure or invalid response — fall back to cached or bundled
      const cached = storageUtils.get<TranslationEntry[]>('translation-metadata-cache');
      if (cached && Array.isArray(cached)) {
        const bundledIds = new Set(bundled.map((t) => t.id));
        const remoteOnly = cached.filter((t) => !bundledIds.has(t.id));
        merged = [...bundled, ...remoteOnly];
      }
      // If no cache either, just use bundled (already set in `merged`)
      console.warn('Failed to fetch remote translation metadata:', e instanceof Error ? e.message : String(e));
    }

    // 3. Load persisted states
    const persistedStates = storageUtils.get<Record<string, TranslationState>>(
      TRANSLATION_STATES_KEY
    );

    // 4. Validate persisted states against metadata
    const validStates: Record<string, TranslationState> = {};
    if (persistedStates) {
      for (const [id, ts] of Object.entries(persistedStates)) {
        if (merged.some((t) => t.id === id)) {
          validStates[id] = ts;
        }
      }
    }

    // 5. Ensure bundled translations are always marked as downloaded
    for (const t of merged) {
      if (t.source === 'bundled') {
        validStates[t.id] = {
          id: t.id,
          downloaded: true,
        };
      }
    }

    // 6. Load persisted active ID
    const persistedActiveId = storageUtils.get<string>(ACTIVE_TRANSLATION_KEY);
    const activeId = persistedActiveId && merged.some((t) => t.id === persistedActiveId)
      ? persistedActiveId
      : 'WEB';

    set({
      translations: merged,
      states: validStates,
      activeId,
      metadataLoaded: true,
    });

    get().persistState();
  },

  setActive: (id: string) => {
    const state = get();
    const entry = state.translations.find((t) => t.id === id);
    if (!entry) return;

    // For remote translations, verify it's downloaded
    if (entry.source === 'remote' && !state.states[id]?.downloaded) {
      return;
    }

    set({ activeId: id });
    storageUtils.set(ACTIVE_TRANSLATION_KEY, id);

    // Also persist to settingsStore for backward compat during migration
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { useSettingsStore } = require('./settingsStore');
      useSettingsStore.getState().setTranslation(id);
    } catch {
      // ignore
    }
  },

  download: async (id: string) => {
    const state = get();
    const entry = state.translations.find((t) => t.id === id);
    if (!entry || entry.source !== 'remote') return;

    // Don't re-download if already downloaded
    if (state.states[id]?.downloaded) return;

    // Set initial downloading state
    set((s) => ({
      states: {
        ...s.states,
        [id]: {
          id,
          downloaded: false,
          downloadProgress: 0,
          downloadError: undefined,
        },
      },
    }));

    try {
      const result = await downloadTranslationDb(entry, (progress: number) => {
        set((s) => ({
          states: {
            ...s.states,
            [id]: {
              ...s.states[id],
              downloadProgress: progress,
            },
          },
        }));
      });

      set((s) => ({
        states: {
          ...s.states,
          [id]: {
            id,
            downloaded: true,
            downloadPath: result.path,
            downloadProgress: undefined,
            downloadError: undefined,
          },
        },
      }));

      get().persistState();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Download failed';
      set((s) => ({
        states: {
          ...s.states,
          [id]: {
            id,
            downloaded: false,
            downloadProgress: undefined,
            downloadError: message,
          },
        },
      }));
      get().persistState();
    }
  },

  cancelDownload: (id: string) => {
    // For v1, there is no cancellable download API in expo-file-system
    // The user can retry or the download will fail on its own.
    // Reset the download progress state
    set((s) => ({
      states: {
        ...s.states,
        [id]: {
          ...s.states[id],
          downloadProgress: undefined,
          downloadError: 'Download cancelled',
        },
      },
    }));
    get().persistState();
  },

  deleteTranslation: (id: string) => {
    const state = get();
    const entry = state.translations.find((t) => t.id === id);
    if (!entry) return;
    if (entry.source === 'bundled') return; // Cannot delete bundled translations
    if (state.activeId === id) return; // Cannot delete active translation

    // Delete the file asynchronously but update state synchronously
    deleteTranslationDb(id).catch((e) => {
      console.error(`Failed to delete translation DB for ${id}:`, e);
    });

    set((s) => {
      const newStates = { ...s.states };
      delete newStates[id];
      return { states: newStates };
    });

    get().persistState();
  },

  getAvailableTranslations: () => {
    const state = get();
    return state.translations.filter((t) => {
      if (t.source === 'bundled') return true;
      return state.states[t.id]?.downloaded === true;
    });
  },

  isTranslationReady: (id: string) => {
    const state = get();
    const entry = state.translations.find((t) => t.id === id);
    if (!entry) return false;
    if (entry.source === 'bundled') return true;
    return state.states[id]?.downloaded === true;
  },

  persistState: () => {
    const state = get();
    storageUtils.set(TRANSLATION_STATES_KEY, state.states);
    storageUtils.set(ACTIVE_TRANSLATION_KEY, state.activeId);
  },
}));