import { router } from 'expo-router';
import { Check, CircleMinus, Ellipsis, Play, Trash2, type LucideIcon } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { PressableScale } from '@/components/pressable-scale';
import { Screen, useManualHeaderPadding } from '@/components/screen';
import { ScreenFooter, useFooterSpace } from '@/components/screen-footer';
import { useHeaderInset } from '@/components/stack-header';
import type { SessionItem, SessionSummary } from '@/db/queries/schedule';
import {
  confirmDelete,
  confirmEarly,
  confirmRemove,
  finishSession,
  openExercise,
  useSessionAction,
} from '@/features/session/session-action';
import { FloatingSessionBar } from '@/features/session/session-bar';
import { useSession } from '@/features/timer/store';
import { effortTitles, formatEffort } from '@/lib/effort';
import { formatDate } from '@/lib/format';
import { size, space, touch, useTheme } from '@/theme';

import { CutText } from './cut-text';
import { ExerciseGroups, itemDetail } from './exercise-groups';
import { itemFigures, shortDosage, volumeLabel, volumeOf } from './figures';
import {
  AddExerciseButton,
  CategoryPhoto,
  CONTROL_RADIUS,
  Figures,
  FilmButton,
  FilmCard,
  Mono,
  printInk,
  SectionHead,
  SessionRing,
  useFilm,
} from './parts';
import { useNextExercise } from './use-next-exercise';

const RING = 116;

