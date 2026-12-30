import { router } from 'expo-router';
import { Check, Ellipsis, Play, SkipForward, Trash2, type LucideIcon } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { PressableScale } from '@/components/pressable-scale';
import { Screen, useManualHeaderPadding } from '@/components/screen';
import { ScreenFooter, useFooterSpace } from '@/components/screen-footer';
import { useHeaderInset } from '@/components/stack-header';
import type { SessionItem, SessionSummary } from '@/db/queries/schedule';
import { isLogged } from '@/features/schedule/schedule';
import {
  canSkip,
  confirmDelete,
  confirmEarly,
  confirmRemove,
  confirmSkip,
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
  const menuTop = useHeaderInset() + space[2];

  // Just after a log, the lists stay as they were until the next exercise takes its place.
  const { shown, logged, style: moving } = useNextExercise(session);

  const { items } = shown;
  const left = items.filter((item) => item.state === 'todo');
  const done = items.filter(isLogged);
  const timing = timed?.timer ? items.find((item) => item.exerciseLogId === timed.exerciseLogId) : undefined;
  const underWay = status === 'in_progress';
  // Once over, what was not done is only listed.
  const over = status === 'done';
  const current = over ? undefined : (logged ?? timing ?? left[0]);
  const others = left.filter((item) => item !== current);
  const skipped = items.filter((item) => item.state === 'skipped' && item !== current);
  const skippable = current && !logged && canSkip(session, current) ? current : undefined;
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
  const showDone = (workoutId: string) =>
    router.push({ pathname: '/session-done/[workoutId]', params: { workoutId } });

  return (
    <Screen
      title={session.title}
      headerRight={
        session.workoutId || skippable ? (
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
              <UpNow item={current} underWay={underWay} timing={current === timing} logged={logged != null} onRemove={() => confirmRemove(current)}>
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

          {skipped.length > 0 ? (
            <View style={styles.section}>
              <SectionHead title="Skipped" note="Tap to log" />
              <View style={styles.done}>
                {skipped.map((item) => (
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

      <DropMenu
        top={menuOpen ? menuTop : null}
        onClose={() => setMenuOpen(false)}
        items={[
          ...(skippable
            ? [
                {
                  icon: SkipForward,
                  title: 'Skip exercise',
                  detail: skippable.name,
                  onPress: () => confirmSkip(session, skippable, showDone),
                },
              ]
            : []),
          // Nothing to keep, or nothing left: no early finish.
          ...(done.length > 0 && left.length > 0 && !over
            ? [
                {
                  icon: Check,
                  title: 'Finish session',
                  detail: `Keep the ${done.length} ${done.length === 1 ? 'exercise' : 'exercises'} done`,
                  onPress: () => finishSession(session, showDone),
                },
              ]
            : []),
          ...(session.workoutId
            ? [{ icon: Trash2, title: 'Delete log', danger: true, onPress: () => confirmDelete(session) }]
            : []),
        ]}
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
      : done.length < items.length
        ? 'Session done'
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

type UpNowProps = { item: SessionItem; underWay: boolean; timing: boolean; logged: boolean; onRemove: () => void; children: React.ReactNode };

function UpNow({ item, underWay, timing, logged, onRemove, children }: UpNowProps) {
  const more = useRef<ComponentRef<typeof View>>(null);
  const [menuTop, setMenuTop] = useState<number | null>(null);
  // Only what the athlete added can go, and not while its timer runs.
  const removable = item.added && !timing && !logged;
  const effort = item.effort ? `${item.effort.scale === 'feel' ? effortTitles.feel : item.effort.scale} ${formatEffort(item.effort.scale, item.effort.value)}` : null;
  const detail = [itemDetail(item), effort].filter(Boolean).join(', ');
  return (
    <FilmCard style={styles.upNow}>
      <View style={styles.cardHeader}>
        <AppText variant="label" color="textSecondary">
          {logged ? 'Done' : timing ? 'Timer running' : underWay ? 'Up now' : 'First up'}
        </AppText>
        {removable ? (
          <View ref={more} collapsable={false} style={styles.more}>
            <IconButton
              icon={Ellipsis}
              label={`Options for ${item.name}`}
              variant="plain"
              onPress={() => more.current?.measureInWindow((_x, y, _width, height) => setMenuTop(y + height))}
            />
          </View>
        ) : null}
      </View>
      <View style={styles.nameRow}>
        <AppText variant="hero" accessibilityRole="header" style={styles.flex}>
          {item.name}
        </AppText>
        <CategoryPhoto category={item.category} width={116} height={76} />
      </View>
      <Figures figures={itemFigures(item)} style={styles.figures} />
      {detail ? <AppText variant="label">{detail}</AppText> : null}
      {item.note ? (
        <AppText variant="bodySm" color="textSecondary">
          {item.note}
        </AppText>
      ) : null}
      {children}
      {removable ? (
        <DropMenu
          top={menuTop}
          onClose={() => setMenuTop(null)}
          items={[{ icon: Trash2, title: 'Remove exercise', danger: true, onPress: onRemove }]}
        />
      ) : null}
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

/** An exercise no longer to do: logged, or skipped. */
function DoneRow({ item, onPress }: { item: SessionItem; onPress: () => void }) {
  const film = useFilm();
  const { colors } = useTheme();
  const skipped = item.state === 'skipped';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${skipped ? 'skipped' : item.state === 'partial' ? 'done with failed sets' : 'done'}`}
      accessibilityHint={skipped ? 'Opens the log' : 'Edits the log'}
      onPress={onPress}
      style={styles.doneRow}>
      <View style={[styles.check, { backgroundColor: skipped ? film.off : film.prints[item.category] }]}>
        {skipped ? (
          <SkipForward size={size.icon.sm} strokeWidth={2.4} color={colors.textPrimary} />
        ) : (
          <Check size={size.icon.sm} strokeWidth={3} color={printInk(item.category)} />
        )}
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

type MenuItem = Pick<MenuRowProps, 'icon' | 'title' | 'detail' | 'danger' | 'onPress'>;

/** The menu of a "…" button, dropped at `top` under it. Null when closed. */
function DropMenu({ top, items, onClose }: { top: number | null; items: MenuItem[]; onClose: () => void }) {
  const { colors } = useTheme();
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
  // Kept while the menu fades out.
  const [lastTop, setLastTop] = useState(0);
  if (top != null && top !== lastTop) setLastTop(top);
  return (
    <Modal visible={top != null} transparent animationType="fade" onRequestClose={onClose} onDismiss={run}>
      <Pressable accessibilityLabel="Close menu" onPress={onClose} style={[styles.scrim, { backgroundColor: colors.scrim }]} />
      <View style={[styles.menu, { top: lastTop, backgroundColor: colors.card, boxShadow: `0 14px 44px ${colors.shadow}` }]}>
        {items.map((item, index) => (
          <MenuRow key={item.title} {...item} line={index > 0} onPress={() => choose(item.onPress)} />
        ))}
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
  cardHeader: { minHeight: size.icon.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // The icon ends at the edge of the content; its touch area reaches over the padding.
  more: { margin: (size.icon.lg - touch.min) / 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  figures: { marginTop: space[2], marginBottom: space[1], paddingRight: space[5] },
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
