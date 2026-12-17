import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Column, ScreenHeader } from '@/components/chrome';
import { Card, SectionHeader, Txt } from '@/components/ui';
import { completionsByDay, countOpen } from '@/db/repo';
import { focusByDay, formatDuration, type FocusDay } from '@/db/focus';
import { addDays, formatLong, fromKey, startOfWeek, WEEKDAYS_SHORT_MON } from '@/lib/dates';
import { useLive, useToday } from '@/lib/hooks';
import { useLayout } from '@/lib/layout';
import { computeStreak } from '@/lib/stats';
import { useTheme } from '@/theme/settings';
import { font, space } from '@/theme/tokens';
import { AnimatedNumber } from '@/components/AnimatedNumber';

const WEEKS = 15;

export default function StatsScreen() {
  const c = useTheme();
  const { isWide } = useLayout();
  const today = useToday();
  const byDay = useLive(completionsByDay, [], {} as Record<string, number>);
  const open = useLive(countOpen, [], 0);
  const streak = computeStreak(byDay, today);

  const weekStart = startOfWeek(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekCounts = week.map((d) => byDay[d] ?? 0);
  const weekTotal = weekCounts.reduce((a, b) => a + b, 0);
  const lastWeekTotal = Array.from({ length: 7 }, (_, i) => byDay[addDays(weekStart, i - 7)] ?? 0).reduce(
    (a, b) => a + b,
    0,
  );
  const max = Math.max(1, ...weekCounts);
  const [picked, setPicked] = useState<string | null>(null);
  const focus = useLive(() => focusByDay(addDays(weekStart, -7), addDays(weekStart, 6)), [weekStart], {} as Record<string, FocusDay>);
  const focusWeek = week.map((d) => focus[d]?.sec ?? 0);
  const focusTotal = focusWeek.reduce((a, b) => a + b, 0);
  const focusLast = Array.from({ length: 7 }, (_, i) => focus[addDays(weekStart, i - 7)]?.sec ?? 0).reduce((a, b) => a + b, 0);
  const focusMax = Math.max(1, ...focusWeek);
  const [focusPicked, setFocusPicked] = useState<string | null>(null);

  const total = Object.values(byDay).reduce((a, b) => a + b, 0);
  const last30 = Array.from({ length: 30 }, (_, i) => byDay[addDays(today, -i)] ?? 0).reduce((a, b) => a + b, 0);

  // Isı haritası: son 15 hafta, sütun = hafta
  const gridStart = addDays(weekStart, -7 * (WEEKS - 1));
  const heatMax = Math.max(1, ...Object.values(byDay));
  const level = (n: number) => (n === 0 ? 0 : Math.ceil((n / heatMax) * 4));
  const levelOpacity = [0, 0.25, 0.5, 0.75, 1];

  const delta = weekTotal - lastWeekTotal;
  const pickedLabel = picked ? `${formatLong(picked)} · ${byDay[picked] ?? 0} görev` : null;

  return (
    <Column max={1100}>
      <ScreenHeader title="İstatistik" />
      <ScrollView contentContainerStyle={{ paddingBottom: space[8] }}>
        <View style={{ flexDirection: 'row', gap: space[3], paddingHorizontal: space[5], paddingTop: space[4] }}>
          <Card style={{ flex: 1, padding: space[5], gap: space[1] }}>
            <Txt variant="caption" tone="faint">
              Gün serisi
            </Txt>
            <AnimatedNumber
              value={streak.current}
              lineHeight={34}
              style={[LARGE, { color: streak.doneToday && streak.current ? c.accent : c.text }]}
            />
            <Txt variant="caption" tone="muted">
              {streak.doneToday
                ? 'Bugün tamam.'
                : streak.current
                  ? 'Bugün bir görev tamamla.'
                  : 'Bugün bir görev tamamla, seri başlasın.'}
            </Txt>
          </Card>
          <Card style={{ flex: 1, padding: space[5], gap: space[1] }}>
            <Txt variant="caption" tone="faint">
              En uzun seri
            </Txt>
            <AnimatedNumber value={streak.best} lineHeight={34} style={[LARGE, { color: c.text }]} />
            <Txt variant="caption" tone="muted">
              gün
            </Txt>
          </Card>
        </View>

        <View style={{ flexDirection: isWide ? 'row' : 'column', alignItems: 'flex-start' }}>
          <View style={{ flex: 1, width: '100%' }}>
        <SectionHeader
          title="Bu hafta"
          right={
            <Txt variant="mono" tone="faint">
              {weekTotal} tamamlandı{lastWeekTotal || weekTotal ? ` · ${delta >= 0 ? '+' : ''}${delta} geçen haftaya göre` : ''}
            </Txt>
          }
        />
        <Card style={{ marginHorizontal: space[5], padding: space[5] }}>
          <Txt variant="caption" tone="muted" style={{ minHeight: 16 }}>
            {pickedLabel ?? 'Ayrıntı için bir güne dokun'}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: space[2], marginTop: space[3] }}>
            {week.map((d, i) => {
              const n = weekCounts[i];
              const isToday = d === today;
              const future = d > today;
              const sel = picked === d;
              return (
                <Pressable
                  key={d}
                  onPress={() => setPicked(sel ? null : d)}
                  style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' }}
                >
                  <View
                    style={{
                      width: '62%',
                      height: n ? Math.max(4, (n / max) * 100) : 2,
                      borderTopLeftRadius: 4,
                      borderTopRightRadius: 4,
                      backgroundColor: n ? (isToday ? c.accent : c.textMuted) : c.borderStrong,
                      opacity: future ? 0.3 : sel || !picked ? 1 : 0.45,
                    }}
                  />
                </Pressable>
              );
            })}
          </View>
          <View style={{ height: 1, backgroundColor: c.border }} />
          <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[2] }}>
            {week.map((d, i) => (
              <View key={d} style={{ flex: 1, alignItems: 'center' }}>
                <Txt variant="caption" tone={d === today ? 'default' : 'faint'} style={{ fontSize: 11 }}>
                  {WEEKDAYS_SHORT_MON[i]}
                </Txt>
              </View>
            ))}
          </View>
        </Card>

        <SectionHeader
          title="Çalışma"
          right={
            <Txt variant="mono" tone="faint">
              {formatDuration(focusTotal)}
              {focusLast || focusTotal ? ` · geçen hafta ${formatDuration(focusLast)}` : ''}
            </Txt>
          }
        />
        <Card style={{ marginHorizontal: space[5], padding: space[5] }}>
          <Txt variant="caption" tone="muted" style={{ minHeight: 16 }}>
            {focusPicked
              ? `${formatLong(focusPicked)} · ${formatDuration(focus[focusPicked]?.sec ?? 0)} · ${focus[focusPicked]?.count ?? 0} set`
              : 'Ayrıntı için bir güne dokun'}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: space[2], marginTop: space[3] }}>
            {week.map((d, i) => {
              const n = focusWeek[i];
              const sel = focusPicked === d;
              return (
                <Pressable
                  key={d}
                  onPress={() => setFocusPicked(sel ? null : d)}
                  style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' }}
                >
                  <View
                    style={{
                      width: '62%',
                      height: n ? Math.max(4, (n / focusMax) * 100) : 2,
                      borderTopLeftRadius: 4,
                      borderTopRightRadius: 4,
                      backgroundColor: n ? (d === today ? c.accent : c.textMuted) : c.borderStrong,
                      opacity: d > today ? 0.3 : sel || !focusPicked ? 1 : 0.45,
                    }}
                  />
                </Pressable>
              );
            })}
          </View>
          <View style={{ height: 1, backgroundColor: c.border }} />
          <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[2] }}>
            {week.map((d, i) => (
              <View key={d} style={{ flex: 1, alignItems: 'center' }}>
                <Txt variant="caption" tone={d === today ? 'default' : 'faint'} style={{ fontSize: 11 }}>
                  {WEEKDAYS_SHORT_MON[i]}
                </Txt>
              </View>
            ))}
          </View>
        </Card>

          </View>
          <View style={{ flex: 1, width: '100%' }}>
        <SectionHeader title="Genel" />
        <Card style={{ marginHorizontal: space[5], flexDirection: 'row' }}>
          <Metric label="Toplam" value={total} />
          <View style={{ width: 1, backgroundColor: c.border }} />
          <Metric label="Son 30 gün" value={last30} />
          <View style={{ width: 1, backgroundColor: c.border }} />
          <Metric label="Bekleyen" value={open} />
        </Card>

        <SectionHeader title={`Son ${WEEKS} hafta`} />
        <Card style={{ marginHorizontal: space[5], padding: space[5] }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {Array.from({ length: WEEKS }, (_, w) => (
              <View key={w} style={{ flex: 1, gap: 4 }}>
                {Array.from({ length: 7 }, (_, d) => {
                  const day = addDays(gridStart, w * 7 + d);
                  const n = byDay[day] ?? 0;
                  const lv = level(n);
                  return (
                    <Pressable
                      key={d}
                      onPress={() => day <= today && setPicked(day)}
                      style={{
                        aspectRatio: 1,
                        borderRadius: 3,
                        backgroundColor: lv ? c.accent : c.pressed,
                        opacity: day > today ? 0.2 : lv ? levelOpacity[lv] : 1,
                        borderWidth: lv ? 0 : 1,
                        borderColor: c.border,
                      }}
                    />
                  );
                })}
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: space[4] }}>
            <Txt variant="caption" tone="faint" style={{ flex: 1, fontSize: 11 }}>
              {formatShort(gridStart)} – bugün
            </Txt>
            <Txt variant="caption" tone="faint" style={{ fontSize: 11 }}>
              Az
            </Txt>
            {levelOpacity.map((o, i) => (
              <View
                key={i}
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  backgroundColor: i ? c.accent : c.pressed,
                  opacity: i ? o : 1,
                  borderWidth: i ? 0 : 1,
                  borderColor: c.border,
                }}
              />
            ))}
            <Txt variant="caption" tone="faint" style={{ fontSize: 11 }}>
              Çok
            </Txt>
          </View>
        </Card>
          </View>
        </View>
      </ScrollView>
    </Column>
  );
}

function formatShort(key: string) {
  const d = fromKey(key);
  return `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const LARGE = { fontFamily: font.monoMedium, fontSize: 28, letterSpacing: -1 };

function Metric({ label, value }: { label: string; value: number }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, padding: space[5], gap: 2 }}>
      <Txt variant="caption" tone="faint">
        {label}
      </Txt>
      <AnimatedNumber
        value={value}
        lineHeight={24}
        style={{ fontFamily: font.mono, fontSize: 18, letterSpacing: -0.2, color: c.text }}
      />
    </View>
  );
}
