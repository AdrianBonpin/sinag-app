import { Text, type TextProps } from 'react-native';

import { useThemeColor } from '@/hooks/use-theme-color';
import { FontFamily } from '@/constants/theme';

export type ThemedTextProps = TextProps & {
  lightColor?: string;
  darkColor?: string;
  type?: 'default' | 'title' | 'defaultSemiBold' | 'subtitle' | 'link' | 'serif';
};

export function ThemedText({
  style,
  lightColor,
  darkColor,
  type = 'default',
  ...rest
}: ThemedTextProps) {
  const color = useThemeColor({ light: lightColor, dark: darkColor }, 'text');

  const typeClasses =
    type === 'default'
      ? 'text-base leading-6'
      : type === 'title'
        ? 'text-2xl font-bold leading-8'
        : type === 'defaultSemiBold'
          ? 'text-base leading-6 font-semibold'
          : type === 'subtitle'
            ? 'text-xl font-bold'
            : type === 'link'
              ? 'text-base leading-[30px] text-accent'
              : 'text-base leading-6';

  return (
    <Text
      style={[{ color, fontFamily: type === 'serif' ? FontFamily.serif : FontFamily.sans }, style]}
      className={typeClasses}
      {...rest}
    />
  );
}
