import { randomUUID } from 'expo-crypto';
import { db, getMeta, setMeta } from './db';
import { emitChange } from './repo';
import { fromKey, localDayOfIso, nowIso } from '@/lib/dates';

// ---- çalışma setleri ------------------------------------------------------

export type FocusSession = {
  id: string;
  /** Setin başladığı yerel gün */
  day: string;
  started_at: string;
  ended_at: string;
  /** Set içindeki molaların toplamı */
  break_sec: number;
  /** Bu sette ne yapıldığına dair kısa not */
  note: string;
  updated_at: string;
  deleted: number;
};

/** Molalar düşülmüş çalışma süresi (saniye) */
export function workSeconds(s: Pick<FocusSession, 'started_at' | 'ended_at' | 'break_sec'>) {
  const span = (new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) / 1000;
  return Math.max(0, Math.round(span - s.break_sec));
}

export async function sessionsOn(day: string) {
  return db.getAllAsync<FocusSession>(
    'SELECT * FROM focus_sessions WHERE deleted = 0 AND day = ? ORDER BY started_at',
    day,
  );
}

export type FocusDay = { sec: number; count: number };

/** Gün -> toplam çalışma süresi ve set sayısı */
export async function focusByDay(from: string, to: string): Promise<Record<string, FocusDay>> {
  const rows = await db.getAllAsync<FocusSession>(
    'SELECT * FROM focus_sessions WHERE deleted = 0 AND day >= ? AND day <= ?',
    from,
    to,
  );
  const map: Record<string, FocusDay> = {};
  for (const r of rows) {
    const e = (map[r.day] ??= { sec: 0, count: 0 });
    e.sec += workSeconds(r);
    e.count++;
  }
  return map;
}

async function insertSession(started_at: string, ended_at: string, break_sec: number) {
  const id = randomUUID();
  await db.runAsync(
    `INSERT INTO focus_sessions (id, day, started_at, ended_at, break_sec, updated_at, deleted, dirty)
     VALUES (?, ?, ?, ?, ?, ?, 0, 1)`,
    id,
    localDayOfIso(started_at),
    started_at,
    ended_at,
    Math.max(0, Math.round(break_sec)),
    nowIso(),
  );
  return id;
}

/** Saatleri elle düzeltilen set. Başlangıç değişirse set o güne taşınır. */
export async function updateSession(
  id: string,
  patch: { started_at: string; ended_at: string; break_sec: number; note: string },
) {
  await db.runAsync(
    'UPDATE focus_sessions SET day = ?, started_at = ?, ended_at = ?, break_sec = ?, note = ?, updated_at = ?, dirty = 1 WHERE id = ?',
    localDayOfIso(patch.started_at),
    patch.started_at,
    patch.ended_at,
    Math.max(0, Math.round(patch.break_sec)),
    patch.note.trim(),
    nowIso(),
    id,
  );
  emitChange();
}

export async function deleteSession(id: string) {
  await db.runAsync('UPDATE focus_sessions SET deleted = 1, updated_at = ?, dirty = 1 WHERE id = ?', nowIso(), id);
  emitChange();
}

