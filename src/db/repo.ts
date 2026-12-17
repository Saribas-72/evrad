import { randomUUID } from 'expo-crypto';
import { db } from './db';
import { addDays, localDayOfIso, nowIso, todayKey } from '@/lib/dates';
import { nextOccurrence, type Recurrence } from '@/lib/recurrence';

/** auto: ana görev tamamlanırken kendiliğinden işaretlendi (geri alınınca eski haline döner) */
export type Subtask = { id: string; title: string; done: boolean; auto?: boolean };

export type Task = {
  id: string;
  title: string;
  notes: string;
  priority: 0 | 1 | 2 | 3;
  due_date: string | null;
  due_time: string | null;
  /** Hatırlatıcı: vadeden kaç dakika önce. null = yok */
  reminder: number | null;
  recurrence: Recurrence | null;
  tag_id: string | null;
  next_id: string | null;
  /** Tekrarlı görevin bütün tekrarlarında ortak kimlik */
  series_id: string | null;
  subtasks: Subtask[];
  completed_at: string | null;
  position: number;
  created_at: string;
  updated_at: string;
  deleted: number;
};

export type Tag = {
  id: string;
  name: string;
  /** Şablon: bu etiket seçildiğinde eklenecek alt görev başlıkları */
  subtasks: string[];
  updated_at: string;
  deleted: number;
};

type TaskRow = Omit<Task, 'subtasks'> & { subtasks: string };
type TagRow = Omit<Tag, 'subtasks'> & { subtasks: string };

const toTask = (r: TaskRow): Task => ({ ...r, subtasks: JSON.parse(r.subtasks || '[]') });
const toTag = (r: TagRow): Tag => ({ ...r, subtasks: JSON.parse(r.subtasks || '[]') });

// ---- değişiklik bildirimi -------------------------------------------------

type Listener = () => void;
const listeners = new Set<Listener>();
export function subscribe(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function emitChange() {
  listeners.forEach((fn) => fn());
}

// ---- görev sorguları ------------------------------------------------------

const ORDER = 'ORDER BY due_time IS NULL, due_time, priority DESC, position';

async function tasks(where: string, ...params: (string | number)[]) {
  const rows = await db.getAllAsync<TaskRow>(`SELECT * FROM tasks WHERE deleted = 0 AND ${where} ${ORDER}`, ...params);
  return rows.map(toTask);
}

export const getTask = async (id: string) => {
  const r = await db.getFirstAsync<TaskRow>('SELECT * FROM tasks WHERE id = ?', id);
  return r ? toTask(r) : null;
};

const RECURRING = 'recurrence IS NOT NULL AND series_id IS NOT NULL';
/** Gecikmiş: tekrarsız görevler. Tekrarlı görevin yapılmayan günü kendi gününde "yapılmadı" olarak kalır. */
export const openOverdue = (today = todayKey()) =>
  tasks(`completed_at IS NULL AND due_date < ? AND NOT (${RECURRING})`, today);
/** Belirli bir günden işaretlenmeden kalmış tekrarlı görevler (Bugün ekranında "Dünden kalan") */
export const missedOn = (day: string) => tasks(`completed_at IS NULL AND due_date = ? AND ${RECURRING}`, day);
export const openOn = (day: string) => tasks('completed_at IS NULL AND due_date = ?', day);
export const openBetween = (from: string, to: string) =>
  tasks('completed_at IS NULL AND due_date >= ? AND due_date <= ?', from, to);
export const openAfter = (day: string) => tasks('completed_at IS NULL AND due_date > ?', day);
export const openUndated = () => tasks('completed_at IS NULL AND due_date IS NULL');
export const allOpen = () => tasks('completed_at IS NULL');
export const allOnDay = (day: string) => tasks('due_date = ?', day);

/** Bugün tamamlananlar (yerel gün; completed_at UTC ISO tutulduğu için JS tarafında filtreliyoruz) */
export async function completedOn(day: string) {
  const from = new Date(addDays(day, -1) + 'T00:00:00').toISOString();
  const rows = await tasks('completed_at IS NOT NULL AND completed_at >= ?', from);
  return rows.filter((t) => localDayOfIso(t.completed_at!) === day);
}

/** Takvim ızgarası için: gün -> { open, done } */
export async function monthSummary(from: string, to: string) {
  const rows = await db.getAllAsync<{ due_date: string; open: number; done: number }>(
    `SELECT due_date, SUM(completed_at IS NULL) AS open, SUM(completed_at IS NOT NULL) AS done
     FROM tasks WHERE deleted = 0 AND due_date >= ? AND due_date <= ? GROUP BY due_date`,
    from,
    to,
  );
  const map: Record<string, { open: number; done: number }> = {};
  rows.forEach((r) => (map[r.due_date] = { open: r.open, done: r.done }));
  return map;
}

/** Tamamlanma sayıları, yerel güne göre */
export async function completionsByDay(): Promise<Record<string, number>> {
  const rows = await db.getAllAsync<{ completed_at: string }>(
    'SELECT completed_at FROM tasks WHERE deleted = 0 AND completed_at IS NOT NULL',
  );
  const map: Record<string, number> = {};
  rows.forEach((r) => {
    const k = localDayOfIso(r.completed_at);
    map[k] = (map[k] ?? 0) + 1;
  });
  return map;
}

/** Bir serinin bütün tekrarları (silinenler hariç), vade tarihine göre */
export async function seriesInstances(seriesId: string) {
  const rows = await db.getAllAsync<TaskRow>(
    'SELECT * FROM tasks WHERE deleted = 0 AND series_id = ? ORDER BY due_date, created_at',
    seriesId,
  );
  return rows.map(toTask);
}

export async function countOpen() {
  const r = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM tasks WHERE deleted = 0 AND completed_at IS NULL',
  );
  return r?.n ?? 0;
}

