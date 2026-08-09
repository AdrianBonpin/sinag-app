import { create } from 'zustand';
import { storageUtils } from '@/src/services/storage';
import type { VerseTagId } from '@/src/types/verseTag';

const MEDITATION_KEY = 'meditation-sessions';
const MEDITATION_SETTINGS_KEY = 'meditation-settings';

export interface MeditationSession {
  date: string;
  durationSeconds: number;
  tag: VerseTagId;
  verseRefs: string[]; // "BookName Chapter:Verse" format
}

export interface MeditationSettings {
  lastUsedTag: VerseTagId;
  breathingPattern: '4-7-8' | 'box';
}

const DEFAULT_SETTINGS: MeditationSettings = {
  lastUsedTag: 'comfort',
  breathingPattern: '4-7-8',
};

interface MeditationState {
  sessions: MeditationSession[];
  settings: MeditationSettings;
}

interface MeditationActions {
  addSession: (session: MeditationSession) => void;
  setLastUsedTag: (tag: VerseTagId) => void;
  setBreathingPattern: (pattern: '4-7-8' | 'box') => void;
  loadMeditation: () => void;
}

type MeditationStore = MeditationState & MeditationActions;

export const useMeditationStore = create<MeditationStore>((set, get) => ({
  sessions: [],
  settings: DEFAULT_SETTINGS,

  addSession: (session: MeditationSession) => {
    set((state) => ({ sessions: [...state.sessions, session] }));
    storageUtils.set(MEDITATION_KEY, get().sessions);
  },

  setLastUsedTag: (tag: VerseTagId) => {
    set((state) => ({
      settings: { ...state.settings, lastUsedTag: tag },
    }));
    storageUtils.set(MEDITATION_SETTINGS_KEY, get().settings);
  },

  setBreathingPattern: (pattern: '4-7-8' | 'box') => {
    set((state) => ({
      settings: { ...state.settings, breathingPattern: pattern },
    }));
    storageUtils.set(MEDITATION_SETTINGS_KEY, get().settings);
  },

  loadMeditation: () => {
    const sessions = storageUtils.get<MeditationSession[]>(MEDITATION_KEY);
    const settings = storageUtils.get<MeditationSettings>(MEDITATION_SETTINGS_KEY);
    set({
      sessions: sessions ?? [],
      settings: settings ?? DEFAULT_SETTINGS,
    });
  },
}));