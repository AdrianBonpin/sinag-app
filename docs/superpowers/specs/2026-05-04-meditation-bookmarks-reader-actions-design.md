# Architectural Spec: Meditation, Bookmarks, and Reader Context Actions

**Date:** 2026-05-04
**Status:** Draft — Awaiting User Review
**Scope:** Three independent feature subsystems within Sinag Bible App

---

## 1. Existing System Context

### 1.1 Technology Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Expo SDK 54, React Native 0.81 |
| Navigation | Expo Router (file-based) |
| State | Zustand (5.x) |
| Persistence | MMKV (key-value), SQLite (expo-sqlite for Bible text) |
| Styling | NativeWind (Tailwind v4), custom GlassSurface component |
| Animation | react-native-reanimated 4.x |
| Haptics | expo-haptics |
| Gestures | react-native-gesture-handler |
| AI | On-device (model download) + cloud providers (OpenAI, Claude, Ollama) |

### 1.2 Current Navigation Tree

```
/
├── (tabs)/
│   ├── home       — Daily verse, streak, quick search, continue reading
│   ├── explore    — Book list (OT/NT) → navigates to reader
│   ├── search     — Bible text search with FTS5
│   └── settings   — Theme, Bible, Verse, AI, Data sections
├── reader/[book]/[chapter] — Continuous scrolling verse reader
├── onboarding     — First-launch flow
└── modal          — Generic modal route
```

### 1.3 Relevant Existing Stores & Types

- **`Bookmark`** type: Already defined with `id`, `verseId`, `bookId`, `bookName`, `chapterNumber`, `verseNumber`, `text`, `reference`, `createdAt`, `note?`, `colorTag?`, `collectionId?`
- **`Collection`** type: Already defined with `id`, `name`, `color`, `createdAt`
- **`bookmarksStore`**: Zustand store with `addBookmark`, `removeBookmark`, `addCollection`, `removeCollection`, `loadBookmarks` — no UI surfaces exist yet
- **`settingsStore`**: Persisted in MMKV, drives theme, translation, reader font/size, AI config
- **`bibleStore`**: In-memory state for current book/chapter/verses
- **`streakStore`**: Reading streak tracking per MMKV
- **`verseTagService`**: Loads `verse-tags.json` at startup, provides deterministic random verse selection by emotional category

### 1.4 Existing UI Patterns

- **GlassSurface** — frosted-glass card component (variants: `chrome`, `panel`; intensities: `light`, `heavy`)
- **Bottom sheets** — `@gorhom/bottom-sheet` already in dependencies
- **Safe area** — `react-native-safe-area-context` used consistently
- **ThemedText/ThemedView** — exist as components but not universally adopted
- **Color scheme** — Custom `useColorScheme` hook, dark/light-aware via `isDark` boolean pattern

---

## 2. Feature A: Meditation

### 2.1 Purpose

Provide a dedicated meditation experience where users are presented Bible verses for contemplative reading, accompanied by a guided breathing exercise (visual animation + optional haptic cues).

### 2.2 Core Requirements

1. **Verse Display** — One verse at a time, large-text "focus" layout with book/chapter reference
2. **Breathing Exercise** — Animated circle/petal expanding (inhale) and contracting (exhale) in a timed rhythm
3. **Breathing Patterns** — At minimum: 4-7-8 (4s inhale, 7s hold, 8s exhale). Optionally: box breathing (4-4-4-4)
4. **Duration Control** — User-selectable session length (e.g., 3 min, 5 min, 10 min, free)
5. **Verse Source** — Leverage the existing `verseTagService.getRandomVerseRefForTag()` for thematic verse selection. Default tag: `comfort` or `peace`. Allow user to pick a theme/tag before starting.
6. **Ambient UI** — Darkened background, reduced chrome, focus-first design. Respect existing theme system (dark/light/sepia).

### 2.3 Architecture & Integration

```
New Route: /meditation
  │
  ├── MeditationSessionScreen (full-screen, hides tab bar)
  │     ├── Uses verseTagService → getVerseByReference() to fetch full text
  │     ├── Uses Animated.View + useSharedValue for breathing animation
  │     ├── Uses expo-haptics for optional tactile cues on breath transitions
  │     └── Uses useSettingsStore for theme-aware colors
  │
  └── Entry point: New "Meditate" card on Home screen
        OR new tab in bottom navigation
```

**Decision:** Add a "Meditate" card/prompt on the Home screen (below Daily Verse, above Streak) rather than a new tab. Tabs should stay at 4 for simplicity. The meditation screen is a full-screen modal experience.

