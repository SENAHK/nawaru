import { ArrowLeft, Search, SlidersHorizontal, Star } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { categoryIcons } from '@/components/category-icon';
import { ListItem } from '@/components/list-item';
import { ScreenHalo, useManualHeaderPadding, useTopScrollOffset } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { TextField } from '@/components/text-field';
import { CategoryTiles } from '@/features/film/category-tiles';
import { getLibrary, toggleFavorite } from '@/db/queries/library';
import { useDbQuery } from '@/db/use-db-version';
import { schemeLabels } from '@/lib/labels';
import { PressableScale } from '@/components/pressable-scale';
import { haptic } from '@/lib/haptics';
import { opacity, radius, size, space, touch, useTheme } from '@/theme';

import {
  activeFilterCount,
  filterExercises,
  groupExercises,
  noFilters,
  type Grouping,
  type LibraryExercise,
  type LibraryFilters,
  type LibrarySection,
} from './filter';
import { FilterSheet } from './filter-sheet';

type LibraryListProps = {
  /** Opens the detail (Library tab) or picks the exercise (selection mode, S6). */
  onPress: (exercise: LibraryExercise) => void;
  /** Bottom padding for the list (tab bar, home indicator). */
  bottomInset?: number;
  /** True when the list is a whole screen under the native header. */
  withHalo?: boolean;
};

