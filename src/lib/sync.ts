import { AppState } from 'react-native';
import { useEffect, useState } from 'react';
import { db, getMeta, setMeta } from '@/db/db';
import { emitChange, materializeSeries, subscribe } from '@/db/repo';
import { signOut, supabase } from './supabase';

// Yerel öncelikli eşitleme: her değişiklik önce SQLite'a yazılır (dirty=1),
// sonra sunucuya gönderilir. Sunucudan gelenler server_updated_at'e göre çekilir.
// Çakışmada updated_at'i yeni olan kazanır.

export type SyncState = {
  status: 'off' | 'idle' | 'syncing' | 'error';
  email: string | null;
  lastSyncedAt: string | null;
  error: string | null;
};

let state: SyncState = { status: 'off', email: null, lastSyncedAt: null, error: null };
const watchers = new Set<(s: SyncState) => void>();
function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  watchers.forEach((w) => w(state));
}

export function useSyncState() {
  const [s, setS] = useState(state);
  useEffect(() => {
    watchers.add(setS);
    return () => {
      watchers.delete(setS);
    };
  }, []);
  return s;
}

const OVERLAP_MS = 10_000; // eşzamanlı commit'leri kaçırmamak için çekme penceresini biraz geriye al
const PAGE = 500;

type LocalRow = Record<string, unknown> & { updated_at: string; dirty: number; deleted: number };

type Spec = {
  table: 'tasks' | 'tags' | 'focus_sessions' | 'day_notes';
  fields: readonly string[];
  /** Yerelde satırı tanımlayan sütun (sunucuda user_id ile birlikte) */
  key: string;
  onConflict?: string;
};

const TASKS: Spec = {
  table: 'tasks',
  key: 'id',
  fields: [
    'id', 'title', 'notes', 'priority', 'due_date', 'due_time', 'reminder', 'recurrence', 'tag_id', 'next_id',
    'series_id', 'subtasks', 'completed_at', 'position', 'created_at', 'updated_at', 'deleted',
  ],
};
const TAGS: Spec = { table: 'tags', key: 'id', fields: ['id', 'name', 'subtasks', 'updated_at', 'deleted'] };
const FOCUS: Spec = {
  table: 'focus_sessions',
  key: 'id',
  fields: ['id', 'day', 'started_at', 'ended_at', 'break_sec', 'note', 'updated_at', 'deleted'],
};
const NOTES: Spec = {
  table: 'day_notes',
  key: 'day',
  onConflict: 'user_id,day',
  fields: ['day', 'body', 'updated_at', 'deleted'],
};
const CORE = [TAGS, TASKS];
// Sonradan eklenen tablolar: sunucuda henüz yoksa görev eşitlemesini durdurmasın
const EXTRA = [FOCUS, NOTES];
const ALL = [...CORE, ...EXTRA];

function toRemote(row: Record<string, unknown>, fields: readonly string[], userId: string) {
  const out: Record<string, unknown> = { user_id: userId };
  for (const f of fields) {
    const v = row[f];
    out[f] = f === 'subtasks' ? JSON.parse((v as string) || '[]') : f === 'deleted' ? !!v : v;
  }
  return out;
}

function toLocal(row: Record<string, unknown>, fields: readonly string[]) {
  return fields.map((f) => {
    const v = row[f];
    if (f === 'subtasks') return JSON.stringify(v ?? []);
    if (f === 'deleted') return v ? 1 : 0;
    return (v ?? null) as string | number | null;
  });
}

async function pushTable({ table, fields, key, onConflict }: Spec, userId: string) {
  const dirty = await db.getAllAsync<LocalRow>(`SELECT * FROM ${table} WHERE dirty = 1 LIMIT ${PAGE}`);
  if (!dirty.length) return 0;
  const { error } = await supabase!
    .from(table)
    .upsert(dirty.map((r) => toRemote(r, fields, userId)), onConflict ? { onConflict } : undefined);
  if (error) throw error;
  // Gönderim sırasında tekrar düzenlenen satırların dirty bayrağını koru
  for (const r of dirty) {
    await db.runAsync(
      `UPDATE ${table} SET dirty = 0 WHERE ${key} = ? AND updated_at = ?`,
      r[key] as string,
      r.updated_at,
    );
  }
  return dirty.length;
}