// ---- görev yazma ----------------------------------------------------------

export type TaskInput = Partial<Omit<Task, 'id' | 'created_at' | 'updated_at' | 'deleted'>> & { title: string };

export async function createTask(input: TaskInput, opts: { silent?: boolean } = {}): Promise<string> {
  const id = randomUUID();
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO tasks (id, title, notes, priority, due_date, due_time, reminder, recurrence, tag_id, series_id, subtasks,
      completed_at, position, created_at, updated_at, deleted, dirty)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)`,
    id,
    input.title.trim(),
    input.notes ?? '',
    input.priority ?? 0,
    input.due_date ?? null,
    input.due_time ?? null,
    input.reminder ?? null,
    input.recurrence ?? null,
    input.tag_id ?? null,
    input.series_id ?? (input.recurrence ? id : null),
    JSON.stringify(input.subtasks ?? []),
    input.completed_at ?? null,
    input.position ?? Date.now(),
    now,
    now,
  );
  if (!opts.silent) emitChange();
  return id;
}

const COLUMNS = new Set([
  'title', 'notes', 'priority', 'due_date', 'due_time', 'reminder', 'recurrence', 'tag_id', 'next_id',
  'series_id', 'subtasks', 'completed_at', 'position', 'deleted',
]);

export async function updateTask(id: string, patch: Partial<Task>, opts: { silent?: boolean } = {}) {
  const keys = Object.keys(patch).filter((k) => COLUMNS.has(k));
  if (!keys.length) return;
  const values = keys.map((k) => {
    const v = (patch as Record<string, unknown>)[k];
    return k === 'subtasks' ? JSON.stringify(v) : (v as string | number | null);
  });
  await db.runAsync(
    `UPDATE tasks SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ?, dirty = 1 WHERE id = ?`,
    ...values,
    nowIso(),
    id,
  );
  if (!opts.silent) emitChange();
}

export async function deleteTask(id: string) {
  await updateTask(id, { deleted: 1 });
}

/** Tekrarlı görevde "yalnızca bunu sil": bu günü atla. Silinen gün yeniden oluşturulmaz. */
export async function skipOccurrence(task: Task) {
  if (!task.recurrence || !task.due_date) return deleteTask(task.id);
  const later = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM tasks WHERE deleted = 0 AND series_id = ? AND due_date > ?',
    task.series_id ?? task.id,
    task.due_date,
  );
  // Serinin son günüyse silmek seriyi bitirirdi: onun yerine sıradaki güne kaydır
  if (!later?.n) {
    return updateTask(task.id, {
      due_date: nextOccurrence(task.due_date, task.recurrence),
      subtasks: task.subtasks.map((s) => ({ ...s, done: false })),
    });
  }
  // SKIPPED işareti: materializeSeries bu günü yalnızca bu işaretle "atlanmış" sayar
  await updateTask(task.id, { deleted: 1, next_id: SKIPPED });
}

/**
 * Silme ya da "yalnızca bunu sil" sonrası "Geri al": görevi işlemden önceki haline döndürür.
 * İki işlem de yalnızca bu alanları değiştirdiği için anlık görüntüden geri yazmak yeterli.
 */
export async function restoreTask(snapshot: Task) {
  await updateTask(snapshot.id, {
    deleted: snapshot.deleted,
    next_id: snapshot.next_id,
    due_date: snapshot.due_date,
    subtasks: snapshot.subtasks,
    completed_at: snapshot.completed_at,
  });
}

/** Tekrarlı görevde "tümünü sil": bu günden sonraki açık tekrarlar silinir, geçmiş kayıtlar kalır, seri biter. */
export async function endSeries(task: Task) {
  const series = task.series_id ?? task.id;
  await db.runAsync(
    `UPDATE tasks SET deleted = 1, updated_at = ?, dirty = 1
     WHERE deleted = 0 AND series_id = ? AND completed_at IS NULL AND due_date >= ?`,
    nowIso(),
    series,
    task.due_date ?? '',
  );
  await updateTask(task.id, { deleted: 1 }, { silent: true });
  const last = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM tasks WHERE deleted = 0 AND series_id = ? ORDER BY due_date DESC LIMIT 1',
    series,
  );
  if (last) await updateTask(last.id, { next_id: SERIES_END }, { silent: true });
  emitChange();
}

export async function toggleComplete(task: Task) {
  if (task.completed_at) {
    // Otomatik işaretlenenleri geri al. Görev alt görevlerle tamamlandıysa hepsi açılır;
    // yoksa ana görev açıkken bütün alt görevler bitmiş görünür ve ilk kayıtta yeniden tamamlanırdı.
    const restored = restoreAuto(task.subtasks);
    return reopen(task, allDone(restored) ? restored.map((s) => ({ ...s, done: false })) : restored);
  }
  return complete(task);
}

const allDone = (subs: Subtask[]) => subs.length > 0 && subs.every((s) => s.done);
const restoreAuto = (subs: Subtask[]) => subs.map(({ auto, ...s }) => (auto ? { ...s, done: false } : s));

/** Görevi tamamlar. Açık alt görevler de işaretlenir (auto). Tekrarlar materializeSeries ile oluşur. */
async function complete(task: Task, subtasks = task.subtasks) {
  await updateTask(task.id, {
    completed_at: nowIso(),
    subtasks: subtasks.map((s) => (s.done ? s : { ...s, done: true, auto: true })),
  });
}

async function reopen(task: Task, subtasks: Subtask[]) {
  await updateTask(task.id, { completed_at: null, subtasks });
}

// ---- tekrarlı seriler -----------------------------------------------------

/** Seriyi bitirmek için son kayda yazılan işaret (next_id artık başka bir şey için kullanılmıyor) */
export const SERIES_END = 'end';
/** Kullanıcının "yalnızca bu" ile atladığı günün silinmiş kaydına yazılan işaret */
export const SKIPPED = 'skip';

/**
 * Her tekrarlı seride bugünden sonraki ilk tekrara kadar eksik günleri oluşturur.
 * Yapılmayan günler kendi gününde açık kalır (yapılmadı); sonradan işaretlenebilir.
 * İki cihaz aynı günü oluşturduysa fazlalığı siler.
 */
let queue: Promise<void> = Promise.resolve();
export function materializeSeries() {
  queue = queue.then(runMaterialize, runMaterialize);
  return queue;
}

async function runMaterialize() {
  const today = todayKey();
  const rows = (
    await db.getAllAsync<TaskRow>(
      'SELECT * FROM tasks WHERE series_id IS NOT NULL AND due_date IS NOT NULL ORDER BY due_date, created_at',
    )
  ).map(toTask);
  const groups = new Map<string, Task[]>();
  rows.forEach((t) => groups.set(t.series_id!, [...(groups.get(t.series_id!) ?? []), t]));

  let changed = false;
  for (const all of groups.values()) {
    // Aynı güne düşen kopyalar: tamamlanmış olanı (yoksa ilk oluşturulanı) tut
    const live: Task[] = [];
    const byDay = new Map<string, Task[]>();
    all.filter((t) => !t.deleted).forEach((t) => byDay.set(t.due_date!, [...(byDay.get(t.due_date!) ?? []), t]));
    for (const list of byDay.values()) {
      // Her cihazda aynı sonucu veren seçim: önce tamamlanmış, sonra en küçük id.
      // (created_at'e göre seçmek cihazlar arasında farklı kopyayı tutup ikisini de sildirebiliyordu.)
      const sorted = [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
      const keep = sorted.find((t) => t.completed_at) ?? sorted[0];
      live.push(keep);
      for (const t of list) {
        if (t === keep) continue;
        // due_date boşaltılır: kopya temizliği "atlanmış gün" işareti bırakmasın
        await updateTask(t.id, { deleted: 1, due_date: null }, { silent: true });
        changed = true;
      }
    }
    live.sort((a, b) => (a.due_date! < b.due_date! ? -1 : a.due_date! > b.due_date! ? 1 : 0));
    const last = live[live.length - 1];
    if (!last?.recurrence || all.some((t) => t.next_id === SERIES_END)) continue;

    // Dolu günler: canlı kaydı olanlar ve kullanıcının bilerek atladıkları.
    // Başka bir sebeple silinmiş günler (ör. cihazlar arası kopya temizliği) boşluk sayılır ve yeniden oluşturulur.
    const taken = new Set(all.filter((t) => !t.deleted || t.next_id === SKIPPED).map((t) => t.due_date));
    // Bugünden önceki son canlı kayıttan yürünür: bugün gibi aradaki boşluklar da doldurulur,
    // ama kural sonradan değiştiyse geçmiş günler yeni kurala göre doldurulmaz.
    const past = live.filter((t) => t.due_date! < today);
    let cursor = (past[past.length - 1] ?? live[0]).due_date!;
    for (let n = 0; cursor <= today && n < 400; n++) {
      cursor = nextOccurrence(cursor, last.recurrence);
      if (taken.has(cursor)) continue;
      await createTask(
        {
          title: last.title,
          notes: last.notes,
          priority: last.priority,
          due_date: cursor,
          due_time: last.due_time,
          reminder: last.reminder,
          recurrence: last.recurrence,
          tag_id: last.tag_id,
          series_id: last.series_id,
          subtasks: last.subtasks.map((s) => ({ id: randomUUID(), title: s.title, done: false })),
        },
        { silent: true },
      );
      changed = true;
    }
  }
  if (changed) emitChange();
}

/**
 * Tekrarlı görev düzenlendikten sonra: ileriki, dokunulmamış tekrarları kaldırıp
 * düzenlenmiş halinden yeniden oluşturur (başlık, saat, tekrar kuralı vb. yansısın diye).
 */
export async function refreshSeriesAfter(id: string) {
  const t = await getTask(id);
  if (!t?.series_id || !t.due_date || t.completed_at) return;
  // due_date boşaltılır: atlanmış gün sayılmasın, yeniden oluşturulabilsin
  await db.runAsync(
    `UPDATE tasks SET deleted = 1, due_date = NULL, updated_at = ?, dirty = 1
     WHERE deleted = 0 AND series_id = ? AND id != ? AND completed_at IS NULL
       AND due_date > ? AND updated_at = created_at`,
    nowIso(),
    t.series_id,
    t.id,
    t.due_date,
  );
  // Kullanıcı tekrarı yeniden açtıysa eski bitiş işaretini kaldır
  if (t.recurrence) {
    await db.runAsync(
      `UPDATE tasks SET next_id = NULL, updated_at = ?, dirty = 1 WHERE series_id = ? AND next_id = ?`,
      nowIso(),
      t.series_id,
      SERIES_END,
    );
  }
  await materializeSeries();
  emitChange();
}

/**
 * Alt görevleri kaydeder ve ana görevi onlarla uyumlu tutar:
 * hepsi bittiyse ana görev tamamlanır, tamamlanmış görevde biri açılırsa ana görev yeniden açılır.
 */
export async function setSubtasks(task: Task, subtasks: Subtask[]) {
  if (!task.completed_at && allDone(subtasks)) return complete(task, subtasks);
  // Kullanıcı elle değiştirdi: otomatik işaretler artık kendi seçimi sayılır
  const clean = subtasks.map(({ auto, ...s }) => s);
  if (task.completed_at && subtasks.some((s) => !s.done)) return reopen(task, clean);
  await updateTask(task.id, { subtasks: task.completed_at ? subtasks : clean });
}

export async function toggleSubtask(task: Task, subId: string) {
  await setSubtasks(
    task,
    task.subtasks.map((s) => (s.id === subId ? { ...s, done: !s.done } : s)),
  );
}

/** Düzenleyicide kaydedilen görevi alt görevleriyle uyumlu hale getirir. */
export async function reconcileSubtasks(id: string) {
  const t = await getTask(id);
  if (!t || t.deleted) return;
  if ((!t.completed_at && allDone(t.subtasks)) || (t.completed_at && t.subtasks.some((s) => !s.done))) {
    await setSubtasks(t, t.subtasks);
  }
}

/** Tekrarlı bir serideki alt görevlerin başlığa göre tamamlanma oranı (bekleyen tekrarlar hariç) */
export function subtaskStats(instances: Task[], today: string) {
  const map = new Map<string, { title: string; done: number; total: number }>();
  for (const t of instances) {
    if (!t.completed_at && (!t.due_date || t.due_date >= today)) continue;
    for (const s of t.subtasks) {
      const key = s.title.trim().toLocaleLowerCase('tr');
      if (!key) continue;
      const e = map.get(key) ?? { title: s.title.trim(), done: 0, total: 0 };
      e.total++;
      if (s.done) e.done++;
      map.set(key, e);
    }
  }
  return [...map.values()];
}

export const newSubtask = (title: string): Subtask => ({ id: randomUUID(), title, done: false });

// ---- etiketler ------------------------------------------------------------

export async function listTags() {
  const rows = await db.getAllAsync<TagRow>('SELECT * FROM tags WHERE deleted = 0 ORDER BY name COLLATE NOCASE');
  return rows.map(toTag);
}

export async function getTag(id: string) {
  const r = await db.getFirstAsync<TagRow>('SELECT * FROM tags WHERE id = ?', id);
  return r ? toTag(r) : null;
}

export async function saveTag(tag: { id?: string; name: string; subtasks: string[] }) {
  const now = nowIso();
  if (tag.id) {
    await db.runAsync(
      'UPDATE tags SET name = ?, subtasks = ?, updated_at = ?, dirty = 1 WHERE id = ?',
      tag.name.trim(),
      JSON.stringify(tag.subtasks),
      now,
      tag.id,
    );
  } else {
    await db.runAsync(
      'INSERT INTO tags (id, name, subtasks, updated_at, deleted, dirty) VALUES (?, ?, ?, ?, 0, 1)',
      randomUUID(),
      tag.name.trim(),
      JSON.stringify(tag.subtasks),
      now,
    );
  }
  emitChange();
}

export async function deleteTag(id: string) {
  await db.runAsync('UPDATE tags SET deleted = 1, updated_at = ?, dirty = 1 WHERE id = ?', nowIso(), id);
  emitChange();
}
