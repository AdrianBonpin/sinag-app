import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { Pressable, Text, View } from "react-native";

import { useColorScheme } from "@/hooks/use-color-scheme";
import { getBooks } from "@/src/services/bibleDatabase";
import type { BibleBook } from "@/src/types/bible";

export interface BookPickerProps {
  currentBook: string;
  onSelect: (bookName: string) => void;
}

export interface BookPickerRef {
  open: () => void;
  close: () => void;
}

const BookPicker = forwardRef<BookPickerRef, BookPickerProps>(
  ({ currentBook, onSelect }, ref) => {
    const bottomSheetRef = useRef<BottomSheet>(null);
    const colorScheme = useColorScheme() ?? "light";
    const isDark = colorScheme === "dark";

    const books = useMemo(() => {
      try {
        return getBooks();
      } catch (error) {
        console.error("BookPicker: failed to load books", error);
        return [];
      }
    }, []);

    const otBooks = useMemo(
      () => books.filter((b) => b.testament === "OT"),
      [books]
    );
    const ntBooks = useMemo(
      () => books.filter((b) => b.testament === "NT"),
      [books]
    );

    useImperativeHandle(ref, () => ({
      open: () => bottomSheetRef.current?.snapToIndex(0),
      close: () => bottomSheetRef.current?.close(),
    }), []);

    const handleBookPress = (book: BibleBook) => {
      onSelect(book.name);
      bottomSheetRef.current?.close();
    };

    const snapPoints = useMemo(() => ["70%"], []);

    const renderBookItem = (book: BibleBook) => {
      const isActive = book.name === currentBook;
      return (
        <Pressable
          key={book.id}
          onPress={() => handleBookPress(book)}
          className="active:opacity-70 px-5 py-3 flex-row items-center justify-between"
          style={{
            backgroundColor: isActive
              ? isDark
                ? "rgba(212, 160, 23, 0.15)"
                : "rgba(255, 222, 99, 0.2)"
              : "transparent",
          }}
        >
          <Text
            className="text-base font-sans"
            style={{
              color: isActive
                ? isDark
                  ? "#d4a017"
                  : "#ffde63"
                : isDark
                  ? "#f6f4e9"
                  : "#171409",
              fontWeight: isActive ? "600" : "400",
            }}
          >
            {book.name}
          </Text>
          <View className="flex-row items-center gap-2">
            <Text
              className="text-xs font-sans"
              style={{ color: isDark ? "#a8a28e" : "#6b6548" }}
            >
              {book.chapterCount} ch
            </Text>
            <Text
              className="text-xs font-sans"
              style={{ color: isDark ? "#a8a28e" : "#6b6548" }}
            >
              ›
            </Text>
          </View>
        </Pressable>
      );
    };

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
          contentContainerStyle={{ paddingBottom: 24 }}
        >
          <Text
            className="text-xs font-sans font-bold uppercase tracking-wider px-5 pt-2 pb-2"
            style={{ color: isDark ? "#a8a28e" : "#6b6548" }}
          >
            Old Testament
          </Text>
          {otBooks.map(renderBookItem)}

          <View
            className="mx-5 my-3"
            style={{
              height: 1,
              backgroundColor: isDark ? "#2a2a22" : "#e8e6d8",
            }}
          />

          <Text
            className="text-xs font-sans font-bold uppercase tracking-wider px-5 pb-2"
            style={{ color: isDark ? "#a8a28e" : "#6b6548" }}
          >
            New Testament
          </Text>
          {ntBooks.map(renderBookItem)}
        </BottomSheetScrollView>
      </BottomSheet>
    );
  }
);

BookPicker.displayName = "BookPicker";

export default BookPicker;
