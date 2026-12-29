// Holds stacked one above the other (onboarding of the Film theme). Pure.

export type HoldShape = 'edge' | 'pinch' | 'pocket' | 'sloper' | 'ridge' | 'crescent' | 'stump' | 'pyramid' | 'plank';

/** Height over width of each photo. */
export const HOLD_RATIOS: Record<HoldShape, number> = {
  edge: 170 / 420,
  pinch: 420 / 191,
  pocket: 311 / 420,
  sloper: 407 / 420,
  ridge: 275 / 420,
  crescent: 420 / 337,
  stump: 314 / 420,
  pyramid: 352 / 420,
  plank: 170 / 420,
};

export type PiledHold<Name extends string = string> = {
  name: Name;
  width: number;
  /** Degrees. */
  rotation: number;
  /** Offset from the axis of the pile. */
  dx: number;
};

export type PlacedHold<Name extends string = string> = {
  name: Name;
  left: number;
  top: number;
  width: number;
  height: number;
  rotation: number;
};

const shapeOf = (name: string) => name.split('-')[0] as HoldShape;

/**
 * Packs the holds between `top` and `bottom` on their rotated height, so that
 * neighbours touch whatever their angle.
 */
export function pileHolds<Name extends string>(
  holds: readonly PiledHold<Name>[],
  { axis, top, bottom }: { axis: number; top: number; bottom: number },
): PlacedHold<Name>[] {
  const heights = holds.map(({ name, width, rotation }) => {
    const height = width * HOLD_RATIOS[shapeOf(name)];
    const angle = (Math.abs(rotation) * Math.PI) / 180;
    // 0.86: the corners of a hold are round.
    return { height, extent: width * Math.sin(angle) * 0.86 + height * Math.cos(angle) };
  });
  const total = heights.reduce((sum, { extent }) => sum + extent, 0);
  const gap = holds.length > 1 ? (bottom - top - total) / (holds.length - 1) : 0;
  let y = top;
  return holds.map(({ name, width, rotation, dx }, index) => {
    const { height, extent } = heights[index];
    const middle = y + extent / 2;
    y += extent + gap;
    return { name, left: axis + dx - width / 2, top: middle - height / 2, width, height, rotation };
  });
}
