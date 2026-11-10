import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { addDays, addMonths, fromKey, MONTHS, MONTHS_SHORT, startOfWeek, WEEKDAYS_SHORT_MON } from '@/lib/dates';
import { formatHijri } from '@/lib/hijri';
import { useSettings } from '@/theme/settings';
import { radius, space } from '@/theme/tokens';
import { IconButton, SheetFrame, Txt } from './ui';

const SWIPE = 50; // ay değiştirmek için gereken yatay sürükleme (px)

/** Yatay sürüklemeyle ay değiştirme: sağa sürükle = sonraki ay, sola = önceki ay. Dikey kaydırmaya karışmaz. */
function useMonthSwipe(onStep: (dir: 1 | -1) => void) {
  const step = useRef(onStep);
  useEffect(() => {
    step.current = onStep;
  });
  const [dx] = useState(() => new Animated.Value(0));
  // step.current yalnızca dokunma olaylarında okunur, çizim sırasında değil
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => dx.setValue(g.dx * 0.35),
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > SWIPE) step.current(g.dx > 0 ? 1 : -1);
        Animated.spring(dx, { toValue: 0, useNativeDriver: false, bounciness: 0, speed: 24 }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(dx, { toValue: 0, useNativeDriver: false, bounciness: 0, speed: 24 }).start();
      },
    }),
  );
  return { handlers: responder.panHandlers, dx };
}

export function monthStart(key: string) {
  return key.slice(0, 8) + '01';
}

export function gridRange(month: string) {
  const first = startOfWeek(month);
  return { first, last: addDays(first, 41) };
}

