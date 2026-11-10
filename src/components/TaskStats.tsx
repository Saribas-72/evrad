import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { seriesInstances, subtaskStats, type Task } from '@/db/repo';
import { diffDays, formatRelative, fromKey, localDayOfIso, MONTHS_SHORT } from '@/lib/dates';
import { useLive, useToday } from '@/lib/hooks';
import { computeSeriesStats, type Occurrence } from '@/lib/taskStats';
import { useTheme } from '@/theme/settings';
import { radius, space } from '@/theme/tokens';
import { Txt } from './ui';

const HISTORY = 28;

const short = (key: string) => {
  const d = fromKey(key);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
};

const STATUS_LABEL: Record<Occurrence['status'], string> = {
  done: 'Tamamlandı',
  late: 'Geç tamamlandı',
  missed: 'Kaçırıldı',
  pending: 'Bekliyor',
};

/** Görev ayrıntısındaki istatistik kartı. Tekrarlı görevde seri geçmişi, tek seferlikte kısa özet. */
export function TaskStats({ task }: { task: Task }) {
  if (task.series_id && task.recurrence) return <SeriesCard task={task} />;
  return <SingleInfo task={task} />;
}

function SeriesCard({ task }: { task: Task }) {
  const c = useTheme();
  const today = useToday();
  const instances = useLive(() => seriesInstances(task.series_id!), [task.series_id], [] as Task[]);
  const s = computeSeriesStats(instances, task.recurrence!, today);
  const [picked, setPicked] = useState<Occurrence | null>(null);
  const subs = subtaskStats(instances, today);

  if (!instances.length) return null;

  const history = s.occurrences.slice(-HISTORY);
  const cells: (Occurrence | null)[] = [...Array<null>(HISTORY - history.length).fill(null), ...history];

  const caption = picked
    ? `${short(picked.date)} · ${STATUS_LABEL[picked.status]}${
        picked.status === 'late' && picked.completedOn ? ` (${short(picked.completedOn)})` : ''
      }`
    : s.lastBreak
      ? `Son kesilme ${short(s.lastBreak)} · ${formatRelative(s.lastBreak, today).toLowerCase()}`
      : s.firstDate && s.done + s.late > 0
        ? `${short(s.firstDate)} tarihinden beri hiç kesilmedi`
        : 'Henüz tamamlanan tekrar yok';

  return (
    <View
      style={{
        marginHorizontal: space[4],
        marginTop: space[5],
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: radius.lg,
        backgroundColor: c.surface,
      }}
    >
      <View style={{ flexDirection: 'row' }}>
        <Metric
          label="Devam serisi"
          value={String(s.current)}
          accent={s.current > 0}
          hint={s.currentSince ? `${short(s.currentSince)}'den beri` : 'şu an seri yok'}
        />
        <View style={{ width: 1, backgroundColor: c.border }} />
        <Metric
          label="En uzun"
          value={String(s.best)}
          hint={s.bestRange ? (s.bestRange[0] === s.bestRange[1] ? short(s.bestRange[0]) : `${short(s.bestRange[0])} – ${short(s.bestRange[1])}`) : '—'}
        />
        <View style={{ width: 1, backgroundColor: c.border }} />
        <Metric
          label="Başarı"
          value={s.rate === null ? '—' : `%${Math.round(s.rate * 100)}`}
          hint={`${s.done + s.late}/${s.done + s.late + s.missed}`}
        />
      </View>

      <View style={{ height: 1, backgroundColor: c.border }} />

      <View style={{ padding: space[5], gap: space[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Txt variant="label" tone="muted" style={{ flex: 1 }}>
            Son {HISTORY} tekrar
          </Txt>
          <Txt variant="mono" tone="faint">
            {s.missed} kaçırıldı{s.late ? ` · ${s.late} geç` : ''}
          </Txt>
        </View>
        {/* 2 satır x 14 kare; baştaki boş hücreler serinin henüz başlamadığı dönem */}
        {[0, 1].map((row) => (
          <View key={row} style={{ flexDirection: 'row', gap: 4 }}>
            {cells.slice(row * 14, row * 14 + 14).map((o, i) => {
              if (!o) return <View key={`p${i}`} style={{ flex: 1, aspectRatio: 1 }} />;
              const sel = picked?.date === o.date;
              return (
                <Pressable
                  key={o.date}
                  onPress={() => setPicked(sel ? null : o)}
                  hitSlop={2}
                  style={{
                    flex: 1,
                    aspectRatio: 1,
                    borderRadius: 3,
                    overflow: 'hidden',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor:
                      o.status === 'done' ? c.accent : o.status === 'late' ? c.accentSoft : 'transparent',
                    borderWidth: o.status === 'done' ? 0 : 1,
                    borderColor:
                      o.status === 'late' ? c.accent : o.status === 'missed' ? c.textFaint : c.borderStrong,
                    borderStyle: o.status === 'pending' ? 'dashed' : 'solid',
                    opacity: picked && !sel ? 0.45 : 1,
                  }}
                >
                  {o.status === 'missed' ? (
                    <View
                      style={{ width: 1, height: '140%', backgroundColor: c.textFaint, transform: [{ rotate: '45deg' }] }}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
        <Txt variant="caption" tone={picked ? 'default' : 'muted'}>
          {caption}
        </Txt>
        <View style={{ flexDirection: 'row', gap: space[4], flexWrap: 'wrap' }}>
          <Legend kind="done" label="Yapıldı" />
          <Legend kind="late" label="Geç" />
          <Legend kind="missed" label="Kaçırıldı" />
          <Legend kind="pending" label="Bekliyor" />
        </View>
      </View>

      {subs.length > 0 && (
        <>
          <View style={{ height: 1, backgroundColor: c.border }} />
          <View style={{ padding: space[5], gap: space[3] }}>
            <Txt variant="label" tone="muted">
              Alt görevler
            </Txt>
            {subs.map((x) => (
              <SubtaskBar key={x.title} title={x.title} done={x.done} total={x.total} />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function SubtaskBar({ title, done, total }: { title: string; done: number; total: number }) {
  const c = useTheme();
  const rate = total ? done / total : 0;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <Txt numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>
          {title}
        </Txt>
        <Txt variant="mono" tone="faint">
          {done}/{total} · %{Math.round(rate * 100)}
        </Txt>
      </View>
      <View style={{ height: 3, borderRadius: 2, backgroundColor: c.borderStrong, overflow: 'hidden' }}>
        <View style={{ width: `${rate * 100}%`, height: '100%', backgroundColor: rate === 1 ? c.accent : c.textMuted }} />
      </View>
    </View>
  );
}

function Legend({ kind, label }: { kind: Occurrence['status']; label: string }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 2,
          backgroundColor: kind === 'done' ? c.accent : kind === 'late' ? c.accentSoft : 'transparent',
          borderWidth: kind === 'done' ? 0 : 1,
          borderColor: kind === 'late' ? c.accent : kind === 'missed' ? c.textFaint : c.borderStrong,
          borderStyle: kind === 'pending' ? 'dashed' : 'solid',
        }}
      />
      <Txt variant="caption" tone="faint" style={{ fontSize: 11 }}>
        {label}
      </Txt>
    </View>
  );
}

function Metric({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: boolean }) {
  return (
    <View style={{ flex: 1, padding: space[4], paddingVertical: space[4], gap: 2 }}>
      <Txt variant="caption" tone="faint">
        {label}
      </Txt>
      <Txt variant="mono" tone={accent ? 'accent' : 'default'} style={{ fontSize: 20, letterSpacing: -0.5 }}>
        {value}
      </Txt>
      {hint ? (
        <Txt variant="caption" tone="faint" style={{ fontSize: 11 }} numberOfLines={1}>
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

/** Tek seferlik görev: ne zaman eklendi, ne zaman bitti, ne kadar sürdü */
function SingleInfo({ task }: { task: Task }) {
  const created = localDayOfIso(task.created_at);
  const doneOn = task.completed_at ? localDayOfIso(task.completed_at) : null;
  const today = useToday();
  const parts = [`Eklendi ${short(created)}`];
  if (doneOn) {
    const days = diffDays(doneOn, created);
    parts.push(`Tamamlandı ${short(doneOn)}`);
    parts.push(days === 0 ? 'aynı gün' : `${days} günde`);
    if (task.due_date && doneOn > task.due_date) parts.push(`${diffDays(doneOn, task.due_date)} gün gecikmeli`);
  } else {
    const age = diffDays(today, created);
    if (age > 0) parts.push(`${age} gündür açık`);
    if (task.due_date && task.due_date < today) parts.push(`${diffDays(today, task.due_date)} gün gecikti`);
  }
  return (
    <Txt variant="mono" tone="faint" style={{ paddingHorizontal: space[5], paddingTop: space[3] }}>
      {parts.join(' · ')}
    </Txt>
  );
}
