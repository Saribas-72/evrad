import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  atTime,
  deleteSession,
  formatDuration,
  getTimer,
  hhmm,
  updateSession,
  workSeconds,
  type FocusSession,
  type Timer,
} from '@/db/focus';
import { confirm } from '@/lib/dialog';
import { addDays } from '@/lib/dates';
import { useLive } from '@/lib/hooks';
import { useTheme } from '@/theme/settings';
import { font, radius, space } from '@/theme/tokens';
import { TimePicker } from './TimePicker';
import { Button, Divider, Row, SheetFrame, Txt } from './ui';

/** Çalışan sayaç; çalışırken saniyede bir yeniden çizilir. */
export function useTimer(): { timer: Timer | null; now: number } {
  const timer = useLive(getTimer, [], null as Timer | null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = timer ? setInterval(tick, 1000) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [timer]);
  return { timer, now };
}

/** Bir günün çalışma setleri; dokununca saatleri düzeltilebilir. */
export function SessionList({ sessions }: { sessions: FocusSession[] }) {
  const [editing, setEditing] = useState<FocusSession | null>(null);
  return (
    <View>
      {sessions.map((s, i) => (
        <SessionRow key={s.id} index={i + 1} session={s} onPress={() => setEditing(s)} />
      ))}
      {editing && <SessionSheet session={editing} onClose={() => setEditing(null)} />}
    </View>
  );
}

function SessionRow({ session, index, onPress }: { session: FocusSession; index: number; onPress: () => void }) {
  return (
    <Row onPress={onPress} style={{ paddingHorizontal: space[5], gap: space[3] }}>
      <Txt variant="mono" tone="faint" style={{ width: 20 }}>
        {index}
      </Txt>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="mono" style={{ fontSize: 13 }}>
          {hhmm(session.started_at)}–{hhmm(session.ended_at)}
        </Txt>
        {session.note ? (
          <Txt variant="caption" tone="muted" numberOfLines={2}>
            {session.note}
          </Txt>
        ) : null}
      </View>
      {session.break_sec >= 60 ? (
        <Txt variant="mono" tone="faint">
          {formatDuration(session.break_sec)} mola
        </Txt>
      ) : null}
      <Txt variant="mono" style={{ fontSize: 13, minWidth: 64, textAlign: 'right' }}>
        {formatDuration(workSeconds(session))}
      </Txt>
    </Row>
  );
}

