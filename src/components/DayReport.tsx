import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { getNote, saveNote, sessionsOn, formatDuration, workSeconds, type FocusSession } from '@/db/focus';
import type { Task } from '@/db/repo';
import { useLive } from '@/lib/hooks';
import { useTheme } from '@/theme/settings';
import { font, radius, space } from '@/theme/tokens';
import { SessionList } from './focus';
import { GrowingInput, Txt } from './ui';

const none: FocusSession[] = [];

/** Takvimde seçili günün özeti: görev performansı, çalışma setleri ve gün notu. */
type NoteEvents = {
  /** Not alanı odaklanınca / boyutu değişince: rapor içindeki konumu (y) ve yüksekliği */
  onNoteFocus?: () => void;
  onNoteBlur?: () => void;
  onNoteLayout?: (y: number, height: number) => void;
};

export function DayReport({
  day,
  today,
  tasks,
  ...events
}: { day: string; today: string; tasks: Task[] } & NoteEvents) {
  const c = useTheme();
  const sessions = useLive(() => sessionsOn(day), [day], none);
  const work = sessions.reduce((a, s) => a + workSeconds(s), 0);
  const done = tasks.filter((t) => t.completed_at).length;
  const open = tasks.length - done;
  const past = day < today;

  const taskHint = !tasks.length
    ? 'görev yok'
    : open === 0
      ? 'hepsi tamam'
      : past
        ? `${open} yapılmadı`
        : `${open} açık`;

  return (
    <View style={{ marginHorizontal: space[4], gap: space[3] }}>
      <View
        style={{
          flexDirection: 'row',
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: radius.lg,
          backgroundColor: c.surface,
        }}
      >
        <Metric
          label="Görevler"
          value={tasks.length ? `${done}/${tasks.length}` : '—'}
          hint={taskHint}
          warn={past && open > 0}
        />
        <View style={{ width: 1, backgroundColor: c.border }} />
        <Metric
          label="Çalışma"
          value={sessions.length ? formatDuration(work) : '—'}
          hint={sessions.length ? `${sessions.length} set` : 'set yok'}
        />
      </View>

      {sessions.length > 0 && (
        <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: radius.lg, overflow: 'hidden' }}>
          <SessionList sessions={sessions} />
        </View>
      )}

      <NoteField key={day} day={day} {...events} />
    </View>
  );
}

function Metric({ label, value, hint, warn }: { label: string; value: string; hint: string; warn?: boolean }) {
  return (
    <View style={{ flex: 1, padding: space[4], gap: 2 }}>
      <Txt variant="caption" tone="faint">
        {label}
      </Txt>
      <Txt variant="mono" style={{ fontSize: 20, letterSpacing: -0.5 }}>
        {value}
      </Txt>
      <Txt variant="caption" tone={warn ? 'danger' : 'faint'} style={{ fontSize: 11 }}>
        {hint}
      </Txt>
    </View>
  );
}

/** Gün notu: yazdıkça kısa gecikmeyle, odaktan çıkınca hemen kaydedilir. */
function NoteField({ day, onNoteFocus, onNoteBlur, onNoteLayout }: { day: string } & NoteEvents) {
  const c = useTheme();
  const [text, setText] = useState<string | null>(null);
  const latest = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    getNote(day).then((v) => {
      if (!alive || latest.current !== null) return;
      setText(v);
    });
    return () => {
      alive = false;
      clearTimeout(timer.current);
      // Gün değişirken ya da ekrandan çıkarken bekleyen değişikliği kaybetme
      if (latest.current !== null) saveNote(day, latest.current);
    };
  }, [day]);

  const onChange = (v: string) => {
    setText(v);
    latest.current = v;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveNote(day, v), 700);
  };

  return (
    <View
      onLayout={(e) => onNoteLayout?.(e.nativeEvent.layout.y, e.nativeEvent.layout.height)}
      style={{
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: radius.lg,
        backgroundColor: c.surface,
        paddingHorizontal: space[4],
        paddingTop: space[3],
        paddingBottom: space[2],
      }}
    >
      <Txt variant="caption" tone="faint">
        Gün notu
      </Txt>
      <GrowingInput
        value={text ?? ''}
        editable={text !== null}
        onChangeText={onChange}
        onFocus={onNoteFocus}
        onBlur={() => {
          onNoteBlur?.();
          clearTimeout(timer.current);
          if (latest.current !== null) saveNote(day, latest.current);
        }}
        minHeight={64}
        placeholder="Gün nasıl geçti? Neleri yapamadın, neden?"
        placeholderTextColor={c.textFaint}
        selectionColor={c.accent}
        textAlignVertical="top"
        style={{ color: c.text, fontFamily: font.regular, fontSize: 15, lineHeight: 21, paddingVertical: space[2] }}
      />
    </View>
  );
}
