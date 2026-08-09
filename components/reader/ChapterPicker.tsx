import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { Pressable, Text, View } from "react-native";

import { useColorScheme } from "@/hooks/use-color-scheme";
import { getChapters } from "@/src/services/bibleDatabase";

export interface ChapterPickerProps {
  bookId: number;
  bookName: string;
  currentChapter: number;
  onSelect: (chapterNumber: number) => void;
}

export interface ChapterPickerRef {
  open: () => void;
  close: () => void;
}

const ChapterPicker = forwardRef<ChapterPickerRef, ChapterPickerProps>(
  ({ bookId, bookName, currentChapter, onSelect }, ref) => {
    const bottomSheetRef = useRef<BottomSheet>(null);
    const colorScheme = useColorScheme() ?? "light";
    const isDark = colorScheme === "dark";

    const chapters = useMemo(() => {
      try {
        return getChapters(bookId);
      } catch (error) {
        console.error("ChapterPicker: failed to load chapters", error);
        return [];
      }
    }, [bookId]);

    useImperativeHandle(ref, () => ({
      open: () => bottomSheetRef.current?.snapToIndex(0),
      close: () => bottomSheetRef.current?.close(),
    }), []);

    const handleChapterPress = (chapterNumber: number) => {
      onSelect(chapterNumber);
      bottomSheetRef.current?.close();
    };

    const snapPoints = useMemo(() => ["50%"], []);

    return (
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose
        backgroundStyle={{
          backgroundColor: isDark ? "#1a1a14" : "#ffffff",
        }}
        handleIndicatorStyle={{
          backgroundColor: isDark ? "#2a2a22" : "#e8e6d8",
        }}
        backdropComponent={(props) => (
          <BottomSheetBackdrop
            {...props}
            appearsOnIndex={0}
            disappearsOnIndex={-1}
            opacity={0.5}
          />
        )}
      >
        <BottomSheetScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 24, paddingTop: 16 }}
        >
          <View className="px-5 pb-4">
            <Text
              className="text-lg font-serif font-semibold mb-4"
              style={{ color: isDark ? "#f6f4e9" : "#171409" }}
            >
              {bookName}
            </Text>

            <View className="flex-row flex-wrap gap-2">
              {chapters.map((ch) => {
                const isActive = ch.chapterNumber === currentChapter;
                return (
                  <Pressable
                    key={ch.id}
                    onPress={() => handleChapterPress(ch.chapterNumber)}
                    className="active:opacity-70 items-center justify-center"
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 12,
                      backgroundColor: isActive
                        ? isDark
                          ? "#d4a017"
                          : "#ffde63"
                        : isDark
                          ? "#1a1a14"
                          : "#ffffff",
                      borderWidth: isActive ? 0 : 1,
                      borderColor: isDark ? "#2a2a22" : "#e8e6d8",
                    }}
                  >
                    <Text
                      className="text-base font-sans font-semibold"
                      style={{
                        color: isActive
                          ? isDark
                            ? "#0f0f0b"
                            : "#fbfbf6"
                          : isDark
                            ? "#f6f4e9"
                            : "#171409",
                      }}
                    >
                      {ch.chapterNumber}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </BottomSheetScrollView>
      </BottomSheet>
    );
  }
);

ChapterPicker.displayName = "ChapterPicker";

export default ChapterPicker;