// S11 list: search, filters, grouping, favourites. Shared by the Library tab
// and the exercise picker.
export function LibraryList({ onPress, bottomInset = 0, withHalo = false }: LibraryListProps) {
  const headerPadding = useManualHeaderPadding();
  const { colors, categories, film } = useTheme();
  const exercises = useDbQuery(getLibrary, 'library');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<LibraryFilters>(noFilters);
  const [grouping, setGrouping] = useState<Grouping>('category');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const listRef = useRef<SectionList<LibraryExercise, LibrarySection>>(null);

  // A new search, filter or grouping shows the list from the top, or the
  // first matches would be hidden above the scroll position.
  // Under the native header the top of the list is not at zero; and a list
  // already at the top is left alone.
  const screenTop = useTopScrollOffset();
  const top = withHalo ? screenTop : 0;
  const scrollY = useRef(top);
  const scrollToTop = () => {
    if (scrollY.current <= top) return;
    listRef.current?.getScrollResponder()?.scrollTo({ y: top, animated: false });
  };
  const search = (text: string) => {
    setQuery(text);
    scrollToTop();
  };
  const applyFilters = (next: LibraryFilters) => {
    setFilters(next);
    scrollToTop();
  };
  const regroup = (next: Grouping) => {
    setGrouping(next);
    scrollToTop();
  };

  const count = activeFilterCount(filters);
  // Film: the library opens on its categories; a tile, a search or a filter shows the list.
  const tiles = film != null && withHalo && grouping === 'category' && count === 0 && query.trim() === '';
  const sections = tiles ? [] : groupExercises(filterExercises(exercises, query, filters), grouping);

  // The controls scroll with the list, so the list is the first view of the
  // screen and slides under the native header.
  const controls = (
    <>
      {withHalo ? <ScreenHalo bleed={space[4]} /> : null}
      <View style={styles.controls}>
        <View style={styles.searchRow}>
          <View style={styles.search}>
            <Search
              size={size.icon.md}
              strokeWidth={size.iconStroke}
              color={colors.textTertiary}
              style={styles.searchIcon}
            />
            <TextField
              value={query}
              onChangeText={search}
              placeholder="Search exercises"
              autoCorrect={false}
              clearButtonMode="while-editing"
              returnKeyType="search"
              style={styles.searchField}
            />
          </View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={count > 0 ? `Filters, ${count} active` : 'Filters'}
            onPress={() => setFiltersOpen(true)}
            style={[styles.filterButton, { backgroundColor: count > 0 ? colors.accentSubtle : colors.card }]}>
            <SlidersHorizontal
              size={size.icon.md}
              strokeWidth={size.iconStroke}
              color={count > 0 ? colors.accentText : colors.textPrimary}
            />
            {count > 0 ? (
              <View style={[styles.badge, { backgroundColor: colors.accent }]}>
                <AppText variant="caption" color="onAccent">
                  {count}
                </AppText>
              </View>
            ) : null}
          </PressableScale>
        </View>
        <SegmentedControl
          options={[
            { value: 'category', label: 'Category' },
            { value: 'muscle', label: 'Muscle' },
            { value: 'alpha', label: 'A–Z' },
          ]}
          value={grouping}
          onChange={regroup}
        />
        {tiles ? (
          <CategoryTiles
            exercises={exercises}
            onPick={(category) => applyFilters({ ...noFilters, categories: [category] })}
          />
        ) : null}
        {film && withHalo && !tiles && count > 0 ? (
          <Button title="All categories" variant="ghost" icon={ArrowLeft} onPress={() => applyFilters(noFilters)} style={styles.back} />
        ) : null}
      </View>
    </>
  );

  return (
    <View collapsable={false} style={styles.root}>
      <SectionList
        ref={listRef}
        sections={sections}
        keyExtractor={(item, index) => `${item.id}:${index}`}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
        scrollEventThrottle={32}
        onScroll={(event) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
        }}
        ListHeaderComponent={controls}
        contentContainerStyle={[
          styles.content,
          withHalo && { paddingTop: headerPadding + space[2], paddingHorizontal: space[4] },
          { paddingBottom: bottomInset + space[4] },
        ]}
        renderSectionHeader={({ section }) => (
          <AppText variant="title3" accessibilityRole="header" style={styles.sectionHeader}>
            {section.title}
          </AppText>
        )}
        // Each group reads as one card: the first and last rows carry its corners.
        renderItem={({ item, index, section }) => (
          <View
            style={[
              styles.row,
              { backgroundColor: colors.card },
              index === 0 && styles.firstRow,
              index === section.data.length - 1 && styles.lastRow,
            ]}>
            <ListItem
              title={item.name}
              subtitle={[schemeLabels[item.scheme], ...item.equipment.map((gear) => gear.name)].join(' · ')}
              icon={categoryIcons[item.category]}
              tone={categories[item.category]}
              variant="row"
              onPress={() => onPress(item)}
              style={styles.rowItem}
            />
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
        )}
        ListEmptyComponent={
          tiles ? undefined : (
            <EmptyState
              illustration="chalk"
              title="No exercises match"
              action={
                count > 0 || query ? (
                  <Button
                    title="Clear filters"
                    variant="secondary"
                    onPress={() => {
                      setFilters(noFilters);
                      setQuery('');
                    }}
                  />
                ) : undefined
              }
            />
          )
        }
      />

      <FilterSheet
        visible={filtersOpen}
        exercises={exercises}
        filters={filters}
        onChange={applyFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  controls: { gap: space[3], paddingBottom: space[2] },
  searchRow: { flexDirection: 'row', gap: space[2] },
  search: { flex: 1, justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: space[3], zIndex: 1 },
  searchField: { paddingLeft: space[10] },
  filterButton: {
    width: touch.min,
    height: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  badge: {
    position: 'absolute',
    top: -space[1],
    right: -space[1],
    minWidth: space[5],
    height: space[5],
    paddingHorizontal: space[1],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  content: { flexGrow: 1 },
  back: { alignSelf: 'flex-start', paddingHorizontal: space[1] },
  sectionHeader: { paddingTop: space[6], paddingBottom: space[3], textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: space[4], paddingRight: space[1] },
  firstRow: {
    paddingTop: space[2],
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderCurve: 'continuous',
  },
  lastRow: {
    paddingBottom: space[2],
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    borderCurve: 'continuous',
  },
  rowItem: { flex: 1 },
  star: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: opacity.pressed },
});
