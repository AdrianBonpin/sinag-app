// @ts-nocheck
// NativeTabs is an alpha API with incomplete TypeScript definitions.

import { Platform } from 'react-native';
import { NativeTabs, Icon, Label } from 'expo-router/unstable-native-tabs';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSettingsStore } from '@/src/stores/settingsStore';

function getAndroidIcon(name: keyof typeof MaterialIcons.glyphMap) {
  if (Platform.OS !== 'android') return undefined;
  try {
    return MaterialIcons.getImageSourceSync(name, 24, 'white');
  } catch {
    return undefined;
  }
}

export default function TabLayout() {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = useSettingsStore((state) => state.theme);
  const effectiveAppearance =
    theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : colorScheme;

  const labelStyle: Record<string, string | number> = {
    fontSize: 10,
    fontFamily: 'Cabin',
  };
  if (effectiveAppearance === 'dark') {
    labelStyle.color = '#A8A28E';
  } else if (effectiveAppearance === 'light') {
    labelStyle.color = '#6B6548';
  }

  return (
    <NativeTabs
      labelStyle={labelStyle as any}
    >
      <NativeTabs.Trigger name="home">
        <Icon sf={{ default: 'house', selected: 'house.fill' }} androidSrc={getAndroidIcon('home')} />
        <Label>Home</Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="explore">
        <Icon sf={{ default: 'book', selected: 'book.fill' }} androidSrc={getAndroidIcon('menu_book')} />
        <Label>Explore</Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="bookmarks">
        <Icon sf={{ default: 'bookmark', selected: 'bookmark.fill' }} androidSrc={getAndroidIcon('bookmark')} />
        <Label>Saved</Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="meditation">
        <Icon sf={{ default: 'sparkles', selected: 'sparkles' }} androidSrc={getAndroidIcon('self_improvement')} />
        <Label>Meditate</Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
