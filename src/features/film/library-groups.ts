// What the library of the Film theme shows: its pages, body regions and search
// results. Pure (tests/film/library-groups.test.ts).

import type { BodyRegion, Category } from '@/db/enums';
import { searchKey, type LibraryExercise, type LibrarySection } from '@/features/library/filter';
import { categoryLabels, regionLabels, shownCategories } from '@/lib/labels';

/** A page of the library: a category, or a list of the athlete's own. */
export type LibraryGroup = Category | 'favorites' | 'recent';

export const groupLabels: Record<LibraryGroup, string> = { ...categoryLabels, favorites: 'Favorites', recent: 'Recent' };

/** Body regions in the order of the page, upper body first. */
export const regionOrder: readonly BodyRegion[] = ['back', 'chest', 'shoulders', 'arms', 'core', 'legs'];

/** How many exercises the recent page holds. */
export const RECENT_LIMIT = 10;

/** The only category large enough to be split by body region. */
export const SPLIT_CATEGORY: Category = 'strength';

export const isLibraryGroup = (value: unknown): value is LibraryGroup =>
  value === 'favorites' || value === 'recent' || (shownCategories as readonly unknown[]).includes(value);

export const isRegion = (value: unknown): value is BodyRegion => (regionOrder as readonly unknown[]).includes(value);

const byName = (a: LibraryExercise, b: LibraryExercise) => a.name.localeCompare(b.name);

export const primaryMuscles = (item: LibraryExercise) => item.muscles.filter((muscle) => muscle.role === 'primary');

const works = (item: LibraryExercise, region: BodyRegion) =>
  primaryMuscles(item).some((muscle) => muscle.region === region);

/** Exercises of a page, by name; the recent ones keep the order of `recentIds`, the last logged first. */
export function groupMembers(exercises: LibraryExercise[], group: LibraryGroup, recentIds: string[]): LibraryExercise[] {
  if (group === 'recent') {
    const byId = new Map(exercises.map((item) => [item.id, item]));
    return recentIds.flatMap((id) => byId.get(id) ?? []).slice(0, RECENT_LIMIT);
  }
  return exercises
    .filter((item) => (group === 'favorites' ? item.favorite : item.category === group))
    .sort(byName);
}

/** Filter by equipment: an id, or `none` for the exercises that need nothing. */
export type GearFilter = string | null;
export const NO_GEAR = 'none';

export const filterGear = (exercises: LibraryExercise[], gear: GearFilter) =>
  gear == null
    ? exercises
    : exercises.filter((item) =>
        gear === NO_GEAR ? item.equipment.length === 0 : item.equipment.some(({ id }) => id === gear),
      );

/** The equipment choices of a page, with how many exercises each leaves. */
export function gearOptions(exercises: LibraryExercise[]): { id: string; name: string; count: number }[] {
  const options = new Map<string, { id: string; name: string; count: number }>();
  for (const { id, name } of exercises.flatMap((item) => item.equipment)) {
    const option = options.get(id) ?? { id, name, count: 0 };
    option.count += 1;
    options.set(id, option);
  }
  const free = filterGear(exercises, NO_GEAR).length;
  return [
    ...(free > 0 ? [{ id: NO_GEAR, name: 'No gear', count: free }] : []),
    ...[...options.values()].sort((a, b) => a.name.localeCompare(b.name)),
  ];
}

/**
 * One section per body region; like the grouping by muscle, an exercise appears
 * in the region of each of its primary muscles. A chosen region has no title.
 */
export function regionSections(exercises: LibraryExercise[], region: BodyRegion | null): LibrarySection[] {
  if (region) return flatSection(exercises.filter((item) => works(item, region)));
  const sections: LibrarySection[] = regionOrder.map((key) => ({
    key,
    title: regionLabels[key],
    data: exercises.filter((item) => works(item, key)),
  }));
  const rest = exercises.filter((item) => primaryMuscles(item).length === 0);
  return [...sections, { key: 'other', title: 'Other', data: rest }].filter(({ data }) => data.length > 0);
}

export const flatSection = (data: LibraryExercise[]): LibrarySection[] =>
  data.length > 0 ? [{ key: 'all', title: '', data }] : [];

/** Search by name first, then by primary muscle, body region or equipment. */
export function searchSections(exercises: LibraryExercise[], query: string): LibrarySection[] {
  const key = searchKey(query);
  const has = (text: string) => searchKey(text).includes(key);
  const sorted = [...exercises].sort(byName);
  const named = sorted.filter((item) => has(item.name));
  const related = sorted.filter(
    (item) =>
      !has(item.name) &&
      (primaryMuscles(item).some((muscle) => has(muscle.name) || has(regionLabels[muscle.region])) ||
        item.equipment.some((gear) => has(gear.name))),
  );
  return [
    { key: 'name', title: 'In the name', data: named },
    { key: 'related', title: 'Muscle or gear', data: related },
  ].filter(({ data }) => data.length > 0);
}