### 2.4 Data Flow

1. User taps "Meditate" → navigates to `/meditation`
2. `MeditationSessionScreen` loads, user picks a tag (or defaults to last-used)
3. `verseTagService.getRandomVerseRefForTag(tag, hourKey)` picks a verse
4. `getVerseByReference()` fetches full text from SQLite
5. Breathing animation loop starts → user follows visual cues
6. Verse changes at interval (e.g., every 2-3 cycles, ~2 min) — fetch new random verse
7. Session ends → show summary (verses meditated on, duration) → option to save verses to bookmarks

### 2.5 Edge Cases & Constraints

| Edge Case | Mitigation |
|-----------|-----------|
| SQLite not initialized (first launch) | Init database before session starts, show loading spinner |
| Verse-tags.json fails to load | Fallback to `getRandomVerse()` (untagged random) |
| App backgrounded during session | Pause timer + animation via AppState listener, resume on foreground. Do NOT count background time toward session duration. |
| Device sleep during long hold phase | Use `expo-keep-awake` to prevent screen dimming during active session |
| Haptic permission denied / not available | Gracefully degrade — no haptics, no error |
| Extremely short verses (< 5 words) | Filter out verses with text length < 15 chars; skip to next random |

### 2.6 Security & Privacy

- No network calls during meditation (fully offline once DB is initialized)
- Session history stored locally in MMKV only
- No PII captured

---

## 3. Feature B: Bookmarks & Collections

### 3.1 Purpose

Allow users to bookmark/save verses and organize them into personal custom folders (collections). Provide a dedicated UI to browse, manage, and navigate to saved verses.

### 3.2 Core Requirements

1. **Bookmark a Verse** — From reader (press-hold), from search results, from meditation summary
2. **View Bookmarks** — Dedicated screen listing all bookmarked verses, grouped or sorted
3. **Collections/Folders** — Create, rename, delete custom folders. Assign bookmarks to one collection.
4. **Navigate from Bookmark** — Tap a bookmarked verse to open it in the reader at the correct chapter + scroll position
5. **Delete Bookmarks** — Swipe-to-delete or edit mode with delete

### 3.3 Architecture & Integration

```
Existing: bookmarksStore (MMKV-backed)
  ├── bookmarks: Bookmark[]
  ├── collections: Collection[]
  ├── addBookmark(), removeBookmark()
  ├── addCollection(), removeCollection()
  └── loadBookmarks() — called at app startup in root _layout

New Routes:
  /bookmarks                          — All bookmarks, grouped by collection
  /bookmarks/collection/[id]          — Bookmarks within one collection
  /bookmarks/collection/new           — Create new collection (modal or inline)

Modified Routes:
  reader/[book]/[chapter]             — Add bookmark toggle button in header
                                       + press-hold context menu (see Feature C)
  (tabs)/home                         — Add "Bookmarks" shortcut card
  /search                             — TBD: bookmark action from search results
```

### 3.4 Data Model (No Changes Required)

The existing types are sufficient:

```typescript
Bookmark {
  id: string;            // UUID
  verseId: number;       // References verses.id in SQLite
  bookId: number;
  bookName: string;
  chapterNumber: number;
  verseNumber: number;
  text: string;          // Denormalized verse text (survives translation changes)
  reference: string;     // e.g., "John 3:16"
  createdAt: string;     // ISO 8601
  note?: string;         // User-written note
  colorTag?: string;     // Optional color label (future use)
  collectionId?: string; // FK to Collection.id
}

Collection {
  id: string;            // UUID
  name: string;
  color: string;         // Hex color for UI chip
  createdAt: string;     // ISO 8601
}
```

### 3.5 Data Flow

1. **Add Bookmark:** User long-presses verse → context menu → "Save to Folder" → selects collection → `bookmarksStore.addBookmark({ ...verseData, collectionId })` → persisted to MMKV
2. **View Bookmarks:** `bookmarksStore.loadBookmarks()` hydrates state → UI renders grouped by `collectionId` → ungrouped bookmarks shown under "Uncategorized"
3. **Navigate:** Tap bookmark → `router.push(\`/reader/${bookmark.bookName}/${bookmark.chapterNumber}?scrollTo=${bookmark.verseNumber}\`)` — existing reader already supports `scrollTo` param
4. **Delete:** Swipe gesture or long-press → "Delete" → `bookmarksStore.removeBookmark(id)`

### 3.6 Bookmark Actions on store

The existing store needs one addition: `updateBookmark` to change `collectionId` or `note` after creation:

