// Display helpers for the training stats. Pure.

import type { Category } from '@/db/enums';

const numberFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });

/** "1,240", "12.5". */
export const formatNumber = (value: number) => numberFormat.format(value);

/** "45 min", "6h 20". */
export function formatMinutes(minutes: number): string {
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${String(rest).padStart(2, '0')}`;
}

/** Hang time: "45s", "12 min", "1h 05". */
export const formatHangTime = (seconds: number) =>
  seconds < 60 ? `${Math.round(seconds)}s` : formatMinutes(seconds / 60);

/** "4.2 t" from 1 t, else "850 kg". */
export const formatTonnage = (kg: number) =>
  kg >= 1000 ? `${formatNumber(Math.round(kg / 100) / 10)} t` : `${formatNumber(Math.round(kg))} kg`;

export const formatPercent = (ratio: number) => `${Math.round(ratio * 100)}%`;

/**
 * Groups of the stacked volume bars, bottom to top. Mobility and warm-up are
 * light and rare: they share "Other", so the bars keep five colours that stay
 * apart (dataviz check).
 */
export const volumeGroups: { key: string; label: string; categories: Category[]; tone: Category }[] = [
  { key: 'fingers', label: 'Fingers', categories: ['fingers'], tone: 'fingers' },
  { key: 'strength', label: 'Strength', categories: ['strength'], tone: 'strength' },
  { key: 'climbing', label: 'Climbing', categories: ['climbing'], tone: 'climbing' },
  { key: 'conditioning', label: 'Conditioning', categories: ['conditioning'], tone: 'conditioning' },
  { key: 'other', label: 'Other', categories: ['mobility', 'warmup'], tone: 'warmup' },
];

export const groupValue = (sets: Record<Category, number>, group: (typeof volumeGroups)[number]) =>
  Math.round(group.categories.reduce((sum, category) => sum + sets[category], 0) * 10) / 10;