/** Seti düzenleme penceresi. justFinished: set az önce bitirildi, öncelik not yazmakta. */
export function SessionSheet({
  session,
  onClose,
  justFinished,
}: {
  session: FocusSession;
  onClose: () => void;
  justFinished?: boolean;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [start, setStart] = useState(hhmm(session.started_at));
  const [end, setEnd] = useState(hhmm(session.ended_at));
  const [breakMin, setBreakMin] = useState(String(Math.round(session.break_sec / 60)));
  const [picker, setPicker] = useState<null | 'start' | 'end'>(null);
  const [note, setNote] = useState(session.note ?? '');

  // Saatlere dokunulmadıysa kayıttaki saniyeli zamanları koru (dakikaya yuvarlanıp bozulmasın)
  const timesEdited = start !== hhmm(session.started_at) || end !== hhmm(session.ended_at);
  const started_at = timesEdited ? atTime(session.day, start) : session.started_at;
  // Bitiş başlangıçtan önceyse gece yarısını geçmiş demektir
  const ended_at = !timesEdited
    ? session.ended_at
    : end < start
      ? atTime(addDays(session.day, 1), end)
      : atTime(session.day, end);
  const break_sec = (Number(breakMin.replace(/\D/g, '')) || 0) * 60;
  const span = (new Date(ended_at).getTime() - new Date(started_at).getTime()) / 1000;
  const problem = span <= 0 ? 'Bitiş, başlangıçtan sonra olmalı' : break_sec >= span ? 'Mola, set süresinden uzun' : null;
  const valid = !problem;
  const work = workSeconds({ started_at, ended_at, break_sec });

  const save = async () => {
    if (!valid) return;
    await updateSession(session.id, { started_at, ended_at, break_sec, note });
    onClose();
  };
  const remove = async () => {
    if (!(await confirm('Set silinsin mi?', 'Bu çalışma seti günün toplamından çıkarılır.', 'Sil', { destructive: true })))
      return;
    await deleteSession(session.id);
    onClose();
  };

  return (
    <SheetFrame visible onClose={onClose} width={380} style={{ paddingBottom: insets.bottom + space[4] }}>
      <View style={{ padding: space[5], paddingBottom: space[3], gap: space[1] }}>
        <Txt variant="heading">{justFinished ? `Set bitti · ${formatDuration(work)}` : 'Çalışma seti'}</Txt>
        <Txt variant="caption" tone="muted">
          {justFinished
            ? 'Bu sette ne yaptın? Kısa bir not bırakabilirsin.'
            : 'Yanlış başlattıysan ya da durdurmayı unuttuysan saatleri düzelt.'}
        </Txt>
      </View>
      <View style={{ paddingHorizontal: space[5], paddingBottom: space[4] }}>
        <TextInput
          value={note}
          onChangeText={setNote}
          autoFocus={justFinished}
          multiline
          placeholder="Not: ör. Fizik 3. ünite, 40 soru"
          placeholderTextColor={c.textFaint}
          selectionColor={c.accent}
          textAlignVertical="top"
          style={{
            minHeight: 64,
            color: c.text,
            fontFamily: font.regular,
            fontSize: 15,
            lineHeight: 21,
            padding: space[3],
            borderWidth: 1,
            borderColor: c.borderStrong,
            borderRadius: radius.md,
          }}
        />
      </View>
      <Divider />
      <TimeRow label="Başlangıç" value={start} onPress={() => setPicker('start')} />
      <Divider inset={space[5]} />
      <TimeRow label="Bitiş" value={end < start ? `${end} +1 gün` : end} onPress={() => setPicker('end')} />
      <Divider inset={space[5]} />
      <Row style={{ paddingHorizontal: space[5] }}>
        <Txt style={{ flex: 1 }}>Mola</Txt>
        <TextInput
          value={breakMin}
          onChangeText={setBreakMin}
          keyboardType="number-pad"
          selectTextOnFocus
          selectionColor={c.accent}
          style={{
            width: 56,
            textAlign: 'right',
            color: c.text,
            fontFamily: font.mono,
            fontSize: 14,
            paddingVertical: space[2],
            paddingHorizontal: space[2],
            borderWidth: 1,
            borderColor: c.borderStrong,
            borderRadius: radius.sm,
          }}
        />
        <Txt variant="mono" tone="faint" style={{ marginLeft: space[2] }}>
          dk
        </Txt>
      </Row>
      <Divider />
      <View style={{ paddingHorizontal: space[5], paddingVertical: space[4], flexDirection: 'row', alignItems: 'center' }}>
        <Txt variant="caption" tone="faint" style={{ flex: 1 }}>
          Çalışma süresi
        </Txt>
        <Txt variant="mono" tone={valid ? 'default' : 'danger'} style={{ fontSize: 14 }}>
          {problem ?? formatDuration(work)}
        </Txt>
      </View>
      <View style={{ paddingHorizontal: space[5], gap: space[2] }}>
        <Button label="Kaydet" onPress={save} disabled={!valid} />
        {justFinished ? (
          <Button kind="secondary" label="Not eklemeden geç" onPress={onClose} />
        ) : (
          <Button kind="danger" label="Seti sil" onPress={remove} />
        )}
      </View>

      {picker && (
        <TimePicker
          title={picker === 'start' ? 'Başlangıç' : 'Bitiş'}
          value={picker === 'start' ? start : end}
          onClose={() => setPicker(null)}
          onChange={(v) => (picker === 'start' ? setStart(v) : setEnd(v))}
        />
      )}
    </SheetFrame>
  );
}

function TimeRow({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Row onPress={onPress} style={{ paddingHorizontal: space[5] }}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Pressable
        onPress={onPress}
        style={{
          paddingHorizontal: space[3],
          paddingVertical: space[2],
          borderWidth: 1,
          borderColor: c.borderStrong,
          borderRadius: radius.sm,
        }}
      >
        <Txt variant="mono" style={{ fontSize: 14 }}>
          {value}
        </Txt>
      </Pressable>
    </Row>
  );
}
