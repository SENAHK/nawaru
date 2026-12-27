import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import type { Category } from '@/db/enums';
import { categoryLabels } from '@/lib/labels';
import { space } from '@/theme';

import { tileCategories } from './figures';
import { CategoryPhoto, FilmCard } from './parts';

type CategoryTilesProps = {
  exercises: { category: Category }[];
  onPick: (category: Category) => void;
};

/** The library of the Film theme: one photo per category, the largest one across. */
export function CategoryTiles({ exercises, onPick }: CategoryTilesProps) {
  return (
    <View style={styles.root}>
      {tileCategories.map((category, index) => {
        const count = exercises.filter((exercise) => exercise.category === category).length;
        const label = `${count} ${count === 1 ? 'exercise' : 'exercises'}`;
        return (
          <FilmCard
            key={category}
            accessibilityLabel={`${categoryLabels[category]}, ${label}`}
            onPress={() => onPick(category)}
            style={[styles.tile, index === 0 && styles.wide]}>
            <View style={styles.photo}>
              <CategoryPhoto category={category} width={index === 0 ? 180 : 140} height={108} />
            </View>
            <AppText variant="title3">{categoryLabels[category]}</AppText>
            <AppText variant="label" color="textSecondary">
              {label}
            </AppText>
          </FilmCard>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], paddingTop: space[1] },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 190, paddingHorizontal: space[4] },
  wide: { flexBasis: '100%' },
  photo: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