async function pullTable({ table, fields, key }: Spec) {
  const metaKey = `last_pull_${table}`;
  const since = (await getMeta(metaKey)) ?? '1970-01-01T00:00:00Z';
  let newest = since;
  let changed = 0;
  // Geriye pay yalnızca başlangıçta bırakılır. Sayfalar arasında (server_updated_at, key) ikilisiyle
  // kalınan yerden devam edilir: toplu gönderilen yüzlerce satır aynı birkaç saniyeye düştüğünde
  // pay yüzünden hep aynı sayfa gelip ilk PAGE satırdan sonrası hiç çekilmiyordu.
  let afterTs = new Date(new Date(since).getTime() - OVERLAP_MS).toISOString();
  let afterKey: string | null = null;
  for (;;) {
    let query = supabase!.from(table).select('*');
    // Zaman damgaları sunucunun metniyle (mikrosaniye dahil) karşılaştırılır; nokta ve iki nokta
    // PostgREST'te ayrılmış karakter olduğu için değerler tırnak içinde.
    query =
      afterKey === null
        ? query.gt('server_updated_at', afterTs)
        : query.or(`server_updated_at.gt."${afterTs}",and(server_updated_at.eq."${afterTs}",${key}.gt."${afterKey}")`);
    const { data, error } = await query
      .order('server_updated_at', { ascending: true })
      .order(key, { ascending: true })
      .limit(PAGE);
    if (error) throw error;
    if (!data.length) break;

    for (const remote of data) {
      const local = await db.getFirstAsync<{ updated_at: string; dirty: number }>(
        `SELECT updated_at, dirty FROM ${table} WHERE ${key} = ?`,
        remote[key],
      );
      if (local && (local.updated_at === remote.updated_at || (local.dirty && local.updated_at > remote.updated_at))) {
        continue;
      }
      await db.runAsync(
        `INSERT OR REPLACE INTO ${table} (${fields.join(', ')}, dirty) VALUES (${fields.map(() => '?').join(', ')}, 0)`,
        ...toLocal(remote, fields),
      );
      changed++;
    }
    const last = data[data.length - 1];
    afterTs = last.server_updated_at as string;
    afterKey = String(last[key]);
    // Yalnızca baştaki paydan gelen satırlar imleci geri götürmesin
    if (Date.parse(afterTs) > Date.parse(newest)) newest = afterTs;
    if (data.length < PAGE) break;
  }
  await setMeta(metaKey, newest);
  return changed;
}

async function syncTables(specs: Spec[], userId: string) {
  for (const spec of specs) while ((await pushTable(spec, userId)) === PAGE);
  let changed = 0;
  for (const spec of specs) changed += await pullTable(spec);
  return changed;
}

/** Yereldeki hesap verilerini (görev, etiket, set, not) ve eşitleme imleçlerini siler. Ayarlar kalır. */
async function clearLocalData() {
  await db.execAsync(
    `BEGIN; ${ALL.map((t) => `DELETE FROM ${t.table};`).join(' ')}
     DELETE FROM meta WHERE key = 'sync_user' OR key LIKE 'last_pull_%'; COMMIT;`,
  );
  emitChange();
}

/** Sunucuya henüz gönderilmemiş satır sayısı */
async function pendingChanges() {
  const r = await db.getFirstAsync<{ n: number }>(
    `SELECT ${ALL.map((t) => `(SELECT COUNT(*) FROM ${t.table} WHERE dirty = 1)`).join(' + ')} AS n`,
  );
  return r?.n ?? 0;
}

// Çalışan eşitleme; aynı anda ikincisi başlamaz, istek sıraya alınır
let running: Promise<void> | null = null;
let pending = false;

