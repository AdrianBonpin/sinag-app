import { Pressable, Text, View } from "react-native";

export type TestamentFilter = "all" | "OT" | "NT";

interface TestamentTabsProps {
  activeFilter: TestamentFilter;
  onFilterChange: (filter: TestamentFilter) => void;
}

const TABS: { key: TestamentFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "OT", label: "Old Testament" },
  { key: "NT", label: "New Testament" },
];

export default function TestamentTabs({
  activeFilter,
  onFilterChange,
}: TestamentTabsProps) {
  return (
    <View className="flex-row justify-center gap-2 px-6">
      {TABS.map((tab) => {
        const isActive = activeFilter === tab.key;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onFilterChange(tab.key)}
            className={[
              "px-4 py-2 rounded-full active:opacity-80",
              isActive
                ? "bg-text-primary"
                : "bg-transparent border border-border",
            ].join(" ")}
          >
            <Text
              className={[
                "text-sm font-sans font-semibold",
                isActive
                  ? "text-bg"
                  : "text-text-secondary",
              ].join(" ")}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
