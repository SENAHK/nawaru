import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText, MAX_FONT_SIZE_MULTIPLIER } from '@/components/app-text';
import { CutText } from '@/features/film/cut-text';
import { splitUnit } from '@/features/film/figures';
import { canCut } from '@/features/film/glyphs';
import { space, useTheme } from '@/theme';

const FIGURE_HEIGHT = 42;
const WORD_HEIGHT = 30;

type KeyFigureProps = {
  /** The figure as formatted, with its unit: "0.49", "+5 kg", "6A+". */
  children: string;
  /** A name rather than a number: smaller, and wraps between words in Film. */
  words?: boolean;
};

/** The key figure of a card: cut lettering in the Film theme, `metric` text elsewhere. */
export function KeyFigure({ children, words }: KeyFigureProps) {
  const { film } = useTheme();
  const { fontScale } = useWindowDimensions();

  if (!film || !canCut(children)) {
    return (
      <AppText variant={words ? 'title3' : 'metric'} numberOfLines={1} adjustsFontSizeToFit>
        {children}
      </AppText>
    );
  }

  const height = (words ? WORD_HEIGHT : FIGURE_HEIGHT) * Math.min(fontScale, MAX_FONT_SIZE_MULTIPLIER);
  const { value, unit } = words ? { value: children, unit: undefined } : splitUnit(children);
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={children} style={[styles.root, words && styles.words]}>
      {(words ? value.split(' ') : [value]).map((part, index) => (
        <CutText key={index} height={height} shrink label="">
          {part}
        </CutText>
      ))}
      {unit ? <AppText variant="metricUnit">{unit}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'flex-end', gap: space[1], flexShrink: 1 },
  words: { flexWrap: 'wrap', columnGap: space[2], rowGap: space[1] },
});
