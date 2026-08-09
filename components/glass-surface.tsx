import { Platform, View, ViewProps } from "react-native";

import { useColorScheme } from "@/hooks/use-color-scheme";

export type GlassSurfaceProps = ViewProps & {
  variant?: "chrome" | "panel" | "darkPanel";
  intensity?: "light" | "standard" | "heavy";
};

/**
 * Card-style surface with solid background and subtle elevation.
 * Used to visually group content with clear separation from the page.
 */
export function GlassSurface({
  children,
  className,
  variant = "chrome",
  intensity,
  style,
  ...rest
}: GlassSurfaceProps) {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";

  // Choose a background tint that slightly differs from page bg
  // so edges are visible without relying on translucency
  const getBg = () => {
    if (variant === "darkPanel") return isDark ? "#12120E" : "#F5F5F0";
    if (variant === "panel") return isDark ? "#171714" : "#FFFFFF";
    return isDark ? "#1A1A14" : "#FFFFFF";
  };

  const bg = getBg();

  const borderColor = isDark
    ? "rgba(255,255,255,0.08)"
    : "rgba(0,0,0,0.06)";

  const shadowStyle = Platform.select({
    ios: {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0.25 : 0.08,
      shadowRadius: 14,
    },
    android: {
      elevation: isDark ? 4 : 2,
    },
    default: {},
  });

  return (
    <View
      className={["rounded-2xl overflow-hidden", className]
        .filter(Boolean)
        .join(" ")}
      style={[
        {
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: borderColor,
        },
        shadowStyle,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}
