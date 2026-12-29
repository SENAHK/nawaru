import { router, useFocusEffect } from 'expo-router';
import { Clock, Search, SlidersHorizontal, Star, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { EmptyState } from '@/components/empty-state';
import { PressableScale } from '@/components/pressable-scale';
import { Screen, useManualHeaderPadding, useTopScrollOffset } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { SheetHeader } from '@/components/sheet-header';
import { TextField } from '@/components/text-field';
import type { BodyRegion, Category } from '@/db/enums';
import { getLibrary, toggleFavorite } from '@/db/queries/library';
import { getLoggedExercises } from '@/db/queries/progress';
import { useDbQuery } from '@/db/use-db-version';
import type { LibraryExercise, LibrarySection } from '@/features/library/filter';
import { haptic } from '@/lib/haptics';
import { categoryLabels, regionLabels } from '@/lib/labels';
import { opacity, size, space, touch, useTheme } from '@/theme';

import { CutText } from './cut-text';
import {
  filterGear,
  flatSection,
  gearOptions,
  groupLabels,
  groupMembers,
  isLibraryGroup,
  isRegion,
  primaryMuscles,
  regionOrder,
  regionSections,
  searchSections,
  SPLIT_CATEGORY,
  type GearFilter,
  type LibraryGroup,
} from './library-groups';
import { CARD_RADIUS, CategoryPhoto, Chevron, CONTROL_RADIUS, FilmCard, Mono, useFilm } from './parts';

/** Order of the library, the categories of climbing first. */
const hubCategories: readonly Category[] = ['fingers', 'climbing', 'strength', 'mobility', 'warmup'];
const TITLE_HEIGHT = 36;
const PHOTO_WIDTH = 118;
const PICKER_TITLE = 'Add exercise';

const countLabel = (count: number) => `${count} ${count === 1 ? 'exercise' : 'exercises'}`;

const openExercise = (exercise: LibraryExercise) =>
  router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: exercise.id } });

function useLibrary() {
  const exercises = useDbQuery(getLibrary, 'library');
  const recentIds = useDbQuery(() => getLoggedExercises().map((exercise) => exercise.id), 'library-recent');
  return { exercises, members: (group: LibraryGroup) => groupMembers(exercises, group, recentIds) };
}

// ---------------------------------------------------------------------------
// S11 Library: a contents page

type FilmLibraryProps = {
  headerLeft?: ReactNode;
  /** Pushes the page of a group, in the stack of the current space. */
  onOpen: (group: LibraryGroup, region?: BodyRegion) => void;
};

/** The library of the Film theme: search, the athlete's own lists, one line per category. */
export function FilmLibrary({ headerLeft, onOpen }: FilmLibraryProps) {
  return (
    <Screen headerLeft={headerLeft} ownScroll halo={false}>
      <Contents onOpen={onOpen} onPress={openExercise} />
    </Screen>
  );
}

type ContentsProps = Pick<FilmLibraryProps, 'onOpen'> & {
  onPress: (exercise: LibraryExercise) => void;
  inSheet?: boolean;
};

