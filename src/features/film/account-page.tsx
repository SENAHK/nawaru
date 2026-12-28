import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { TextField } from '@/components/text-field';
import { filmMono, space, touch, useTheme } from '@/theme';

import { CutText } from './cut-text';
import { HoldPile, type Hold } from './holds';
import { CONTROL_RADIUS, RoundButton } from './parts';

// Frame of the Film screens with a form: sign in, setup, coach code.

/** The pile is drawn on a screen this wide, against its right edge. */
const DESIGN_WIDTH = 390;
/** Width left to the title by the holds. */
const TITLE_WIDTH = 200;

type AccountPageProps = {
  holds: readonly Hold[];
  pile: { top: number; bottom: number };
  /** One line of lettering each. */
  title: readonly string[];
  text?: string;
  onBack?: () => void;
  /** Kept at the bottom of the screen when there is room. */
  footer?: ReactNode;
  children: ReactNode;
};

export function AccountPage({ holds, pile, title, text, onBack, footer, children }: AccountPageProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space[2], paddingBottom: Math.max(insets.bottom, space[5]) }]}>
        <View pointerEvents="none" style={styles.pile}>
          <HoldPile holds={holds} axis={300} {...pile} />
        </View>
        <View style={[styles.head, { minHeight: pile.bottom - insets.top }]}>
          {onBack ? <RoundButton icon={ChevronLeft} label="Back" onPress={onBack} /> : null}
          <View style={styles.words}>
            <View accessible accessibilityRole="header" accessibilityLabel={title.join(' ')} style={styles.title}>
              {title.map((line) => (
                <CutText key={line} height={52} maxWidth={TITLE_WIDTH} label="">
                  {line.toUpperCase()}
                </CutText>
              ))}
            </View>
            {text ? (
              <AppText color="textSecondary" style={styles.text}>
                {text}
              </AppText>
            ) : null}
          </View>
        </View>
        {children}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type FilmFieldProps = TextInputProps & {
  label: string;
  /** Typewriter figures, for a code. */
  code?: boolean;
};

export function FilmField({ label, code, ...input }: FilmFieldProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <AppText variant="bodyStrong">{label}</AppText>
      <TextField accessibilityLabel={label} style={[styles.input, { backgroundColor: colors.card }, code && styles.code]} {...input} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: space[4], gap: space[3] },
  pile: { position: 'absolute', top: 0, right: 0, width: DESIGN_WIDTH, height: 0 },
  head: { justifyContent: 'space-between', gap: space[4], marginBottom: space[4] },
  words: { flexGrow: 1, justifyContent: 'flex-end', gap: space[3], paddingHorizontal: space[1] },
  title: { gap: 6 },
  text: { maxWidth: 215 },
  footer: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: space[4] },
  field: { gap: space[2] },
  input: { minHeight: touch.min + 10, borderRadius: CONTROL_RADIUS, borderCurve: 'continuous', fontSize: 18 },
  code: { fontFamily: filmMono.semibold, fontSize: 24, letterSpacing: 3 },
});
