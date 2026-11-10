import { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { Column, ScreenHeader, QuickAdd, TaskList, useTagMap } from '@/components/chrome';
import { DayReport } from '@/components/DayReport';
import { focusByDay, noteDays } from '@/db/focus';
import { gridRange, MonthGrid, monthStart } from '@/components/MonthGrid';
import { Divider, Empty, SectionHeader } from '@/components/ui';
import { allOnDay, monthSummary, type Task } from '@/db/repo';
import { formatLong, formatRelative } from '@/lib/dates';
import { useLive, useToday } from '@/lib/hooks';
import { useLayout } from '@/lib/layout';
import { useTheme } from '@/theme/settings';
import { space } from '@/theme/tokens';

const none: Task[] = [];

export default function CalendarScreen() {
  const c = useTheme();
  const { isWide } = useLayout();
  const today = useToday();
  // Gün notu yazılırken klavye alanı kapatmasın: not kutusunun altı görünür alanın altına hizalanır
  const scrollRef = useRef<ScrollViewInstance>(null);
  const note = useRef({ focused: false, reportY: 0, y: 0, h: 0, viewH: 0 });
  const revealNote = () => {
    const n = note.current;
    if (!n.focused || !n.viewH) return;
    const bottom = n.reportY + n.y + n.h + space[4];
    scrollRef.current?.scrollTo({ y: Math.max(0, bottom - n.viewH), animated: true });
  };
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => setTimeout(revealNote, 50));
    return () => sub.remove();
  }, []);
  const tagMap = useTagMap();
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(monthStart(today));
  const { first, last } = gridRange(month);
  const summary = useLive(() => monthSummary(first, last), [first, last], {});
  const items = useLive(() => allOnDay(selected), [selected], none);
  const marks = useLive(
    async () => {
      const [focus, notes] = await Promise.all([focusByDay(first, last), noteDays(first, last)]);
      return new Set([...Object.keys(focus), ...notes]);
    },
    [first, last],
    new Set<string>(),
  );

  const open = items.filter((t) => !t.completed_at);
  const done = items.filter((t) => t.completed_at);
  const rel = formatRelative(selected, today);

  const grid = (
    <MonthGrid
      month={month}
      onMonthChange={setMonth}
      selected={selected}
      onSelect={(d) => {
        setSelected(d);
        if (monthStart(d) !== month) setMonth(monthStart(d));
      }}
      today={today}
      summary={summary}
      marks={marks}
    />
  );
  const dayList = (
    <>
      <SectionHeader
        title={['Bugün', 'Yarın', 'Dün'].includes(rel) ? `${rel} · ${formatLong(selected)}` : formatLong(selected)}
      />
      <View onLayout={(e) => (note.current.reportY = e.nativeEvent.layout.y)}>
        <DayReport
          day={selected}
          today={today}
          tasks={items}
          onNoteFocus={() => {
            note.current.focused = true;
            setTimeout(revealNote, 300);
          }}
          onNoteBlur={() => (note.current.focused = false)}
          onNoteLayout={(y, h) => {
            note.current.y = y;
            note.current.h = h;
            if (note.current.focused) revealNote();
          }}
        />
      </View>
      <SectionHeader title="Görevler" count={items.length} />
      {items.length === 0 ? (
        <Empty title="Bu güne ait görev yok." />
      ) : (
        <TaskList tasks={[...open, ...done]} tagMap={tagMap} today={today} showDate={false} />
      )}
    </>
  );
  const quickAdd = <QuickAdd dueDate={selected} placeholder={`${formatRelative(selected, today)} için görev ekle`} />;

  // Geniş ekran: ay görünümü solda sabit, seçili günün görevleri sağda
  if (isWide) {
    return (
      <Column max={1100}>
        <ScreenHeader title="Takvim" />
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ width: 380, paddingTop: space[4] }}>{grid}</View>
          <View style={{ flex: 1, borderLeftWidth: 1, borderColor: c.border }}>
            <ScrollView contentContainerStyle={{ paddingBottom: space[8] }}>{dayList}</ScrollView>
            {quickAdd}
          </View>
        </View>
      </Column>
    );
  }

  return (
    <Column>
      <ScreenHeader title="Takvim" />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          onLayout={(e) => (note.current.viewH = e.nativeEvent.layout.height)}
          contentContainerStyle={{ paddingBottom: space[8] }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ paddingTop: space[4], paddingBottom: space[4] }}>{grid}</View>
          <Divider />
          {dayList}
        </ScrollView>
        {quickAdd}
      </KeyboardAvoidingView>
    </Column>
  );
}
