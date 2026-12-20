import { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Settings2 } from 'lucide-react-native';
import { Column, ScreenHeader, QuickAdd, TaskList, useTagMap } from '@/components/chrome';
import { Empty, IconButton, SectionHeader, Txt } from '@/components/ui';
import { completedOn, completionsByDay, openOn, type Task } from '@/db/repo';
import { formatLong, fromKey } from '@/lib/dates';
import { formatHijri } from '@/lib/hijri';
import { useLive, useToday } from '@/lib/hooks';
import { useLayout } from '@/lib/layout';
import { computeStreak } from '@/lib/stats';
import { useSettings } from '@/theme/settings';
import { font, space } from '@/theme/tokens';
import { AnimatedNumber } from '@/components/AnimatedNumber';

const none: Task[] = [];

export default function TodayScreen() {
  const { c, showHijri } = useSettings();
  const { isWide } = useLayout();
  const today = useToday();
  const tagMap = useTagMap();
  const due = useLive(() => openOn(today), [today], none);
  const done = useLive(() => completedOn(today), [today], none);
  const byDay = useLive(completionsByDay, [], {} as Record<string, number>);
  const streak = computeStreak(byDay, today);

  const openCount = due.length;
  const total = openCount + done.length;

  return (
    <Column>
      <ScreenHeader
        title="Bugün"
        subtitle={
          <Txt variant="caption" tone="muted">
            {formatLong(today)}
            {showHijri ? <Txt variant="caption" tone="faint">{`  ·  ${formatHijri(fromKey(today))}`}</Txt> : null}
          </Txt>
        }
        right={
          isWide ? undefined : (
            <IconButton label="Ayarlar" onPress={() => router.push('/settings')}>
              <Settings2 size={20} color={c.textMuted} strokeWidth={1.75} />
            </IconButton>
          )
        }
      />

      <ScrollView contentContainerStyle={{ paddingBottom: space[8] }} keyboardShouldPersistTaps="handled">
        {/* Günlük özet: tek satır, sayılar mono */}
        <View
          style={{
            marginHorizontal: space[5],
            marginTop: space[4],
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: 12,
            backgroundColor: c.surface,
            overflow: 'hidden',
          }}
        >
          <View style={{ flexDirection: 'row' }}>
            <Stat label="Tamamlanan" value={total ? `${done.length}/${total}` : '0'} />
            <View style={{ width: 1, backgroundColor: c.border }} />
            <Stat
              label="Gün serisi"
              value={String(streak.current)}
              accent={streak.doneToday && streak.current > 0}
              hint={streak.doneToday ? undefined : streak.current > 0 ? 'bugün devam ettir' : 'bugün başlat'}
            />
          </View>
          {/* Günün ne kadarı bitti: kartın alt kenarında ince çizgi */}
          <ProgressLine value={total ? done.length / total : 0} />
        </View>

        <SectionHeader title="Bugün" count={due.length} />
        {due.length ? (
          <TaskList tasks={due} tagMap={tagMap} today={today} showDate={false} />
        ) : (
          <Empty
            title={done.length ? 'Bugünlük iş bitti.' : 'Bugüne ait görev yok.'}
            hint={done.length ? undefined : 'Aşağıdan hızlıca ekleyebilirsin.'}
          />
        )}

        {done.length > 0 && (
          <>
            <SectionHeader title="Tamamlanan" count={done.length} />
            <TaskList tasks={done} tagMap={tagMap} today={today} showDate={false} />
          </>
        )}
      </ScrollView>

      <QuickAdd dueDate={today} placeholder="Bugüne görev ekle" />
    </Column>
  );
}

function ProgressLine({ value }: { value: number }) {
  const { c } = useSettings();
  const progress = useSharedValue(value);
  useEffect(() => {
    progress.set(withTiming(value, { duration: 400, easing: Easing.out(Easing.cubic) }));
  }, [value, progress]);
  const fill = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={{ height: 2, backgroundColor: c.border }}
    >
      <Animated.View style={[{ height: 2, backgroundColor: c.accent }, fill]} />
    </View>
  );
}

function Stat({
  label,
  value,
  hint,
  accent,
  danger,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: boolean;
  danger?: boolean;
}) {
  const { c } = useSettings();
  return (
    <View style={{ flex: 1, paddingVertical: space[4], paddingHorizontal: space[4], gap: 2 }}>
      <Txt variant="caption" tone="faint">
        {label}
      </Txt>
      <AnimatedNumber
        value={value}
        lineHeight={24}
        style={{
          fontFamily: font.mono,
          fontSize: 18,
          letterSpacing: -0.5,
          color: accent ? c.accent : danger ? c.danger : c.text,
        }}
      />
      {hint ? (
        <Txt variant="caption" tone="faint" style={{ fontSize: 11 }}>
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}
