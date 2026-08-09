import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, Share, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useBookmarksStore } from '@/src/stores/bookmarksStore';
import { generateId } from '@/src/utils/uuid';
import { buildVerseShareText, getCurrentTranslationLabel } from '@/src/utils/verseShareText';
import type { BibleVerse } from '@/src/types/bible';
import type { Collection } from '@/src/types/bookmark';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useToast } from '@/components/ui/Toast';

export interface VerseContextMenuData {
  verse: BibleVerse;
  bookName: string;
  chapterNumber: number;
}

interface VerseContextMenuProps {
  onOpenChat?: (data: VerseContextMenuData) => void;
  onExplain?: (data: VerseContextMenuData) => void;
}

export interface VerseContextMenuRef {
  present: (data: VerseContextMenuData) => void;
  close: () => void;
}

const VerseContextMenu = forwardRef<VerseContextMenuRef, VerseContextMenuProps>(
  ({ onOpenChat, onExplain }, ref) => {
    const bottomSheetRef = useRef<BottomSheet>(null);
    const colorScheme = useColorScheme() ?? 'light';
    const isDark = colorScheme === 'dark';

    const [verseData, setVerseData] = useState<VerseContextMenuData | null>(null);
    const [showFolderPicker, setShowFolderPicker] = useState(false);

    const toast = useToast();

    const bookmarks = useBookmarksStore((s) => s.bookmarks);
    const collections = useBookmarksStore((s) => s.collections);
    const addBookmark = useBookmarksStore((s) => s.addBookmark);
    const addCollection = useBookmarksStore((s) => s.addCollection);

    const snapPoints = useMemo(() => showFolderPicker ? ['60%'] : ['40%'], [showFolderPicker]);

    useImperativeHandle(ref, () => ({
      present: (data: VerseContextMenuData) => {
        setVerseData(data);
        setShowFolderPicker(false);
        bottomSheetRef.current?.snapToIndex(0);
      },
      close: () => bottomSheetRef.current?.close(),
    }), []);

    const handleShare = useCallback(async () => {
      if (!verseData) return;
      const translation = getCurrentTranslationLabel();
      const message = buildVerseShareText(
        verseData.verse,
        verseData.bookName,
        verseData.chapterNumber,
        translation
      );
      await Share.share({ message });
    }, [verseData]);

    const handleSaveToFolder = useCallback(() => {
      setShowFolderPicker(true);
    }, []);

    const handleSaveToCollection = useCallback((collectionId: string | undefined) => {
      if (!verseData) return;

      const isDupe = bookmarks.some(
        (b) => b.verseId === verseData.verse.id && b.collectionId === collectionId
      );

      if (isDupe) {
        toast.show('Already bookmarked', { type: 'info' });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        bottomSheetRef.current?.close();
        return;
      }

      const bookmark = {
        id: generateId(),
        verseId: verseData.verse.id,
        bookId: verseData.verse.bookId,
        bookName: verseData.bookName,
        chapterNumber: verseData.chapterNumber,
        verseNumber: verseData.verse.verseNumber,
        text: verseData.verse.text,
        reference: `${verseData.bookName} ${verseData.chapterNumber}:${verseData.verse.verseNumber}`,
        createdAt: new Date().toISOString(),
        collectionId,
      };

      addBookmark(bookmark);
      toast.show('Bookmark saved', { type: 'success' });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      bottomSheetRef.current?.close();
    }, [verseData, bookmarks, addBookmark, toast]);

    const handleCreateCollection = useCallback((name: string) => {
      const colors = ['#D4A017', '#6A9E2E', '#5B8DEF', '#E53E3E', '#9F7AEA', '#ED8936'];
      const color = colors[collections.length % colors.length];
      const newCollection: Collection = {
        id: generateId(),
        name: name.trim(),
        color,
        createdAt: new Date().toISOString(),
      };
      addCollection(newCollection);
      handleSaveToCollection(newCollection.id);
    }, [collections.length, addCollection, handleSaveToCollection]);

    const renderBackdrop = useCallback(
      (props: any) => (
        <BottomSheetBackdrop
          {...props}
          appearsOnIndex={0}
          disappearsOnIndex={-1}
          opacity={0.5}
        />
      ),
      []
    );

    const iconColor = isDark ? '#A8A28E' : '#6B6548';

    if (!verseData) return null;

    return (
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose
        backgroundStyle={{ backgroundColor: isDark ? '#1A1A14' : '#FFFFFF' }}
        handleIndicatorStyle={{ backgroundColor: isDark ? '#2A2A22' : '#E8E6D8' }}
        backdropComponent={renderBackdrop}
        onChange={(index) => {
          if (index === -1) {
            setVerseData(null);
            setShowFolderPicker(false);
          }
        }}
      >
        <BottomSheetView style={{ paddingHorizontal: 24, paddingBottom: 24 }}>
          {!showFolderPicker ? (
            <>
              {/* Verse preview */}
              <Text
                className="font-serif text-text-primary leading-[1.6] mb-4"
                style={{ fontSize: 15 }}
                numberOfLines={3}
              >
                {verseData.verse.text}
              </Text>
              <Text className="text-sm text-text-secondary font-sans mb-4">
                {verseData.bookName} {verseData.chapterNumber}:{verseData.verse.verseNumber}
              </Text>

              {/* Action buttons */}
              <View style={{ gap: 2 }}>
                <Pressable
                  onPress={handleShare}
                  className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
                >
                  <Ionicons name="share-outline" size={22} color={iconColor} />
                  <Text className="text-base text-text-primary font-sans">Share Verse</Text>
                </Pressable>

                <Pressable
                  onPress={async () => {
                    if (!verseData) return;
                    const text = `${verseData.bookName} ${verseData.chapterNumber}:${verseData.verse.verseNumber} - ${verseData.verse.text}`;
                    await Clipboard.setStringAsync(text);
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    bottomSheetRef.current?.close();
                  }}
                  className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
                >
                  <Ionicons name="copy-outline" size={22} color={iconColor} />
                  <Text className="text-base text-text-primary font-sans">Copy Verse</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    if (!verseData) return;
                    const alreadyBookmarked = bookmarks.some(
                      (b) => b.verseId === verseData.verse.id
                    );
                    if (alreadyBookmarked) {
                      toast.show('Already bookmarked', { type: 'info' });
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                      return;
                    }
                    handleSaveToFolder();
                  }}
                  className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
                >
                  <Ionicons
                    name={verseData && bookmarks.some((b) => b.verseId === verseData.verse.id) ? 'bookmark' : 'bookmark-outline'}
                    size={22}
                    color={iconColor}
                  />
                  <Text className="text-base text-text-primary font-sans">
                    {verseData && bookmarks.some((b) => b.verseId === verseData.verse.id) ? 'Bookmarked' : 'Save to Folder'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => onOpenChat?.(verseData)}
                  className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
                >
                  <Ionicons name="chatbubble-outline" size={22} color={iconColor} />
                  <Text className="text-base text-text-primary font-sans">Open in Chat</Text>
                </Pressable>

                <Pressable
                  onPress={() => onExplain?.(verseData)}
                  className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
                >
                  <Ionicons name="bulb-outline" size={22} color={iconColor} />
                  <Text className="text-base text-text-primary font-sans">Explain</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text className="text-lg text-text-primary font-sans font-semibold mb-3">
                Save to Folder
              </Text>

              {/* Save without collection */}
              <Pressable
                onPress={() => handleSaveToCollection(undefined)}
                className="flex-row items-center gap-3 py-3 px-2 active:opacity-70"
              >
                <Ionicons name="bookmark-outline" size={20} color={iconColor} />
                <Text className="text-base text-text-primary font-sans">Uncategorized</Text>
              </Pressable>

              {/* Existing collections */}
              {collections.map((collection) => {
                const count = bookmarks.filter((b) => b.collectionId === collection.id).length;
                return (
                  <Pressable
                    key={collection.id}
                    onPress={() => handleSaveToCollection(collection.id)}
                    className="flex-row items-center justify-between py-3 px-2 active:opacity-70"
                  >
                    <View className="flex-row items-center gap-3">
                      <View
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: collection.color }}
                      />
                      <Text className="text-base text-text-primary font-sans">{collection.name}</Text>
                    </View>
                    <Text className="text-sm text-text-secondary font-sans">{count}</Text>
                  </Pressable>
                );
              })}

              <View style={{ borderTopWidth: 1, borderTopColor: isDark ? '#2A2A22' : '#E8E6D8', marginTop: 8, paddingTop: 8 }}>
                <CreateCollectionInline onCreate={handleCreateCollection} isDark={isDark} />
              </View>
            </>
          )}
        </BottomSheetView>
      </BottomSheet>
    );
  }
);

