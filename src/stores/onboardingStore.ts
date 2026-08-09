import { create } from 'zustand';
import { storageUtils } from '../services/storage';
import type { TranslationId } from '../types/bible';

const ONBOARDING_KEY = 'onboarding-state';

interface OnboardingState {
  completed: boolean;
  selectedTranslation: TranslationId;
  aiEnabled: boolean;
}

interface OnboardingActions {
  setCompleted: (completed: boolean) => void;
  setSelectedTranslation: (translation: TranslationId) => void;
  setAiEnabled: (enabled: boolean) => void;
  loadState: () => void;
}

type OnboardingStore = OnboardingState & OnboardingActions;

function persistState(state: OnboardingStore) {
  storageUtils.set(ONBOARDING_KEY, {
    completed: state.completed,
    selectedTranslation: state.selectedTranslation,
    aiEnabled: state.aiEnabled,
  });
}

export const useOnboardingStore = create<OnboardingStore>((set, get) => ({
  completed: false,
  selectedTranslation: 'WEB',
  aiEnabled: false,

  setCompleted: (completed: boolean) => {
    set({ completed });
    persistState(get());
  },

  setSelectedTranslation: (translation: TranslationId) => {
    set({ selectedTranslation: translation });
    persistState(get());
  },

  setAiEnabled: (enabled: boolean) => {
    set({ aiEnabled: enabled });
    persistState(get());
  },

  loadState: () => {
    const stored = storageUtils.get<OnboardingState>(ONBOARDING_KEY);
    if (stored) {
      set(stored);
    }
  },
}));