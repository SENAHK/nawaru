import type { ImageRequireSource } from 'react-native';

/** Real boulders, cut out and printed on film. Drawn by scripts/boulders, see docs/boulders.md. */
export const boulders = {
  columbia: { color: require('@/assets/images/film/boulders/columbia.webp'), bw: require('@/assets/images/film/boulders/columbia-bw.webp') },
  mandala: { color: require('@/assets/images/film/boulders/mandala.webp'), bw: require('@/assets/images/film/boulders/mandala-bw.webp') },
  dreamtime: { color: require('@/assets/images/film/boulders/dreamtime.webp'), bw: require('@/assets/images/film/boulders/dreamtime-bw.webp') },
  lappnor: { color: require('@/assets/images/film/boulders/lappnor.webp'), bw: require('@/assets/images/film/boulders/lappnor-bw.webp') },
  livinlarge: { color: require('@/assets/images/film/boulders/livinlarge.webp'), bw: require('@/assets/images/film/boulders/livinlarge-bw.webp') },
  cacodemon: { color: require('@/assets/images/film/boulders/cacodemon.webp'), bw: require('@/assets/images/film/boulders/cacodemon-bw.webp') },
} satisfies Record<string, { color: ImageRequireSource; bw: ImageRequireSource }>;

/** The boulder of the climbing category, everywhere in the app. */
export const climbingBoulder = boulders.mandala;
