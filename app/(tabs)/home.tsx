import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Href, router } from "expo-router";
import { useRef } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/glass-surface";
import DailyVerseCard from "@/components/daily-verse/VerseCard";
import { DownloadBanner } from "@/components/home/DownloadBanner";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useSettingsStore } from "@/src/stores/settingsStore";
import { useStreakStore } from "@/src/stores/streakStore";

export default function HomeScreen() {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const insets = useSafeAreaInsets();
  const searchInputRef = useRef<TextInput>(null);

  const aiEnabled = useSettingsStore((s) => s.ai.enabled);
  const iconColor = isDark ? "#F6F4E9" : "#171409";

  const currentStreak = useStreakStore((s) => s.currentStreak);
  const longestStreak = useStreakStore((s) => s.longestStreak);
  const history = useStreakStore((s) => s.history);
  const lastReadPosition = useStreakStore((s) => s.lastReadPosition);

  // Build 4-week streak grid (4 rows x 7 days)
  const today = new Date();
  const streakWeeks: boolean[][] = [];
  for (let week = 0; week < 4; week++) {
    const days: boolean[] = [];
    for (let day = 0; day < 7; day++) {
      const d = new Date(today);
      d.setDate(d.getDate() - (27 - (week * 7 + day)));
      const dateStr = d.toISOString().split("T")[0];
      days.push(!!history[dateStr]);
    }
    streakWeeks.push(days);
  }

  const dateString = today.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  const getGreeting = () => {
    const hour = today.getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 17) return "Good Afternoon";
    if (hour < 21) return "Good Evening";
    return "Good Night";
  };

  const isMilestone =
    currentStreak > 0 &&
    (currentStreak % 7 === 0 || (currentStreak >= 100 && currentStreak % 100 === 0) || currentStreak % 365 === 0);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    if (offsetY < -40) {
      searchInputRef.current?.focus();
    }
  };

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      {/* ── Simple top-to-bottom background gradient ───────── */}
      <LinearGradient
        colors={isDark ? ["#1A1F2E", "#0F0F0B"] : ["#E0E6F0", "#FBFBF6"]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 0,
        }}
      />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={100}
        style={{ zIndex: 1 }}
      >
        {/* ── Top Bar: Settings | Search | [Chat] ─────────────── */}
        <View className="px-6 pt-4 pb-2 flex-row items-center gap-3">
          <Pressable onPress={() => router.push("/settings" as Href)} className="active:opacity-80">
            <GlassSurface variant="chrome" intensity="heavy" className="p-3">
              <Ionicons name="settings-outline" size={20} color={iconColor} />
            </GlassSurface>
          </Pressable>

          <View className="flex-1">
            <GlassSurface variant="chrome" className="flex-row items-center px-4 py-3 gap-2">
              <Ionicons name="search" size={18} color={isDark ? "#A8A28E" : "#6B6548"} />
              <TextInput
                ref={searchInputRef}
                className="flex-1 text-base text-text-primary font-sans"
                style={{
                  paddingTop: 0,
                  paddingBottom: 0,
                  paddingLeft: 0,
                  paddingRight: 0,
                  marginTop: 0,
                  marginBottom: 0,
                  lineHeight: 20,
                }}
                placeholder="Search..."
                placeholderTextColor={isDark ? "#A8A28E" : "#6B6548"}
                returnKeyType="search"
                onSubmitEditing={(e) => {
                  const text = e.nativeEvent.text.trim();
                  router.push({ pathname: "/search", params: { q: text } });
                }}
              />
            </GlassSurface>
          </View>

          {aiEnabled && (
            <Pressable onPress={() => router.push("/chat" as Href)} className="active:opacity-80">
              <GlassSurface variant="chrome" intensity="heavy" className="p-3">
                <Ionicons name="chatbubble-outline" size={20} color={iconColor} />
              </GlassSurface>
            </Pressable>
          )}
        </View>

        {/* ── Greeting Header ────────────────────────────────── */}
        <View className="px-6 mt-8">
          <Text className="text-3xl text-text-primary font-serif">{getGreeting()}</Text>
          <Text className="text-lg text-text-secondary font-sans mt-0.5">{dateString}</Text>
        </View>

        {/* ── Download Banner (only visible during download) ── */}
        <DownloadBanner />

        {/* ── Daily Verse Card ───────────────────────────────── */}
        <View className="px-6 mt-6">
          <DailyVerseCard />
        </View>

        {/* ── Reading Streak ──────────────────────────────────── */}
        <View className="px-6 mt-6">
          <GlassSurface variant="panel" className="p-6">
            <View className="flex-row justify-between items-baseline mb-3">
              <Text className="text-lg text-text-primary font-sans font-semibold">
                Reading Streak
              </Text>
              <View className="flex-row items-baseline gap-2">
                {isMilestone && (
                  <Text className="text-xs font-sans" style={{ color: isDark ? "#BAF082" : "#6A9E2E" }}>
                    🎉
                  </Text>
                )}
                <Text
                  className="text-lg font-sans font-bold"
                  style={{ color: isDark ? "#D4A017" : "#8A7000" }}
                >
                  {currentStreak} days
                </Text>
              </View>
            </View>

            {/* Longest streak badge */}
            {longestStreak > 0 && (
              <View
                className="flex-row items-center gap-1 mb-3"
                style={{
                  backgroundColor: isDark ? "rgba(42,42,34,0.4)" : "rgba(232,230,216,0.5)",
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 999,
                  alignSelf: "flex-start",
                }}
              >
                <Ionicons
                  name="trophy-outline"
                  size={12}
                  color={isDark ? "#BAF082" : "#6A9E2E"}
                />
                <Text
                  className="text-xs font-sans font-medium"
                  style={{ color: isDark ? "#BAF082" : "#6A9E2E" }}
                >
                  Best: {longestStreak} days
                </Text>
              </View>
            )}

            {/* Rounded pill grid — 7 cols per week, 4 weeks */}
            <View style={{ gap: 2 }}>
              {streakWeeks.map((row, ri) => (
                <View key={ri} className="flex-row" style={{ gap: 2 }}>
                  {row.map((read, ci) => (
                    <View
                      key={ci}
                      style={{
                        flex: 1,
                        height: 10,
                        borderRadius: 999,
                        backgroundColor:
                          read
                            ? "#FFDE63"
                            : isDark
                              ? "rgba(42,42,34,0.5)"
                              : "rgba(232,230,216,0.6)",
                      }}
                    />
                  ))}
                </View>
              ))}
            </View>
            <View className="flex-row justify-between mt-2">
              <Text className="text-[10px] text-text-secondary font-sans">
                4 weeks ago
              </Text>
              <Text className="text-[10px] text-text-secondary font-sans">
                Today
              </Text>
            </View>

            {/* Milestone message */}
            {isMilestone && (
              <View
                className="mt-3 pt-3"
                style={{ borderTopWidth: 1, borderTopColor: isDark ? "#2A2A22" : "#E8E6D8" }}
              >
                <Text
                  className="text-sm font-sans text-center"
                  style={{ color: isDark ? "#BAF082" : "#6A9E2E" }}
                >
                  {currentStreak === 365
                    ? "🔥 A full year of daily reading! Amazing!"
                    : currentStreak === 100
                      ? "💯 100 days! You're building a powerful habit."
                      : `🌟 ${currentStreak} days strong — keep going!`}
                </Text>
              </View>
            )}
          </GlassSurface>
        </View>

        {/* ── Start / Continue Reading ───────────────────────────────── */}
        <View className="px-6 mt-6">
          <Pressable
            onPress={() => {
              if (lastReadPosition) {
                router.push(`/reader/${encodeURIComponent(lastReadPosition.bookName)}/${lastReadPosition.chapterNumber}` as Href);
              } else {
                router.push(`/reader/Genesis/1` as Href);
              }
            }}
            className="active:opacity-90"
          >
            <View
              style={{
                backgroundColor: isDark ? "#1A1A14" : "#171409",
                borderRadius: 999,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingVertical: 18,
                paddingHorizontal: 24,
              }}
            >
              <View style={{ gap: 2 }}>
                <Text className="text-lg font-sans font-semibold" style={{ color: '#F6F4E9' }}>
                  {lastReadPosition ? "Continue Reading" : "Start Reading"}
                </Text>
                <Text className="text-sm opacity-70 font-sans" style={{ color: '#F6F4E9' }}>
                  {lastReadPosition
                    ? `${lastReadPosition.bookName} ${lastReadPosition.chapterNumber}:1`
                    : "Genesis 1:1"}
                </Text>
              </View>
              <Text className="text-lg" style={{ color: '#F6F4E9' }}>→</Text>
            </View>
          </Pressable>
        </View>

        {/* ── Browse Bible ───────────────────────────────────── */}
        <View className="px-6 mt-6">
          <Pressable onPress={() => router.push("/explore" as Href)} className="active:opacity-90">
            <GlassSurface variant="panel" className="p-5">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-3">
                  <View
                    className="p-2.5 rounded-xl"
                    style={{ backgroundColor: isDark ? "#2A2A22" : "#F0EDE5" }}
                  >
                    <Ionicons name="book-outline" size={22} color={isDark ? "#A8A28E" : "#6B6548"} />
                  </View>
                  <View>
                    <Text className="text-base text-text-primary font-sans font-semibold">Browse Bible</Text>
                    <Text className="text-sm text-text-secondary font-sans">Books, chapters &amp; verses</Text>
                  </View>
                </View>
                <Text className="text-lg text-text-secondary">→</Text>
              </View>
            </GlassSurface>
          </Pressable>
        </View>

        {/* Bottom padding */}
        <View className="h-8" />
      </ScrollView>
    </View>
  );
}