/** A session in the Film theme: how far it is, what is up now, what is next, what is done. */
export function FilmSession({ session }: { session: SessionSummary }) {
  const headerPadding = useManualHeaderPadding();
  const timed = useSession();
  const hasBar = timed?.timer != null;
  const { status, next } = useSessionAction(session);
  const [menuOpen, setMenuOpen] = useState(false);

  // Just after a log, the lists stay as they were until the next exercise takes its place.
  const { shown, logged, style: moving } = useNextExercise(session);

  const { items } = shown;
  const left = items.filter((item) => item.state === 'todo');
  const done = items.filter((item) => item.state !== 'todo');
  const timing = timed?.timer ? items.find((item) => item.exerciseLogId === timed.exerciseLogId) : undefined;
  const underWay = status === 'in_progress';
  // Once over, what was not done is only listed.
  const over = status === 'done';
  const current = over ? undefined : (logged ?? timing ?? left[0]);
  const others = left.filter((item) => item !== current);
  // Under way, the card of the exercise carries the action.
  const footerAction = next && !underWay ? next : null;
  const footerSpace = useFooterSpace(footerAction ? 1 : 0, hasBar);

  const addExercise = () =>
    confirmEarly(session, 'Log', () =>
      router.push({
        pathname: '/add-exercise',
        params: session.workoutId
          ? { workoutId: session.workoutId }
          : { scheduledSessionId: session.scheduledSessionId ?? undefined },
      }),
    );
  const open = (item: SessionItem) => openExercise(session, item, false);

  return (
    <Screen
      title={session.title}
      headerRight={
        session.workoutId ? (
          <IconButton icon={Ellipsis} label="Session options" variant="plain" onPress={() => setMenuOpen(true)} />
        ) : undefined
      }
      ownScroll>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: headerPadding, paddingBottom: footerSpace + space[4] }}>
        <View style={styles.content}>
          <Progress session={shown} status={status} left={left} done={done} />

          {/* No `Enter` here: these blocks appear while the exercise covers the screen, where iOS
              leaves a Reanimated view at the top, over the ring. */}
          {current ? (
            <Animated.View style={moving}>
              <UpNow item={current} underWay={underWay} timing={current === timing} logged={logged != null}>
                {logged ? (
                  <LoggedStrip category={logged.category} />
                ) : underWay && next ? (
                  <>
                    <FilmButton
                      title={current === timing ? 'Open timer' : 'Start timer'}
                      icon={Play}
                      onPress={next.run}
                      style={styles.cardAction}
                    />
                    {current === timing ? null : (
                      <FilmButton look="quiet" title="Log without timer" onPress={() => open(current)} />
                    )}
                  </>
                ) : null}
              </UpNow>
            </Animated.View>
          ) : null}

          {others.length > 0 ? (
            <View style={styles.section}>
              <SectionHead title={over ? 'Not done' : 'Next'} note="Tap to open" />
              <FilmCard style={styles.list}>
                <ExerciseGroups items={others} onPress={open} footer={<AddExerciseButton onPress={addExercise} />} />
              </FilmCard>
            </View>
          ) : (
            <View>
              <AddExerciseButton onPress={addExercise} />
            </View>
          )}

          {done.length > 0 ? (
            <View style={styles.section}>
              <SectionHead title="Done" note="Tap to edit" />
              <View style={styles.done}>
                {done.map((item) => (
                  <DoneRow key={item.key} item={item} onPress={() => open(item)} />
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {footerAction || hasBar ? (
        <ScreenFooter
          accessory={hasBar ? <FloatingSessionBar session={timed} /> : undefined}
          actions={footerAction ? [{ title: footerAction.title, onPress: footerAction.run, primary: true }] : []}
        />
      ) : null}

      <SessionMenu
        visible={menuOpen}
        doneCount={done.length}
        // Nothing to keep, or nothing left: no early finish.
        canFinish={done.length > 0 && left.length > 0 && !over}
        onClose={() => setMenuOpen(false)}
        onFinish={() =>
          finishSession(session, (workoutId) =>
            router.push({ pathname: '/session-done/[workoutId]', params: { workoutId } }),
          )
        }
        // The exercise on the card, when the program did not prescribe it.
        removable={current?.added && !logged ? current.name : null}
        onRemove={() => current && confirmRemove(current)}
        onDelete={() => confirmDelete(session)}
      />
    </Screen>
  );
}

type ProgressProps = {
  session: SessionSummary;
  status: SessionSummary['status'];
  left: SessionItem[];
  done: SessionItem[];
};

function Progress({ session, status, left, done }: ProgressProps) {
  const { items, program } = session;
  const over = status === 'done';
  const title = over
    ? left.length > 0
      ? 'Finished early'
      : 'All done'
    : status === 'in_progress'
      ? left.length <= 2
        ? 'Almost there'
        : 'In progress'
      : status === 'missed'
        ? 'Missed'
        : 'Ready to start';
  const lines =
    done.length === 0
      ? [volumeLabel(items), program ? `Week ${program.week}` : 'Free session']
      : [
          `${volumeOf(done).sets} of ${volumeOf(items).sets} sets done`,
          !over && volumeOf(left).minutes > 0 ? `Then ${volumeOf(left).minutes} min` : program ? `Week ${program.week}` : null,
        ];
  return (
    <View style={styles.progress}>
      <SessionRing items={items} diameter={RING} accessibilityLabel={`${done.length} of ${items.length} exercises done`}>
        <CutText height={36} maxWidth={RING - 42} label="">
          {`${done.length}/${items.length}`}
        </CutText>
      </SessionRing>
      <View style={styles.progressText}>
        <AppText variant="title2">{title}</AppText>
        {lines.filter(Boolean).map((line) => (
          <AppText key={line} variant="label" color="textSecondary">
            {line}
          </AppText>
        ))}
        {session.scheduledDate !== session.performedOn && status !== 'in_progress' ? (
          <AppText variant="label" color="textSecondary">
            {formatDate(session.performedOn ?? session.scheduledDate)}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

type UpNowProps = { item: SessionItem; underWay: boolean; timing: boolean; logged: boolean; children: React.ReactNode };

function UpNow({ item, underWay, timing, logged, children }: UpNowProps) {
  const effort = item.effort ? `${item.effort.scale === 'feel' ? effortTitles.feel : item.effort.scale} ${formatEffort(item.effort.scale, item.effort.value)}` : null;
  const detail = [itemDetail(item), effort].filter(Boolean).join(', ');
  return (
    <FilmCard style={styles.upNow}>
      <CategoryPhoto category={item.category} width={116} height={76} style={styles.photo} />
      <AppText variant="label" color="textSecondary">
        {logged ? 'Done' : timing ? 'Timer running' : underWay ? 'Up now' : 'First up'}
      </AppText>
      <AppText variant="hero" accessibilityRole="header" style={styles.name}>
        {item.name}
      </AppText>
      <Figures figures={itemFigures(item)} style={styles.figures} />
      {detail ? <AppText variant="label">{detail}</AppText> : null}
      {item.note ? (
        <AppText variant="bodySm" color="textSecondary">
          {item.note}
        </AppText>
      ) : null}
      {children}
    </FilmCard>
  );
}

/** In place of the button, before the next exercise comes in. */
function LoggedStrip({ category }: { category: SessionItem['category'] }) {
  const film = useFilm();
  return (
    <View style={[styles.logged, { backgroundColor: film.prints[category] }]}>
      <Check size={size.icon.md} strokeWidth={3} color={printInk(category)} />
      <AppText variant="title3" style={{ color: printInk(category) }}>
        Logged
      </AppText>
    </View>
  );
}

function DoneRow({ item, onPress }: { item: SessionItem; onPress: () => void }) {
  const film = useFilm();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${item.state === 'partial' ? 'done with failed sets' : 'done'}`}
      accessibilityHint="Edits the log"
      onPress={onPress}
      style={styles.doneRow}>
      <View style={[styles.check, { backgroundColor: film.prints[item.category] }]}>
        <Check size={size.icon.sm} strokeWidth={3} color={printInk(item.category)} />
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{item.name}</AppText>
        {item.state === 'partial' ? (
          <AppText variant="caption" color="textSecondary">
            Some sets missed
          </AppText>
        ) : null}
      </View>
      <Mono color="textSecondary" strong>
        {shortDosage(item.dosage)}
      </Mono>
    </PressableScale>
  );
}

type SessionMenuProps = {
  visible: boolean;
  doneCount: number;
  canFinish: boolean;
  /** Name of the exercise that can leave the session. */
  removable: string | null;
  onClose: () => void;
  onFinish: () => void;
  onRemove: () => void;
  onDelete: () => void;
};

/** The "…" menu, dropped under its button. */
function SessionMenu({ visible, doneCount, canFinish, removable, onClose, onFinish, onRemove, onDelete }: SessionMenuProps) {
  const { colors } = useTheme();
  const top = useHeaderInset();
  // iOS opens nothing over a modal that is closing: the choice runs once it is gone.
  const picked = useRef<(() => void) | null>(null);
  const run = () => {
    picked.current?.();
    picked.current = null;
  };
  const choose = (action: () => void) => {
    picked.current = action;
    onClose();
    if (Platform.OS !== 'ios') run();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onDismiss={run}>
      <Pressable accessibilityLabel="Close menu" onPress={onClose} style={[styles.scrim, { backgroundColor: colors.scrim }]} />
      <View style={[styles.menu, { top: top + space[2], backgroundColor: colors.card, boxShadow: `0 14px 44px ${colors.shadow}` }]}>
        {canFinish ? (
          <MenuRow
            icon={Check}
            title="Finish session"
            detail={`Keep the ${doneCount} ${doneCount === 1 ? 'exercise' : 'exercises'} done`}
            onPress={() => choose(onFinish)}
          />
        ) : null}
        {removable ? (
          <MenuRow icon={CircleMinus} title="Remove exercise" detail={removable} line={canFinish} onPress={() => choose(onRemove)} />
        ) : null}
        <MenuRow icon={Trash2} title="Delete log" danger line={canFinish || removable != null} onPress={() => choose(onDelete)} />
      </View>
    </Modal>
  );
}

type MenuRowProps = { icon: LucideIcon; title: string; detail?: string; danger?: boolean; line?: boolean; onPress: () => void };

function MenuRow({ icon: Icon, title, detail, danger, line, onPress }: MenuRowProps) {
  const { colors } = useTheme();
  const color = danger ? 'danger' : 'textPrimary';
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.menuRow, line && { borderTopWidth: 1, borderTopColor: colors.border }]}>
      <Icon size={21} strokeWidth={2.2} color={colors[color]} />
      <View style={styles.flex}>
        <AppText variant="bodyStrong" color={color}>
          {title}
        </AppText>
        {detail ? (
          <AppText variant="bodySm" color="textSecondary">
            {detail}
          </AppText>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space[4], paddingTop: space[3], gap: space[4] },
  flex: { flex: 1 },
  section: { marginTop: space[2] },
  progress: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingHorizontal: space[1] },
  progressText: { flex: 1, gap: 2 },
  upNow: { gap: space[2], paddingVertical: space[5] },
  photo: { position: 'absolute', right: space[4], top: space[4] },
  name: { paddingRight: 116 },
  figures: { marginTop: space[3], marginBottom: space[1], paddingRight: space[5] },
  cardAction: { marginTop: space[2] },
  // As tall as the button it replaces.
  logged: {
    minHeight: 60,
    marginTop: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    borderRadius: CONTROL_RADIUS,
    borderCurve: 'continuous',
  },
  list: { paddingVertical: space[1] },
  done: { paddingHorizontal: space[1] },
  doneRow: { minHeight: touch.min, paddingVertical: space[1], flexDirection: 'row', alignItems: 'center', gap: space[3] },
  check: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  scrim: { position: 'absolute', inset: 0 },
  menu: { position: 'absolute', right: space[4], width: 268, borderRadius: CONTROL_RADIUS + 6, borderCurve: 'continuous', overflow: 'hidden' },
  menuRow: { minHeight: 64, paddingHorizontal: space[4], paddingVertical: space[2], flexDirection: 'row', alignItems: 'center', gap: space[3] },
});