VerseContextMenu.displayName = 'VerseContextMenu';

/* Inline text input for creating a new collection */
function CreateCollectionInline({
  onCreate,
  isDark,
}: {
  onCreate: (name: string) => void;
  isDark: boolean;
}) {
  const [name, setName] = useState('');

  return (
    <View className="flex-row items-center gap-2">
      <TextInput
        className="flex-1 text-base text-text-primary font-sans px-3 py-2 rounded-lg"
        style={{
          backgroundColor: isDark ? '#2A2A22' : '#F5F5F0',
          borderWidth: 1,
          borderColor: isDark ? '#3A3A32' : '#E8E6D8',
        }}
        placeholder="New folder name"
        placeholderTextColor={isDark ? '#A8A28E' : '#6B6548'}
        value={name}
        onChangeText={setName}
        returnKeyType="done"
        onSubmitEditing={() => {
          if (name.trim()) {
            onCreate(name.trim());
            setName('');
          }
        }}
      />
      <Pressable
        onPress={() => {
          if (name.trim()) {
            onCreate(name.trim());
            setName('');
          }
        }}
        className="px-4 py-2 rounded-lg active:opacity-80"
        style={{ backgroundColor: isDark ? '#D4A017' : '#FFDE63' }}
      >
        <Text className="text-sm font-sans font-semibold" style={{ color: isDark ? '#0F0F0B' : '#171409' }}>
          Add
        </Text>
      </Pressable>
    </View>
  );
}

export default VerseContextMenu;
