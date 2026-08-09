import { createMMKV } from 'react-native-mmkv';

export const storage = createMMKV({
  id: 'sinag-storage',
});

// Typed helpers
export const storageUtils = {
  get: <T>(key: string): T | null => {
    const raw = storage.getString(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  set: <T>(key: string, value: T): void => {
    storage.set(key, JSON.stringify(value));
  },
  delete: (key: string): void => {
    storage.remove(key);
  },
  clear: (): void => {
    storage.clearAll();
  },
};