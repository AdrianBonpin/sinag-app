import { useColorScheme as useDeviceColorScheme } from 'react-native';
import { useSettingsStore } from '@/src/stores/settingsStore';

export function useColorScheme(): 'light' | 'dark' | 'sepia' {
  const theme = useSettingsStore((state) => state.theme);
  const deviceScheme = useDeviceColorScheme();

  if (theme === 'system') {
    return deviceScheme ?? 'light';
  }

  return theme;
}
