import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  CalendarDays,
  Clock,
  Flag,
  Hash,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react-native';
import { MonthGrid, monthStart } from '@/components/MonthGrid';
import { TaskStats } from '@/components/TaskStats';
import { TimePicker } from '@/components/TimePicker';
import { Button, Checkbox, Divider, GrowingInput, IconButton, OptionSheet, Row, SheetFrame, Txt } from '@/components/ui';
import {
  createTask,
  deleteTask,
  endSeries,
  getTask,
  listTags,
  newSubtask,
  reconcileSubtasks,
  refreshSeriesAfter,
  skipOccurrence,
  updateTask,
  type Subtask,
  type Tag,
  type Task,
} from '@/db/repo';
import { confirm, notify } from '@/lib/dialog';
import { addDays, formatLong, formatRelative, todayKey } from '@/lib/dates';
import { recurrenceLabel, RECURRENCE_OPTIONS, type Recurrence } from '@/lib/recurrence';
import { REMINDER_OPTIONS, reminderLabel } from '@/lib/notifications';
import { useTheme } from '@/theme/settings';
import { font, priorityLabel, radius, space } from '@/theme/tokens';

type Draft = {
  title: string;
  notes: string;
  priority: Task['priority'];
  due_date: string | null;
  due_time: string | null;
  reminder: number | null;
  recurrence: Recurrence | null;
  tag_id: string | null;
  subtasks: Subtask[];
};

const EMPTY: Draft = {
  title: '',
  notes: '',
  priority: 0,
  due_date: null,
  due_time: null,
  reminder: null,
  recurrence: null,
  tag_id: null,
  subtasks: [],
};

type Sheet = null | 'date' | 'time' | 'repeat' | 'reminder' | 'priority' | 'tag' | 'delete';

/**
 * Görev ekleme/düzenleme. Telefonda tam ekran sayfa (app/task/[id].tsx), geniş ekranda sağ panel olarak kullanılır.
 * initialDate: undefined = yeni görevde bugün; null = tarihsiz.
 */