function Contents({ onOpen, onPress, inSheet }: ContentsProps) {
  const { colors } = useTheme();
  const film = useFilm();
  const { exercises, members } = useLibrary();
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';

  return (
    <ExerciseSections
      sections={searching ? searchSections(exercises, query) : []}
      resetKey={query}
      withPhotos
      inSheet={inSheet}
      onPress={onPress}
      header={
        <View style={styles.hub}>
          {/* A sheet has its title in its header. */}
          {inSheet ? null : (
            <View accessible accessibilityRole="header" accessibilityLabel="Library" style={styles.hubTitle}>
              <CutText height={46} label="">
                Library
              </CutText>
            </View>
          )}
          <View style={styles.search}>
            <Search size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textSecondary} style={styles.searchIcon} />
            <TextField
              value={query}
              onChangeText={setQuery}
              accessibilityLabel="Search exercises"
              placeholder="Name, muscle or gear"
              placeholderTextColor={colors.textSecondary}
              autoCorrect={false}
              clearButtonMode="while-editing"
              returnKeyType="search"
              style={[styles.searchField, { backgroundColor: colors.card }]}
            />
          </View>
          {searching ? null : (
            <>
              <View style={styles.lists}>
                <ListButton icon={Star} label="Favorites" count={members('favorites').length} onPress={() => onOpen('favorites')} />
                <ListButton icon={Clock} label="Recent" count={members('recent').length} onPress={() => onOpen('recent')} />
              </View>
              <FilmCard style={styles.contents}>
                {hubCategories.map((category, index) => {
                  const count = members(category).length;
                  return (
                    <View key={category} style={index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }}>
                      <PressableScale
                        accessibilityRole="button"
                        accessibilityLabel={`${categoryLabels[category]}, ${countLabel(count)}`}
                        onPress={() => onOpen(category)}
                        style={styles.category}>
                        <CategoryPhoto category={category} width={76} height={56} />
                        <AppText variant="title3" numberOfLines={1} style={styles.categoryName}>
                          {categoryLabels[category]}
                        </AppText>
                        <Mono color="textSecondary">{count}</Mono>
                        <Chevron />
                      </PressableScale>
                      {category === SPLIT_CATEGORY ? (
                        <View style={styles.regions}>
                          {regionOrder.map((region) => (
                            <PressableScale
                              key={region}
                              accessibilityRole="button"
                              accessibilityLabel={`${categoryLabels[category]}, ${regionLabels[region]}`}
                              onPress={() => onOpen(category, region)}
                              style={[styles.region, { backgroundColor: film.step }]}>
                              <AppText variant="bodyStrong" numberOfLines={1} style={styles.chipText}>
                                {regionLabels[region]}
                              </AppText>
                            </PressableScale>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </FilmCard>
            </>
          )}
        </View>
      }
      empty={
        searching ? (
          <EmptyState
            illustration="chalk"
            title="No exercises match"
            action={<Button title="Clear search" variant="secondary" onPress={() => setQuery('')} />}
          />
        ) : undefined
      }
    />
  );
}

function ListButton({ icon: Icon, label, count, onPress }: { icon: LucideIcon; label: string; count: number; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <FilmCard accessibilityLabel={`${label}, ${countLabel(count)}`} onPress={onPress} style={styles.list}>
      <Icon size={size.icon.md} strokeWidth={size.iconStroke} color={colors.textPrimary} />
      <AppText variant="title3" numberOfLines={1} style={styles.flex}>
        {label}
      </AppText>
      <Mono color="textSecondary">{count}</Mono>
    </FilmCard>
  );
}

// ---------------------------------------------------------------------------
// S11a Library page: a category, the favorites or the recent exercises

type FilmLibraryPageProps = {
  /** Route params, not checked yet. */
  group?: string;
  region?: string;
  /** Library of the current space, shown for a page that does not exist. */
  root: '/library' | '/coach/library';
};

export function FilmLibraryPage({ group, region, root }: FilmLibraryPageProps) {
  const { film } = useTheme();
  // Also when the theme changes while the page stays open in its tab.
  if (!film || !isLibraryGroup(group)) return <BackToLibrary root={root} />;
  return <GroupPage group={group} initialRegion={group === SPLIT_CATEGORY && isRegion(region) ? region : null} />;
}

/** Goes back to the library already in the stack: a redirect would add a second one. */
function BackToLibrary({ root }: Pick<FilmLibraryPageProps, 'root'>) {
  useFocusEffect(useCallback(() => router.dismissTo(root), [root]));
  return null;
}

type GroupPageProps = {
  group: LibraryGroup;
  initialRegion: BodyRegion | null;
  /** In the picker: what a tap does, and the way back to the contents page. */
  picker?: { onPress: (exercise: LibraryExercise) => void; onBack: () => void };
};

function GroupPage({ group, initialRegion, picker }: GroupPageProps) {
  const { colors } = useTheme();
  const film = useFilm();
  const { width } = useWindowDimensions();
  const [region, setRegion] = useState(initialRegion);
  const [gear, setGear] = useState<GearFilter>(null);
  const [gearOpen, setGearOpen] = useState(false);

  const all = useLibrary().members(group);
  const members = filterGear(all, gear);
  const options = gearOptions(all);
  const own = group === 'favorites' || group === 'recent';
  const split = group === SPLIT_CATEGORY;
  const sections = split ? regionSections(members, region) : flatSection(members);
  // An exercise can be in several regions: count it once.
  const count = new Set(sections.flatMap((section) => section.data.map((item) => item.id))).size;
  const titleWidth = width - space[4] * 2 - space[1] - (own ? 0 : PHOTO_WIDTH + space[3]);

  const pickGear = (next: GearFilter) => {
    setGear(next);
    setGearOpen(false);
  };

  const filter =
    options.length > 1 ? (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={gear ? 'Filter by gear, 1 active' : 'Filter by gear'}
        onPress={() => setGearOpen(true)}
        style={[styles.filter, gear != null && { backgroundColor: film.lemon }]}>
        <SlidersHorizontal size={size.icon.md} strokeWidth={size.iconStroke} color={gear ? film.ink : colors.textPrimary} />
      </PressableScale>
    ) : null;
  const content = (
    <>
      <ExerciseSections
        sections={sections}
        resetKey={`${region}:${gear}`}
        withPhotos={own}
        inSheet={picker != null}
        onPress={picker?.onPress ?? openExercise}
        header={
          <View style={styles.pageHeader}>
            <View style={styles.pageHead}>
              <View style={styles.pageTitle}>
                <View accessible accessibilityRole="header" accessibilityLabel={groupLabels[group]}>
                  <CutText height={TITLE_HEIGHT} maxWidth={titleWidth} label="">
                    {groupLabels[group]}
                  </CutText>
                </View>
                <Mono color="textSecondary" size={13}>
                  {countLabel(count)}
                </Mono>
              </View>
              {group === 'favorites' || group === 'recent' ? null : (
                <CategoryPhoto category={group} width={PHOTO_WIDTH} height={80} />
              )}
            </View>
            {split ? <RegionChips selected={region} onSelect={setRegion} /> : null}
          </View>
        }
        empty={
          all.length > 0 ? (
            <EmptyState
              illustration="chalk"
              title="No exercises match"
              action={
                <Button
                  title="Clear filters"
                  variant="secondary"
                  onPress={() => {
                    setRegion(null);
                    setGear(null);
                  }}
                />
              }
            />
          ) : group === 'favorites' ? (
            <EmptyState illustration="chalk" title="No favorites yet" text="Tap the star of an exercise to find it here." />
          ) : group === 'recent' ? (
            <EmptyState illustration="chalk" title="Nothing logged yet" text="The exercises you log show up here." />
          ) : (
            <EmptyState illustration="chalk" title="No exercises" />
          )
        }
      />
      <Sheet visible={gearOpen} title="Gear" onClose={() => setGearOpen(false)}>
        <View style={styles.gear}>
          <ChoiceChip label={`Any gear · ${all.length}`} selected={gear == null} onPress={() => pickGear(null)} />
          {options.map((option) => (
            <ChoiceChip
              key={option.id}
              label={`${option.name} · ${option.count}`}
              selected={gear === option.id}
              onPress={() => pickGear(option.id)}
            />
          ))}
        </View>
      </Sheet>
    </>
  );

  if (picker) {
    return (
      <View style={styles.flex}>
        <SheetHeader title={PICKER_TITLE} action="Back" onAction={picker.onBack} right={filter} />
        {content}
      </View>
    );
  }
  return (
    <Screen ownScroll halo={false} headerRight={filter}>
      {content}
    </Screen>
  );
}

function RegionChips({ selected, onSelect }: { selected: BodyRegion | null; onSelect: (region: BodyRegion | null) => void }) {
  const { colors } = useTheme();
  const film = useFilm();
  const scroll = useRef<ScrollViewInstance>(null);
  // Brings the region opened from the contents page into view, once.
  const placed = useRef(false);
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chips}
      contentContainerStyle={styles.chipsContent}>
      {[null, ...regionOrder].map((region) => {
        const active = region === selected;
        return (
          <PressableScale
            key={region ?? 'all'}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            onLayout={(event) => {
              if (!active || placed.current) return;
              placed.current = true;
              scroll.current?.scrollTo({ x: Math.max(0, event.nativeEvent.layout.x - space[16] * 2), animated: false });
            }}
            onPress={() => {
              haptic.selection();
              onSelect(region);
            }}
            style={[styles.chip, { backgroundColor: active ? film.lemon : colors.card }]}>
            <AppText variant="bodyStrong" style={[styles.chipText, active && { color: film.ink }]}>
              {region ? regionLabels[region] : 'All'}
            </AppText>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// S6 Exercise picker: the same two levels inside a sheet

type FilmLibraryPickerProps = { onCancel: () => void; onPick: (exercise: LibraryExercise) => void };

/** The library in a sheet: a tap picks the exercise instead of opening it. Brings its own header. */
export function FilmLibraryPicker({ onCancel, onPick }: FilmLibraryPickerProps) {
  const [page, setPage] = useState<{ group: LibraryGroup; region: BodyRegion | null } | null>(null);
  return (
    <>
      {/* Stays behind the page, to keep its search and its scroll. */}
      <View style={page ? styles.hidden : styles.flex}>
        <SheetHeader title={PICKER_TITLE} action="Cancel" onAction={onCancel} />
        <Contents inSheet onPress={onPick} onOpen={(group, region) => setPage({ group, region: region ?? null })} />
      </View>
      {page ? (
        <GroupPage
          group={page.group}
          initialRegion={page.region}
          picker={{ onPress: onPick, onBack: () => setPage(null) }}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// List shared by both screens

type ExerciseSectionsProps = {
  sections: LibrarySection[];
  /** The list goes back to its top when this changes. */
  resetKey: string;
  /** Photo of the category on each row, when they are mixed. */
  withPhotos?: boolean;
  header: ReactElement;
  empty?: ReactElement;
  onPress: (exercise: LibraryExercise) => void;
  /** Under the header of a sheet, not under the native one. */
  inSheet?: boolean;
};

/** Exercises in cards, one card per section. The header scrolls with them. */
function ExerciseSections({ sections, resetKey, withPhotos, header, empty, onPress, inSheet }: ExerciseSectionsProps) {
  const headerPadding = useManualHeaderPadding();
  const screenTop = useTopScrollOffset();
  const top = inSheet ? 0 : screenTop;
  const insets = useSafeAreaInsets();
  const listRef = useRef<SectionList<LibraryExercise, LibrarySection>>(null);
  const scrollY = useRef(top);
  // Other results: show the first ones. A list already at its top is left alone.
  const shownKey = useRef(resetKey);
  useEffect(() => {
    if (shownKey.current === resetKey) return;
    shownKey.current = resetKey;
    if (scrollY.current > top) listRef.current?.getScrollResponder()?.scrollTo({ y: top, animated: false });
  }, [resetKey, top]);
  return (
    <SectionList
      ref={listRef}
      sections={sections}
      keyExtractor={(item, index) => `${item.id}:${index}`}
      contentInsetAdjustmentBehavior={inSheet ? 'never' : 'automatic'}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      stickySectionHeadersEnabled={false}
      scrollEventThrottle={32}
      onScroll={(event) => {
        scrollY.current = event.nativeEvent.contentOffset.y;
      }}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      contentContainerStyle={[
        styles.content,
        inSheet ? { paddingTop: space[2], paddingBottom: insets.bottom + space[4] } : { paddingTop: headerPadding },
      ]}
      renderSectionHeader={({ section }) =>
        section.title ? (
          <View style={styles.sectionHead}>
            <AppText variant="title3" accessibilityRole="header">
              {section.title}
            </AppText>
            <Mono color="textSecondary" size={13}>
              {section.data.length}
            </Mono>
          </View>
        ) : null
      }
      renderItem={({ item, index, section }) => (
        <ExerciseRow item={item} first={index === 0} last={index === section.data.length - 1} withPhoto={withPhotos} onPress={onPress} />
      )}
    />
  );
}

type ExerciseRowProps = {
  item: LibraryExercise;
  first: boolean;
  last: boolean;
  withPhoto?: boolean;
  onPress: (exercise: LibraryExercise) => void;
};

function ExerciseRow({ item, first, last, withPhoto, onPress }: ExerciseRowProps) {
  const { colors } = useTheme();
  const muscles = primaryMuscles(item).map((muscle) => muscle.name).join(', ');
  return (
    <View style={[styles.card, { backgroundColor: colors.card }, first && styles.firstRow, last && styles.lastRow]}>
      <View style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: colors.border }]}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={[item.name, muscles].filter(Boolean).join(', ')}
          onPress={() => onPress(item)}
          style={styles.rowMain}>
          {withPhoto ? <CategoryPhoto category={item.category} width={44} height={36} /> : null}
          <View style={styles.flex}>
            <AppText variant="bodyStrong" numberOfLines={2}>
              {item.name}
            </AppText>
            {muscles ? (
              <Mono color="textSecondary" size={12} numberOfLines={1}>
                {muscles}
              </Mono>
            ) : null}
          </View>
        </PressableScale>
        {/* Beside the row, not inside it: two separate buttons. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.favorite ? `Remove ${item.name} from favorites` : `Add ${item.name} to favorites`}
          onPress={() => {
            haptic.selection();
            toggleFavorite(item.id);
          }}
          style={({ pressed }) => [styles.star, pressed && styles.pressed]}>
          <Star
            size={size.icon.md}
            strokeWidth={size.iconStroke}
            color={item.favorite ? colors.accent : colors.textTertiary}
            fill={item.favorite ? colors.accent : colors.card}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hidden: { display: 'none' },
  // Bottom room for the tab bar and the session bar.
  content: { flexGrow: 1, paddingHorizontal: space[4], paddingBottom: space[16] },
  hub: { gap: space[2], paddingTop: space[1] },
  hubTitle: { marginLeft: space[1], marginBottom: space[1] },
  search: { justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: space[4], zIndex: 1 },
  searchField: { paddingLeft: space[12], borderWidth: 0, borderRadius: CONTROL_RADIUS, borderCurve: 'continuous' },
  lists: { flexDirection: 'row', gap: space[2] },
  list: {
    flex: 1,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: 20,
  },
  contents: { paddingHorizontal: space[4], paddingVertical: space[1] },
  category: { minHeight: 73, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  categoryName: { flex: 1, fontSize: 19, lineHeight: 24 },
  regions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: space[4] },
  region: {
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  filter: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  pageHeader: { gap: space[2], paddingBottom: space[2] },
  pageHead: { minHeight: 84, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], paddingLeft: space[1] },
  pageTitle: { gap: space[2] },
  // The chips scroll to the edges of the screen.
  chips: { marginHorizontal: -space[4] },
  chipsContent: { gap: 6, paddingHorizontal: space[4] },
  chip: { minHeight: touch.min, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderCurve: 'continuous' },
  chipText: { fontSize: 15 },
  gear: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', gap: space[2], paddingTop: space[4], paddingBottom: space[2], paddingHorizontal: space[1] },
  card: { paddingLeft: space[4], paddingRight: space[1] },
  firstRow: { paddingTop: space[1], borderTopLeftRadius: CARD_RADIUS, borderTopRightRadius: CARD_RADIUS, borderCurve: 'continuous' },
  lastRow: { paddingBottom: space[1], borderBottomLeftRadius: CARD_RADIUS, borderBottomRightRadius: CARD_RADIUS, borderCurve: 'continuous' },
  row: { minHeight: 62, flexDirection: 'row', alignItems: 'center' },
  rowMain: { flex: 1, minHeight: 61, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2] },
  star: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: opacity.pressed },
});
