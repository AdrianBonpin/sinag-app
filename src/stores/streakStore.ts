import { create } from 'zustand';
import { StreakState, ReadingSession, LastReadPosition } from '../types/bookmark';
import { storageUtils } from '../services/storage';

const STREAK_KEY = 'streak-state';

const DEFAULT_STREAK: StreakState = {
  currentStreak: 0,
  longestStreak: 0,
  lastReadDate: '',
  lastReadPosition: null,
  history: {},
};

interface StreakActions {
  recordSession: (session: ReadingSession) => void;
  setLastReadPosition: (position: LastReadPosition) => void;
  loadStreak: () => void;
  getActiveDays: () => string[];
  hasReadToday: () => boolean;
}

type StreakStore = StreakState & StreakActions;

function persistStreak(state: StreakStore) {
  const streakData: StreakState = {
    currentStreak: state.currentStreak,
    longestStreak: state.longestStreak,
    lastReadDate: state.lastReadDate,
    lastReadPosition: state.lastReadPosition,
    history: state.history,
  };
  storageUtils.set(STREAK_KEY, streakData);
}

function getToday(): string {
  return new Date().toISOString().split('T')[0];
}

function getYesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().split('T')[0];
}

function daysBetween(a: string, b: string): number {
  const da = new Date(a + 'T00:00:00Z');
  const db = new Date(b + 'T00:00:00Z');
  return Math.round((db.getTime() - da.getTime()) / (1000 * 60 * 60 * 24));
}

export const useStreakStore = create<StreakStore>((set, get) => ({
  ...DEFAULT_STREAK,

  recordSession: (session: ReadingSession) => {
    const today = getToday();
    const { lastReadDate, currentStreak, longestStreak, history } = get();

    // Already recorded today — skip streak update, just refresh session data
    if (lastReadDate === today) {
      const updatedHistory = { ...history, [session.date]: session };
      set({ history: updatedHistory });
      persistStreak(get());
      return;
    }

    let newStreak = currentStreak;

    // First-ever session (lastReadDate is empty) — start at 1
    if (!lastReadDate) {
      newStreak = 1;
    } else if (lastReadDate === getYesterday()) {
      // Consecutive day — increment streak
      newStreak = currentStreak + 1;
    } else if (daysBetween(lastReadDate, today) === 0) {
      // Same day (shouldn't happen due to early return, but safety net)
      newStreak = currentStreak;
    } else {
      // Streak broken — start fresh
      newStreak = 1;
    }

    const newLongestStreak = Math.max(longestStreak, newStreak);
    const updatedHistory = {
      ...history,
      [session.date]: session,
    };

    set({
      currentStreak: newStreak,
      longestStreak: newLongestStreak,
      lastReadDate: today,
      history: updatedHistory,
    });

    persistStreak(get());
  },

  setLastReadPosition: (position: LastReadPosition) => {
    set({ lastReadPosition: position });
    persistStreak(get());
  },

  loadStreak: () => {
    const stored = storageUtils.get<StreakState>(STREAK_KEY);
    if (stored) {
      set(stored);
    }
  },

  getActiveDays: () => {
    return Object.keys(get().history);
  },

  hasReadToday: () => {
    return get().lastReadDate === getToday();
  },
}));