export function TaskEditor({
  id,
  initialDate,
  initialTitle,
  onClose,
  embedded,
}: {
  id: string;
  initialDate?: string | null;
  initialTitle?: string;
  onClose: () => void;
  /** Panel içinde: üst/alt güvenli alan boşluğu eklenmez */
  embedded?: boolean;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const isNew = id === 'new';
  const [original, setOriginal] = useState<Task | null>(null);
  const [d, setD] = useState<Draft>(() => ({
    ...EMPTY,
    title: initialTitle ?? '',
    due_date: initialDate === undefined ? (isNew ? todayKey() : null) : initialDate,
  }));
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Klavye açıldığında, alttaki alanlardan birine yazılıyorsa listeyi sona kaydır ki alan klavyenin üstünde kalsın
  const focusArea = useRef<'top' | 'bottom'>('top');
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      if (focusArea.current === 'bottom') scrollRef.current?.scrollToEnd({ animated: true });
    });
    return () => sub.remove();
  }, []);
  const onBottomFocus = () => {
    focusArea.current = 'bottom';
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
  };
  const onTopFocus = () => {
    focusArea.current = 'top';
  };
  const [tags, setTags] = useState<Tag[]>([]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [newSub, setNewSub] = useState('');
  const [month, setMonth] = useState(monthStart(todayKey()));

  useEffect(() => {
    listTags().then(setTags);
    if (!isNew) {
      getTask(id).then((t) => {
        if (!t) return onClose();
        setOriginal(t);
        setD({
          title: t.title,
          notes: t.notes,
          priority: t.priority,
          due_date: t.due_date,
          due_time: t.due_time,
          reminder: t.reminder,
          recurrence: t.recurrence,
          tag_id: t.tag_id,
          subtasks: t.subtasks,
        });
        if (t.due_date) setMonth(monthStart(t.due_date));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNew, id]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const tag = tags.find((t) => t.id === d.tag_id);
  const today = todayKey();

  const save = async () => {
    const title = d.title.trim();
    if (!title) return onClose();
    const pendingSub = newSub.trim();
    const subtasks = pendingSub ? [...d.subtasks, newSubtask(pendingSub)] : d.subtasks;
    // Sonradan tekrarlı yapılan görev kendi serisini başlatır
    const series_id = d.recurrence && original && !original.series_id ? original.id : undefined;
    const payload = { ...d, title, subtasks, ...(series_id ? { series_id } : {}) };
    const savedId = isNew ? await createTask(payload) : (await updateTask(id, payload), id);
    // Alt görevlerin hepsi bittiyse ana görevi tamamla; tamamlanmış görevde biri açıldıysa yeniden aç
    await reconcileSubtasks(savedId);
    if (payload.recurrence || original?.recurrence) await refreshSeriesAfter(savedId);
    onClose();
  };

  const pickTag = (id: string | null) => {
    const t = tags.find((x) => x.id === id);
    setD((p) => {
      // Etiket şablonundaki alt görevlerden eksik olanları ekle
      const existing = new Set(p.subtasks.map((s) => s.title));
      const extra = (t?.subtasks ?? []).filter((s) => !existing.has(s)).map(newSubtask);
      return { ...p, tag_id: id, subtasks: [...p.subtasks, ...extra] };
    });
  };

  const addSub = () => {
    const title = newSub.trim();
    if (!title) return;
    set('subtasks', [...d.subtasks, newSubtask(title)]);
    setNewSub('');
  };

  const onDelete = () => {
    if (original?.recurrence && !original.completed_at) return setSheet('delete');
    confirm('Görev silinsin mi?', 'Bu işlem geri alınamaz.', 'Sil', { destructive: true }).then(async (ok) => {
      if (!ok) return;
      await deleteTask(id);
      onClose();
    });
  };

  const setTime = (hhmm: string) => setD((p) => ({ ...p, due_time: hhmm, due_date: p.due_date ?? today }));


  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.canvas }} behavior="padding">
      {/* Üst çubuk */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingTop: (embedded ? 0 : insets.top) + space[2],
          paddingHorizontal: space[3],
          paddingBottom: space[2],
          gap: space[1],
        }}
      >
        <IconButton label="Kapat" onPress={onClose}>
          <X size={20} color={c.textMuted} />
        </IconButton>
        <Txt variant="label" tone="muted" style={{ flex: 1, textAlign: 'center' }}>
          {isNew ? 'Yeni görev' : 'Görev'}
        </Txt>
        {!isNew ? (
          <IconButton label="Sil" onPress={onDelete}>
            <Trash2 size={18} color={c.textMuted} />
          </IconButton>
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingBottom: space[6] }}
      >
        <View style={{ paddingHorizontal: space[5], paddingTop: space[2], gap: space[2] }}>
          <GrowingInput
            minHeight={36}
            value={d.title}
            onChangeText={(v) => set('title', v)}
            placeholder="Görev başlığı"
            placeholderTextColor={c.textFaint}
            selectionColor={c.accent}
            autoFocus={isNew && !initialTitle}
            onFocus={onTopFocus}
            style={{ color: c.text, fontFamily: font.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, paddingVertical: 4 }}
          />
          <GrowingInput
            minHeight={29}
            value={d.notes}
            onChangeText={(v) => set('notes', v)}
            placeholder="Açıklama (isteğe bağlı)"
            placeholderTextColor={c.textFaint}
            selectionColor={c.accent}
            onFocus={onTopFocus}
            style={{ color: c.textMuted, fontFamily: font.regular, fontSize: 15, lineHeight: 21, paddingVertical: 4 }}
          />
        </View>

        {original ? <TaskStats task={original} /> : null}

        {/* Özellikler */}
        <View
          style={{
            marginHorizontal: space[4],
            marginTop: space[5],
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: radius.lg,
            backgroundColor: c.surface,
            overflow: 'hidden',
          }}
        >
          <Field
            icon={<CalendarDays size={18} color={c.textMuted} strokeWidth={1.75} />}
            label="Tarih"
            value={d.due_date ? `${formatRelative(d.due_date, today)}` : 'Yok'}
            mono={!!d.due_date}
            onPress={() => setSheet('date')}
          />
          <Divider inset={52} />
          <Field
            icon={<Clock size={18} color={c.textMuted} strokeWidth={1.75} />}
            label="Saat"
            value={d.due_time ?? 'Yok'}
            mono={!!d.due_time}
            onPress={() => setSheet('time')}
            onClear={d.due_time ? () => set('due_time', null) : undefined}
          />
          <Divider inset={52} />
          <Field
            icon={<Repeat size={18} color={c.textMuted} strokeWidth={1.75} />}
            label="Tekrar"
            value={recurrenceLabel(d.recurrence)}
            onPress={() => setSheet('repeat')}
          />
          <Divider inset={52} />
          <Field
            icon={<Bell size={18} color={c.textMuted} strokeWidth={1.75} />}
            label="Hatırlatıcı"
            value={reminderLabel(d.reminder)}
            onPress={() => {
              if (!d.due_date) return notify('Uyarı', 'Hatırlatıcı için önce bir tarih seçmelisin.');
              setSheet('reminder');
            }}
          />
          <Divider inset={52} />
          <Field
            icon={<Flag size={18} color={d.priority === 3 ? c.accent : c.textMuted} strokeWidth={1.75} />}
            label="Öncelik"
            value={priorityLabel[d.priority]}
            onPress={() => setSheet('priority')}
          />
          <Divider inset={52} />
          <Field
            icon={<Hash size={18} color={c.textMuted} strokeWidth={1.75} />}
            label="Etiket"
            value={tag?.name ?? 'Yok'}
            onPress={() => setSheet('tag')}
          />
        </View>

        {/* Alt görevler */}
        <View style={{ paddingHorizontal: space[5], paddingTop: space[6], paddingBottom: space[2], flexDirection: 'row', gap: space[2] }}>
          <Txt variant="label" tone="muted">
            Alt görevler
          </Txt>
          {d.subtasks.length > 0 && (
            <Txt variant="mono" tone="faint">
              {d.subtasks.filter((s) => s.done).length}/{d.subtasks.length}
            </Txt>
          )}
        </View>
        {d.subtasks.map((s) => (
          <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[5], minHeight: 44, gap: space[3] }}>
            <Checkbox
              size={18}
              checked={s.done}
              onPress={() => set('subtasks', d.subtasks.map((x) => (x.id === s.id ? { ...x, done: !x.done, auto: undefined } : x)))}
            />
            <TextInput
              value={s.title}
              onChangeText={(v) => set('subtasks', d.subtasks.map((x) => (x.id === s.id ? { ...x, title: v } : x)))}
              onFocus={onBottomFocus}
              selectionColor={c.accent}
              style={{
                flex: 1,
                color: s.done ? c.textFaint : c.text,
                textDecorationLine: s.done ? 'line-through' : 'none',
                fontFamily: font.regular,
                fontSize: 15,
                paddingVertical: 8,
              }}
            />
            <IconButton label="Alt görevi sil" onPress={() => set('subtasks', d.subtasks.filter((x) => x.id !== s.id))}>
              <X size={14} color={c.textFaint} />
            </IconButton>
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[5], minHeight: 44, gap: space[3] }}>
          <Plus size={18} color={c.textFaint} />
          <TextInput
            value={newSub}
            onChangeText={setNewSub}
            onSubmitEditing={() => {
              addSub();
              setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
            }}
            onFocus={onBottomFocus}
            submitBehavior="submit"
            placeholder="Alt görev ekle"
            placeholderTextColor={c.textFaint}
            selectionColor={c.accent}
            returnKeyType="done"
            style={{ flex: 1, color: c.text, fontFamily: font.regular, fontSize: 15, paddingVertical: 8 }}
          />
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: (embedded ? 0 : insets.bottom) + space[3], borderTopWidth: 1, borderColor: c.border }}>
        <Button label={isNew ? 'Ekle' : 'Kaydet'} onPress={save} disabled={!d.title.trim()} />
      </View>

      {/* Tarih seçici */}
      <SheetFrame
        visible={sheet === 'date'}
        onClose={() => setSheet(null)}
        style={{ paddingTop: space[5], paddingBottom: insets.bottom + space[4] }}
      >
          <View style={{ flexDirection: 'row', gap: space[2], paddingHorizontal: space[5], marginBottom: space[4] }}>
            {[
              { label: 'Bugün', v: today },
              { label: 'Yarın', v: addDays(today, 1) },
              { label: 'Gelecek hafta', v: addDays(today, 7) },
              { label: 'Tarihsiz', v: null },
            ].map((o) => (
              <Chip
                key={o.label}
                label={o.label}
                active={d.due_date === o.v}
                onPress={() => {
                  setD((p) => ({ ...p, due_date: o.v, reminder: o.v ? p.reminder : null }));
                  setSheet(null);
                }}
              />
            ))}
          </View>
          <MonthGrid
            month={month}
            onMonthChange={setMonth}
            selected={d.due_date}
            onSelect={(v) => {
              set('due_date', v);
              setSheet(null);
            }}
            today={today}
          />
          {d.due_date ? (
            <Txt variant="caption" tone="faint" style={{ textAlign: 'center', marginTop: space[3] }}>
              {formatLong(d.due_date)}
            </Txt>
          ) : null}
      </SheetFrame>

      {sheet === 'time' && (
        <TimePicker
          value={d.due_time ?? '09:00'}
          onClose={() => setSheet(null)}
          onChange={(v) => {
            setTime(v);
            setSheet(null);
          }}
        />
      )}

      <OptionSheet
        visible={sheet === 'repeat'}
        title="Tekrar"
        options={RECURRENCE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
        selected={d.recurrence}
        onSelect={(v) => setD((p) => ({ ...p, recurrence: v, due_date: v && !p.due_date ? today : p.due_date }))}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'reminder'}
        title="Hatırlatıcı"
        message={d.due_time ? undefined : 'Saat seçilmediyse görev günü 09:00 esas alınır.'}
        options={REMINDER_OPTIONS}
        selected={d.reminder}
        onSelect={(v) => set('reminder', v)}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'priority'}
        title="Öncelik"
        options={([3, 2, 1, 0] as const).map((p) => ({ value: p, label: priorityLabel[p] }))}
        selected={d.priority}
        onSelect={(v) => set('priority', v)}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'tag'}
        title="Etiket"
        message={tags.length ? 'Etiket seçince kayıtlı alt görevleri de eklenir.' : 'Henüz kaydedilmiş etiket yok. Ayarlar › Etiketler bölümünden ekleyebilirsin.'}
        options={[{ value: null as string | null, label: 'Yok' }, ...tags.map((t) => ({ value: t.id as string | null, label: t.name, hint: t.subtasks.length ? `${t.subtasks.length} alt görev` : undefined }))]}
        selected={d.tag_id}
        onSelect={pickTag}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'delete'}
        title="Tekrarlı görevi sil"
        message="Bu görev tekrarlayan bir serinin parçası. İşlem hangi görevlere uygulansın?"
        options={[
          { value: 'one', label: 'Yalnızca bu', hint: 'Bu tekrarı atla, seri devam etsin' },
          { value: 'all', label: 'Tüm seri', hint: 'Bu gün ve sonrası silinir, geçmiş kayıtlar kalır', destructive: true },
        ]}
        onSelect={async (v) => {
          if (!original) return;
          if (v === 'one') await skipOccurrence(original);
          else await endSeries(original);
          onClose();
        }}
        onClose={() => setSheet(null)}
      />
    </KeyboardAvoidingView>
  );
}

function Field({
  icon,
  label,
  value,
  mono,
  onPress,
  onClear,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  mono?: boolean;
  onPress: () => void;
  onClear?: () => void;
}) {
  const c = useTheme();
  return (
    <Row onPress={onPress} style={{ gap: space[4], minHeight: 52 }}>
      {icon}
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Txt variant={mono ? 'mono' : 'body'} tone={value === 'Yok' || value === 'Tekrarlanmaz' ? 'faint' : 'muted'} style={mono ? { fontSize: 13 } : { fontSize: 14 }}>
        {value}
      </Txt>
      {onClear ? (
        <Pressable onPress={onClear} hitSlop={10}>
          <X size={14} color={c.textFaint} />
        </Pressable>
      ) : null}
    </Row>
  );
}

/** Web'de yerel saat seçici olmadığı için basit bir SS:DD alanı */
function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        paddingHorizontal: space[3],
        height: 32,
        justifyContent: 'center',
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: active ? c.text : c.borderStrong,
        backgroundColor: pressed ? c.pressed : 'transparent',
      })}
    >
      <Txt variant="label" tone={active ? 'default' : 'muted'} style={{ fontSize: 12 }}>
        {label}
      </Txt>
    </Pressable>
  );
}