/** Bir günün HH:MM saatini ISO zamana çevirir */
export function atTime(day: string, hhmm: string) {
  const d = fromKey(day);
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

export function hhmm(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ---- kronometre -----------------------------------------------------------
// Çalışan sayaç yalnızca bu cihazda tutulur (meta). Süre, saat damgalarından hesaplanır;
// uygulama kapansa da kaldığı yerden devam eder.

export type Timer = {
  startedAt: number;
  /** Moladaysa molanın başladığı an */
  pausedAt: number | null;
  /** Bitmiş molaların toplamı (ms) */
  breakMs: number;
  /** Son moladan dönülen an; mola verilmediyse yok (eski kayıtlarda da yok) */
  resumedAt?: number | null;
};

const TIMER_KEY = 'focus_timer';

export async function getTimer(): Promise<Timer | null> {
  const raw = await getMeta(TIMER_KEY);
  return raw ? (JSON.parse(raw) as Timer) : null;
}

async function setTimer(t: Timer | null) {
  await setMeta(TIMER_KEY, t ? JSON.stringify(t) : null);
  emitChange();
}

export function elapsedMs(t: Timer, now = Date.now()) {
  const end = t.pausedAt ?? now;
  return Math.max(0, end - t.startedAt - t.breakMs);
}

/** Son moladan bu yana (mola yoksa baştan) çalışılan süre; moladayken o bölüm donmuş görünür */
export function segmentMs(t: Timer, now = Date.now()) {
  // Moladan dönülmediyse bölüm toplamın kendisi (molada olunan ilk bölüm, ya da bu alan
  // eklenmeden önce başlamış bir set: onda dönüş anı bilinmiyor)
  if (!t.resumedAt) return elapsedMs(t, now);
  return Math.max(0, (t.pausedAt ?? now) - t.resumedAt);
}

/** Sette en az bir mola verildi mi (verilmediyse bölüm süresi toplamla aynıdır) */
export const hadBreak = (t: Timer) => !!t.pausedAt || t.breakMs > 0;

export function breakMsOf(t: Timer, now = Date.now()) {
  return t.breakMs + (t.pausedAt ? now - t.pausedAt : 0);
}

export const startTimer = () => setTimer({ startedAt: Date.now(), pausedAt: null, breakMs: 0 });

export async function pauseTimer() {
  const t = await getTimer();
  if (t && !t.pausedAt) await setTimer({ ...t, pausedAt: Date.now() });
}

export async function resumeTimer() {
  const t = await getTimer();
  if (!t?.pausedAt) return;
  const now = Date.now();
  await setTimer({ ...t, pausedAt: null, resumedAt: now, breakMs: t.breakMs + (now - t.pausedAt) });
}

/** Seti bitirir ve kaydeder. Molada bitirilirse set molanın başladığı anda biter. */
export async function finishTimer(): Promise<string | null> {
  const t = await getTimer();
  if (!t) return null;
  const end = t.pausedAt ?? Date.now();
  const id = await insertSession(new Date(t.startedAt).toISOString(), new Date(end).toISOString(), t.breakMs / 1000);
  await setTimer(null);
  return id;
}

export const cancelTimer = () => setTimer(null);

// ---- gün notları ----------------------------------------------------------

export async function getNote(day: string) {
  const r = await db.getFirstAsync<{ body: string }>('SELECT body FROM day_notes WHERE day = ? AND deleted = 0', day);
  return r?.body ?? '';
}

export async function saveNote(day: string, body: string) {
  const text = body.trim() ? body : '';
  const existing = await db.getFirstAsync<{ body: string; deleted: number }>(
    'SELECT body, deleted FROM day_notes WHERE day = ?',
    day,
  );
  if (!existing && !text) return;
  if (existing && existing.body === text && !existing.deleted) return;
  await db.runAsync(
    'INSERT OR REPLACE INTO day_notes (day, body, updated_at, deleted, dirty) VALUES (?, ?, ?, 0, 1)',
    day,
    text,
    nowIso(),
  );
  emitChange();
}

/** Notu olan günler (takvim işaretleri için) */
export async function noteDays(from: string, to: string) {
  const rows = await db.getAllAsync<{ day: string }>(
    "SELECT day FROM day_notes WHERE deleted = 0 AND body != '' AND day >= ? AND day <= ?",
    from,
    to,
  );
  return new Set(rows.map((r) => r.day));
}

// ---- biçim ----------------------------------------------------------------

/** 1 sa 40 dk / 25 dk / 40 sn */
export function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h) return m ? `${h} sa ${m} dk` : `${h} sa`;
  if (m) return `${m} dk`;
  return `${Math.floor(sec)} sn`;
}

/** 01:23:45 */
export function formatClock(ms: number) {
  const s = Math.floor(ms / 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}