export function syncNow(): Promise<void> {
  if (running) {
    pending = true;
    return running;
  }
  running = runSync().finally(() => {
    running = null;
    if (pending) {
      pending = false;
      syncNow();
    }
  });
  return running;
}

/** Sıradakiler dahil bütün eşitlemeler bitene kadar bekler */
async function waitIdle() {
  while (running) await running;
}

/**
 * Çıkış: önce bekleyen değişiklikleri gönderir, gönderilemeyen kalırsa sorar; sonra oturumu kapatıp
 * bu hesabın verilerini cihazdan siler (sunucuda durur, yeniden girişte geri gelir).
 * Böylece aynı cihazda sonra giriş yapan başka bir hesaba önceki hesabın verileri aktarılmaz.
 * Vazgeçilirse false döner.
 */
export async function signOutAndClear(confirmLoss: (unsent: number) => Promise<boolean>) {
  await waitIdle();
  await syncNow();
  await waitIdle();
  const unsent = await pendingChanges();
  if (unsent && !(await confirmLoss(unsent))) return false;
  await signOut();
  await waitIdle();
  await clearLocalData();
  setState({ status: 'off', email: null, lastSyncedAt: null, error: null });
  return true;
}

async function runSync() {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) {
    setState({ status: 'off', email: null });
    return;
  }
  setState({ status: 'syncing', email: session.user.email ?? null, error: null });
  try {
    const userId = session.user.id;
    const previous = await getMeta('sync_user');
    if (previous !== userId) {
      if (previous) {
        // Cihazda başka bir hesabın verileri kalmış (ör. oturum kendiliğinden kapandı).
        // Onları bu hesaba aktarmak hem başkasının verisini taşır hem de sunucuda o hesaba ait
        // kimliklere yazmaya çalışıp eşitlemeyi kilitlerdi. Veriler eski hesabın sunucusunda duruyor.
        console.warn(`Önceki hesabın yereldeki verileri temizleniyor (${await pendingChanges()} gönderilmemiş satır)`);
        await clearLocalData();
      } else {
        // Bu cihazda ilk kez giriş: girişten önce eklenenleri hesaba aktar
        for (const { table } of ALL) await db.runAsync(`UPDATE ${table} SET dirty = 1`);
      }
      for (const { table } of ALL) await setMeta(`last_pull_${table}`, null);
      await setMeta('sync_user', userId);
    }
    let changed = await syncTables(CORE, userId);
    // Başka cihazdan gelen tekrarlar: eksik günleri tamamla, aynı güne düşen kopyaları ayıkla
    if (changed) await materializeSeries();
    let extraError: string | null = null;
    try {
      changed += await syncTables(EXTRA, userId);
    } catch (e) {
      extraError = `Çalışma/günlük eşitlenemedi (supabase/schema.sql v3/v4 bölümleri çalıştırıldı mı?): ${
        e instanceof Error ? e.message : (e as { message?: string })?.message ?? String(e)
      }`;
    }
    if (extraError) {
      setState({ status: 'error', error: extraError });
      console.warn(extraError);
    } else setState({ status: 'idle', lastSyncedAt: new Date().toISOString() });
    if (changed) emitChange();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    setState({ status: 'error', error: msg });
    console.warn('Eşitleme hatası', msg);
  }
}

/** Uygulama açılışında, öne gelince, oturum değişince ve her yerel değişiklikten kısa süre sonra eşitler. */
export function startSyncEngine() {
  if (!supabase) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = (ms = 1500) => {
    clearTimeout(timer);
    timer = setTimeout(syncNow, ms);
  };

  const { data: auth } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || !session) setState({ status: 'off', email: null });
    else if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') soon(0);
  });
  const unsub = subscribe(async () => {
    // Sadece gönderilecek bir şey varsa
    if (await pendingChanges()) soon();
  });
  const app = AppState.addEventListener('change', (s) => s === 'active' && soon(0));
  const interval = setInterval(() => soon(0), 5 * 60_000);

  return () => {
    clearTimeout(timer);
    clearInterval(interval);
    auth.subscription.unsubscribe();
    unsub();
    app.remove();
  };
}
