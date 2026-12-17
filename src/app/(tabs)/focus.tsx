import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { Pause, Play, Square } from 'lucide-react-native';
import { Column, ScreenHeader } from '@/components/chrome';
import { SessionList, SessionSheet, useTimer } from '@/components/focus';
import { Button, Empty, SectionHeader, Txt } from '@/components/ui';
import {
  breakMsOf,
  cancelTimer,
  elapsedMs,
  finishTimer,
  formatClock,
  formatDuration,
  hadBreak,
  hhmm,
  pauseTimer,
  resumeTimer,
  segmentMs,
  sessionsOn,
  startTimer,
  workSeconds,
  type FocusSession,
} from '@/db/focus';
import { confirm } from '@/lib/dialog';
import { formatLong } from '@/lib/dates';
import { useLive, useToday } from '@/lib/hooks';
import { useTheme } from '@/theme/settings';
import { font, space } from '@/theme/tokens';

const none: FocusSession[] = [];
const HOUR = 3_600_000;
const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

export default function FocusScreen() {
  const c = useTheme();
  const today = useToday();
  const { width } = useWindowDimensions();
  const { timer, now } = useTimer();
  const sessions = useLive(() => sessionsOn(today), [today], none);
  // Bitirilen set: not yazmak için düzenleme penceresi açılır
  const [finishedId, setFinishedId] = useState<string | null>(null);
  const finished = sessions.find((s) => s.id === finishedId);
  const total = sessions.reduce((a, s) => a + workSeconds(s), 0);

  const paused = !!timer?.pausedAt;
  const running = !!timer && !paused;
  const elapsed = timer ? elapsedMs(timer, now) : 0;
  // Büyük saat son moladan bu yana geçen bölümü gösterir; toplam çalışma üstte ayrıca yazılır
  const segment = timer ? segmentMs(timer, now) : 0;
  const showTotal = !!timer && hadBreak(timer);
  const breakTotal = timer ? breakMsOf(timer, now) : 0;

  const label = !timer ? 'HAZIR' : paused ? 'MOLADA' : 'ÇALIŞIYOR';
  const detail = !timer
    ? sessions.length
      ? `bugün ${formatDuration(total)}`
      : 'yeni set'
    : paused
      ? `mola ${formatClock(Math.max(0, now - timer.pausedAt!)).slice(3)}`
      : `başlangıç ${hhmm(new Date(timer.startedAt).toISOString())}`;

  const finish = async () => {
    tap();
    if (timer && elapsedMs(timer) < 60_000) {
      const keep = await confirm('Set çok kısa', 'Bir dakikadan kısa bu set kaydedilsin mi?', 'Kaydet');
      if (!keep) return cancelTimer();
    }
    setFinishedId(await finishTimer());
  };
  const cancel = async () => {
    if (await confirm('Set iptal edilsin mi?', 'Bu set kaydedilmez.', 'İptal et', { destructive: true })) cancelTimer();
  };

  const size = Math.min(280, width - space[8] * 2);

  return (
    <Column>
      <ScreenHeader
        title="Odak"
        subtitle={
          <Txt variant="caption" tone="faint">
            {formatLong(today)}
          </Txt>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: space[8] }}>
        <View style={{ alignItems: 'center', paddingTop: space[8], paddingBottom: space[8] }}>
          <Ring size={size} progress={(segment % HOUR) / HOUR} active={running} dim={paused}>
            <Txt
              variant="caption"
              tone={running ? 'accent' : 'faint'}
              maxFontSizeMultiplier={1.2}
              style={{ fontFamily: font.medium, letterSpacing: 1.2, fontSize: 11 }}
            >
              {label}
            </Txt>
            {showTotal ? (
              <Txt variant="mono" tone="muted" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ marginTop: 6 }}>
                {`toplam ${formatClock(elapsed)}`}
              </Txt>
            ) : null}
            <Txt
              allowFontScaling={false}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                width: '100%',
                textAlign: 'center',
                includeFontPadding: false,
                fontFamily: font.monoMedium,
                fontSize: Math.round(size * 0.16),
                lineHeight: Math.round(size * 0.22),
                letterSpacing: -1,
                color: paused ? c.textMuted : timer ? c.text : c.textFaint,
                fontVariant: ['tabular-nums'],
                marginVertical: space[2],
              }}
            >
              {formatClock(segment)}
            </Txt>
            <Txt variant="mono" tone="faint" numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {detail}
            </Txt>
            {timer && !paused && breakTotal >= 60_000 ? (
              <Txt variant="mono" tone="faint" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ marginTop: 4 }}>
                {formatDuration(breakTotal / 1000)} mola
              </Txt>
            ) : null}
          </Ring>
        </View>

        <View style={{ width: '100%', maxWidth: 360, alignSelf: 'center', paddingHorizontal: space[5], gap: space[3] }}>
          {!timer ? (
            <Button
              label="Başlat"
              icon={<Play size={16} color={c.canvas} />}
              onPress={() => {
                tap();
                startTimer();
              }}
            />
          ) : (
            <View style={{ flexDirection: 'row', gap: space[3] }}>
              <View style={{ flex: 1 }}>
                <Button
                  kind={paused ? 'primary' : 'secondary'}
                  label={paused ? 'Devam et' : 'Mola ver'}
                  icon={paused ? <Play size={16} color={c.canvas} /> : <Pause size={16} color={c.text} />}
                  onPress={() => {
                    tap();
                    if (paused) resumeTimer();
                    else pauseTimer();
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  kind={paused ? 'secondary' : 'primary'}
                  label="Bitir"
                  icon={<Square size={14} color={paused ? c.text : c.canvas} />}
                  onPress={finish}
                />
              </View>
            </View>
          )}
          <View style={{ height: 24, alignItems: 'center', justifyContent: 'center' }}>
            {timer ? (
              <Pressable onPress={cancel} hitSlop={10}>
                <Txt variant="caption" tone="faint">
                  Seti iptal et
                </Txt>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={{ marginTop: space[6], borderTopWidth: 1, borderColor: c.border }}>
          <SectionHeader
            title="Bugün"
            count={sessions.length}
            right={
              sessions.length ? (
                <Txt variant="mono" tone="faint">
                  {formatDuration(total)}
                </Txt>
              ) : undefined
            }
          />
          {sessions.length ? (
            <SessionList sessions={sessions} />
          ) : (
            <Empty
              title="Bugün henüz çalışma seti yok."
              hint="Başlat ile Bitir arası bir set sayılır; molalar süreden düşülür."
            />
          )}
        </View>
      </ScrollView>
      {finished && <SessionSheet session={finished} justFinished onClose={() => setFinishedId(null)} />}
    </Column>
  );
}

/** Sayacın etrafındaki halka: çalışma süresiyle her saatte bir tur dolar. */
function Ring({
  size,
  progress,
  active,
  dim,
  children,
}: {
  size: number;
  progress: number;
  active: boolean;
  dim: boolean;
  children: ReactNode;
}) {
  const c = useTheme();
  const stroke = 3;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const mid = size / 2;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', top: 0, left: 0 }}>
        <Circle cx={mid} cy={mid} r={r} stroke={c.borderStrong} strokeWidth={1} fill="none" />
        {progress > 0 ? (
          <Circle
            cx={mid}
            cy={mid}
            r={r}
            stroke={active ? c.accent : c.textMuted}
            strokeOpacity={dim ? 0.6 : 1}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circ} ${circ}`}
            strokeDashoffset={circ * (1 - progress)}
            transform={`rotate(-90 ${mid} ${mid})`}
          />
        ) : null}
      </Svg>
      <View style={{ width: size * 0.8, alignItems: 'center' }}>{children}</View>
    </View>
  );
}