```
bookmarksStore additions:
  - updateBookmark(id: string, updates: Partial<Pick<Bookmark, 'collectionId' | 'note' | 'colorTag'>>)
  - reorderBookmarks / moveToCollection(id: string, newCollectionId: string | undefined)
```

### 3.7 Edge Cases & Constraints

| Edge Case | Mitigation |
|-----------|-----------|
| Translation changed after bookmark | Bookmark stores `text` denormalized at save time — always shows text from original translation. Add translation label to bookmark display (derive from current store setting at save time). |
| Bookmark verse no longer exists (DB rebuild/change) | Show bookmark with stored text but grayed-out "verse unavailable" indicator. Navigation falls back to chapter start. |
| Collection deleted with bookmarks in it | Move bookmarks to "Uncategorized" (set `collectionId` to undefined). Prompt user before deletion. |
| Duplicate bookmark (same verse, same collection) | Prevent duplicates: check `verseId + collectionId` uniqueness before insert. Show toast "Already saved". |
| MMKV storage limit (~10MB) | Estimate: ~500 bytes/bookmark × 10,000 = 5MB. Within limits. Warn if approaching ~8,000 bookmarks. |
| Empty state | Show empty-state illustration with prompt "Bookmark verses while reading" |

---

## 4. Feature C: Reader Press-Hold Context Actions

### 4.1 Purpose

When a user long-presses a verse in the reader, show a context menu with quick actions. Actions available now: Quick Share, Save to Folder. Actions as deferred placeholders: Open in Chat, Explain.

### 4.2 Core Requirements

1. **Verse Identification** — Long-press must identify the specific verse number the user pressed (not just the chapter)
2. **Context Menu** — Appears as a bottom sheet or popover near the pressed verse
3. **Quick Share** — Opens native share sheet with verse text + reference
4. **Save to Folder** — Opens folder picker → saves to selected collection (Feature B)
5. **Open in Chat** — Placeholder: navigates to chat screen with verse context pre-filled (future implementation)
6. **Explain** — Placeholder: triggers AI explanation of the verse (future implementation)
7. **Other actions** — Future extensibility: Copy verse, Highlight, Add note

### 4.3 Architecture & Integration

```
Modified Component: ContinuousVerseText
  └── Each verse <Text> must become individually pressable
      └── onLongPress → callback with { verse, verseNumber, bookName, chapterNumber }

New Component: VerseContextMenu (bottom sheet)
  ├── Quick Share      → Share.share({ message: "text — reference" })
  ├── Save to Folder   → FolderPicker (lists collections + "New Folder")
  ├── Open in Chat     → router.push(`/chat?verse=...) [placeholded route]
  └── Explain          → (placeholder, shows "Coming soon" toast or navigates to chat with explain prompt)