export function MonthGrid({
  month,
  onMonthChange,
  selected,
  onSelect,
  today,
  summary,
  marks,
}: {
  month: string; // YYYY-MM-01
  onMonthChange: (m: string) => void;
  selected: string | null;
  onSelect: (day: string) => void;
  today: string;
  summary?: Record<string, { open: number; done: number }>;
  /** Çalışma seti ya da notu olan günler (sağ üstte küçük işaret) */
  marks?: Set<string>;
}) {
  const { c, showHijri } = useSettings();
  const { first } = gridRange(month);
  const m = fromKey(month);
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  // Son satır tamamen sonraki aya aitse gösterme
  const rows = days.slice(35, 42).every((d) => d.slice(0, 7) !== month.slice(0, 7)) ? 5 : 6;

  const { handlers, dx } = useMonthSwipe((dir) => onMonthChange(addMonths(month, dir)));
  const [picker, setPicker] = useState(false);
  const thisMonth = monthStart(today);

  const midMonth = new Date(m.getFullYear(), m.getMonth(), 15);
  const hijri = formatHijri(midMonth).split(' ').slice(1).join(' ');

  return (
    <View style={{ paddingHorizontal: space[4] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[1], marginBottom: space[3] }}>
        <Pressable
          onPress={() => setPicker(true)}
          accessibilityLabel="Ay ve yıl seç"
          hitSlop={6}
          style={({ pressed }) => ({ flex: 1, gap: 2, opacity: pressed ? 0.6 : 1 })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Txt variant="heading">
              {MONTHS[m.getMonth()]} <Txt variant="heading" tone="faint">{m.getFullYear()}</Txt>
            </Txt>
            <ChevronDown size={14} color={c.textFaint} />
          </View>
          {showHijri ? (
            <Txt variant="caption" tone="faint">
              {hijri}
            </Txt>
          ) : null}
        </Pressable>
        {month !== thisMonth ? (
          <Pressable
            onPress={() => onMonthChange(thisMonth)}
            hitSlop={6}
            style={({ pressed }) => ({
              paddingHorizontal: space[2],
              height: 28,
              justifyContent: 'center',
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: c.borderStrong,
              marginRight: space[1],
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Txt variant="caption" tone="muted">
              Bugün
            </Txt>
          </Pressable>
        ) : null}
        <IconButton label="Önceki ay" onPress={() => onMonthChange(addMonths(month, -1))}>
          <ChevronLeft size={18} color={c.textMuted} />
        </IconButton>
        <IconButton label="Sonraki ay" onPress={() => onMonthChange(addMonths(month, 1))}>
          <ChevronRight size={18} color={c.textMuted} />
        </IconButton>
      </View>

      <Animated.View {...handlers} style={{ transform: [{ translateX: dx }] }}>
      <View style={{ flexDirection: 'row' }}>
          {WEEKDAYS_SHORT_MON.map((w) => (
            <View key={w} style={{ flex: 1, alignItems: 'center', paddingBottom: space[2] }}>
              <Txt variant="caption" tone="faint">
                {w}
              </Txt>
            </View>
          ))}
        </View>
  
        {Array.from({ length: rows }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row' }}>
            {days.slice(r * 7, r * 7 + 7).map((d) => {
              const inMonth = d.slice(0, 7) === month.slice(0, 7);
              const isSel = d === selected;
              const isToday = d === today;
              const s = summary?.[d];
              return (
                <Pressable
                  key={d}
                  onPress={() => onSelect(d)}
                  style={{ flex: 1, alignItems: 'center', paddingVertical: 3 }}
                >
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: radius.sm,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isSel ? c.text : 'transparent',
                      borderWidth: isToday && !isSel ? 1 : 0,
                      borderColor: c.accent,
                    }}
                  >
                    <Txt
                      variant="mono"
                      style={{
                        fontSize: 13,
                        color: isSel ? c.canvas : isToday ? c.accent : inMonth ? c.text : c.textFaint,
                        opacity: inMonth ? 1 : 0.5,
                      }}
                    >
                      {Number(d.slice(8))}
                    </Txt>
                    {marks?.has(d) ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: 5,
                          right: 5,
                          width: 4,
                          height: 4,
                          borderRadius: 1,
                          backgroundColor: isSel ? c.canvas : c.accent,
                          opacity: 0.8,
                        }}
                      />
                    ) : null}
                    {s && (s.open > 0 || s.done > 0) ? (
                      <View
                        style={{
                          position: 'absolute',
                          bottom: 5,
                          width: 4,
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: isSel ? c.canvas : s.open > 0 ? c.textMuted : c.textFaint,
                          opacity: s.open > 0 ? 1 : 0.5,
                        }}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Animated.View>
      <MonthPicker
        visible={picker}
        month={month}
        today={today}
        onClose={() => setPicker(false)}
        onPick={(v) => {
          onMonthChange(v);
          setPicker(false);
        }}
      />
    </View>
  );
}

/** Ay başlığına dokununca: yıl okları ve 12 ay; uzak tarihlere tek dokunuşla gitmek için. */
function MonthPicker({
  visible,
  month,
  today,
  onClose,
  onPick,
}: {
  visible: boolean;
  month: string;
  today: string;
  onClose: () => void;
  onPick: (month: string) => void;
}) {
  const { c } = useSettings();
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  // Her açılışta gösterilen ayın yılından başla
  const [openedFor, setOpenedFor] = useState(month);
  if (visible && openedFor !== month) {
    setOpenedFor(month);
    setYear(Number(month.slice(0, 4)));
  }
  const cur = month.slice(0, 7);
  const now = today.slice(0, 7);
  return (
    <SheetFrame visible={visible} onClose={onClose} width={360} style={{ padding: space[5], paddingBottom: space[6] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space[4] }}>
        <IconButton label="Önceki yıl" onPress={() => setYear((y) => y - 1)}>
          <ChevronLeft size={18} color={c.textMuted} />
        </IconButton>
        <Txt variant="mono" style={{ flex: 1, textAlign: 'center', fontSize: 16 }}>
          {year}
        </Txt>
        <IconButton label="Sonraki yıl" onPress={() => setYear((y) => y + 1)}>
          <ChevronRight size={18} color={c.textMuted} />
        </IconButton>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space[2] }}>
        {MONTHS_SHORT.map((label, i) => {
          const key = `${year}-${String(i + 1).padStart(2, '0')}`;
          const sel = key === cur;
          const isNow = key === now;
          return (
            <View key={key} style={{ width: '33.333%', paddingHorizontal: space[1] }}>
              <Pressable
                onPress={() => onPick(`${key}-01`)}
                style={({ pressed }) => ({
                  height: 44,
                  borderRadius: radius.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: sel ? c.text : pressed ? c.pressed : 'transparent',
                  borderWidth: 1,
                  borderColor: sel ? c.text : isNow ? c.accent : c.border,
                })}
              >
                <Txt variant="label" style={{ color: sel ? c.canvas : isNow ? c.accent : c.text }}>
                  {label}
                </Txt>
              </Pressable>
            </View>
          );
        })}
      </View>
    </SheetFrame>
  );
}