New Utility: buildVerseShareText(verse: BibleVerse, bookName, chapterNum) → "verse text" — bookName chapterNum:verseNum (translation)"
```

### 4.4 Data Flow

1. User long-presses verse text in reader
2. `ContinuousVerseText` identifies which verse was pressed (by sub-component mapping)
3. Opens `VerseContextMenu` bottom sheet (using `@gorhom/bottom-sheet`)
4. User selects action:
   - **Share:** `Share.share({ message })` — opens OS share sheet
   - **Save to Folder:** `VerseContextMenu` shows collection list → user picks/taps → `bookmarksStore.addBookmark()` → toast "Saved to [collection name]"
   - **Open in Chat:** `router.push('/chat?book=...&chapter=...&verse=...')` — route exists but chat screen deferred
   - **Explain:** Same as chat, but with `?action=explain` param — deferred

### 4.5 Technical Constraint: Making Verses Individually Pressable

The current `ContinuousVerseText` renders verses as a single `<Text>` block with inline `<Text>` children. React Native does NOT support per-child gesture detection within a single `Text` parent — `onLongPress` on a child `<Text>` propagates to the parent only.

**Required refactor:**

Option A: Split each verse into its own `<Pressable><Text>...</Text></Pressable>` container. This breaks the continuous-flow paragraph rendering but enables per-verse gestures. Paragraph groupings can be preserved by using `<View>` containers with minimal vertical gap.

**Recommendation:** Option A — accept the minor visual trade-off (slightly looser paragraph spacing) in exchange for fully interactive verses. The current 4-verse paragraph chunks can remain as layout groups.

### 4.6 Edge Cases & Constraints

| Edge Case | Mitigation |
|-----------|-----------|
| Long-press triggers scroll | Use `Pressable` with `delayLongPress={400}` and ensure gesture handler doesn't conflict with ScrollView |
| Share on Android clipboard-only | Use `Share.share()` with dialog message — standard behavior |
| Folder picker empty (no collections) | Offer inline "Create new folder" input, auto-create on first save |
| Verse too long for share preview | Truncate at 200 chars with "…" for share message |
| Bookmark already exists for that verse | Show toast "Already saved in [collection]" with option to move |

---

## 5. Cross-Cutting Concerns

### 5.1 Navigation Impact

| Change | Type |
|--------|------|
| `/meditation` | New route (full-screen, hides tabs) |
| `/bookmarks` | New route (within tabs or stack) |
| `/bookmarks/collection/[id]` | New route |
| `/chat` | Existing route (placeholder wiring) |
| `reader/[book]/[chapter]` | Modified: add bookmark button, refactor verse rendering |

**Tab layout decision:** Bookmarks should NOT be a new tab — keep 4 tabs. Add Bookmarks as a prominent card on the Home screen (beside "Browse Bible"), and accessible from the reader header. This keeps the tab bar simple and avoids discovery fragmentation.

### 5.2 Storage Schema

All new data uses MMKV (already in place). No SQLite schema changes. No migrations needed.

**MMKV keys (new):**
- `meditation-sessions` — Array of `{ date, durationSeconds, versesRefs, tag }` 

**MMKV keys (existing, leveraged):**
- `bookmarks` — `Bookmark[]`
- `collections` — `Collection[]`
- `app-settings` — Add optional `lastMeditationTag?: VerseTagId`

### 5.3 Performance Considerations

| Concern | Approach |
|---------|----------|
| Breathing animation frame rate | Use `react-native-reanimated` worklet-driven animation on UI thread, never JS thread |
| Bookmark list with 1000+ items | FlatList with `getItemLayout` for fixed-height rows, MMKV reads are synchronous and fast |
| Verse context menu latency | Bottom sheet pre-mounted on reader screen, shown/hidden via ref — no mount delay |
| Meditation verse fetch between cycles | Pre-fetch next verse while current one is displayed (fetch in background during last breath cycle) |

### 5.4 Accessibility

- Breathing animation: Announce "Breathe in" / "Breathe out" via accessibility labels on animated views
- Context menu: All items must have `accessibilityRole="button"` and `accessibilityLabel`
- Bookmark screen: Support VoiceOver/TalkBack navigation

### 5.5 Testing Surface

| Layer | What to Test |
|-------|-------------|
| Unit | `bookmarksStore` CRUD, `verseTagService` random selection, `buildVerseShareText` formatting |
| Component | `ContinuousVerseText` long-press detection, `VerseContextMenu` action dispatch, breathing animation state transitions |
| Integration | Add bookmark from reader → appears in bookmarks list → navigate back to verse |
| Edge | Empty collections, duplicate bookmark, DB not initialized, app backgrounding during meditation |

---

## 6. Implementation Ordering (Recommended)

```
Phase 1: Bookmarks Foundation
  - bookmarksStore enhancements (updateBookmark, moveToCollection)
  - /bookmarks screen, /bookmarks/collection/[id] screen
  - Home screen "Bookmarks" card
  - Reader header bookmark toggle button

Phase 2: Reader Context Actions
  - Refactor ContinuousVerseText for per-verse pressability
  - VerseContextMenu bottom sheet component
  - Quick Share, Save to Folder actions
  - (Chat/Explain as disabled buttons with "Coming soon" badge)

Phase 3: Meditation
  - Breathing animation component
  - /meditation screen with session flow
  - Verse selection + timed cycling
  - Home screen "Meditate" card
  - Session summary with bookmark option
```

---

## 7. Constraints Summary

1. **No new native dependencies** beyond what's already in `package.json` — use `react-native-reanimated`, `expo-haptics`, `@gorhom/bottom-sheet`, `react-native-gesture-handler` (all already present)
2. **Offline-first** — Meditation and bookmarks must work without network (use local SQLite for verse text, MMKV for state)
3. **Respect theme system** — All new UI must respond to dark/light/sepia via `useSettingsStore` or `useColorScheme`
4. **Denormalized bookmark text** — Stored at save time to survive translation switches and DB rebuilds
5. **No tab inflation** — Keep 4 tabs; add discovery cards on Home screen
6. **Chat/Explain are stubs** — Wire routes and params but show "Coming soon" UI; full AI integration is deferred
7. **TypeScript strict** — All new code fully typed; avoid `any` casts
8. **No external API calls** for meditation or bookmarks — fully local features
