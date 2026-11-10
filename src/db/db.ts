import { Platform } from 'react-native';
import { driver, resetLocalDatabase } from './driver';

// Platforma göre sürücü: telefonda expo-sqlite (driver.ts), web'de sql.js + IndexedDB (driver.web.ts).
export const db = driver;
export { resetLocalDatabase };

const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    priority INTEGER NOT NULL DEFAULT 0,
    due_date TEXT,
    due_time TEXT,
    reminder INTEGER,
    recurrence TEXT,
    tag_id TEXT,
    next_id TEXT,
    subtasks TEXT NOT NULL DEFAULT '[]',
    completed_at TEXT,
    position REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    dirty INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due_date);
  CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(completed_at);
  CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    subtasks TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    dirty INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  // v2: tekrarlı görevin tüm tekrarlarını bağlayan seri kimliği (görev istatistikleri için)
  `
  ALTER TABLE tasks ADD COLUMN series_id TEXT;
  CREATE INDEX IF NOT EXISTS idx_tasks_series ON tasks(series_id);
  UPDATE tasks SET series_id = id
    WHERE recurrence IS NOT NULL AND id NOT IN (SELECT next_id FROM tasks WHERE next_id IS NOT NULL);
  `,
  // v3: çalışma setleri (kronometre) ve gün notları
  `
  CREATE TABLE IF NOT EXISTS focus_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    day TEXT NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL,
    break_sec INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    dirty INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX IF NOT EXISTS idx_focus_day ON focus_sessions(day);
  CREATE TABLE IF NOT EXISTS day_notes (
    day TEXT PRIMARY KEY NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    dirty INTEGER NOT NULL DEFAULT 1
  );
  `,
  // v4: çalışma setine kısa not
  `ALTER TABLE focus_sessions ADD COLUMN note TEXT NOT NULL DEFAULT '';`,
];

/** v2 sonrası: next_id zincirini izleyerek mevcut tekrarları köklerinin serisine bağla */
async function backfillSeries() {
  for (let i = 0; i < 1000; i++) {
    const r = await db.runAsync(
      `UPDATE tasks SET series_id = (SELECT p.series_id FROM tasks p WHERE p.next_id = tasks.id)
       WHERE series_id IS NULL
         AND id IN (SELECT next_id FROM tasks WHERE next_id IS NOT NULL AND series_id IS NOT NULL)`,
    );
    if (!r.changes) break;
  }
}

async function hasColumn(table: string, column: string) {
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  return cols.some((c) => c.name === column);
}

export async function migrate() {
  // Web'deki dosya sisteminde paylaşımlı bellek yok; WAL'ı yalnızca telefonda aç
  if (Platform.OS !== 'web') await db.execAsync('PRAGMA journal_mode = WAL');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let v = row?.user_version ?? 0;
  while (v < MIGRATIONS.length) {
    let sql = MIGRATIONS[v];
    // Yarım kalmış eski bir denemeden sütun zaten eklenmiş olabilir
    if (v === 1 && (await hasColumn('tasks', 'series_id'))) sql = sql.replace(/ALTER TABLE tasks ADD COLUMN series_id TEXT;/, '');
    if (v === 3 && (await hasColumn('focus_sessions', 'note'))) sql = 'SELECT 1';
    // Her adım tek parça: ya tamamen uygulanır ya hiç (sürüm numarası dahil)
    await db.execAsync(`BEGIN; ${sql}; PRAGMA user_version = ${v + 1}; COMMIT;`);
    v += 1;
    if (v === 2) await backfillSeries();
  }
}

export async function getMeta(key: string): Promise<string | null> {
  const r = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
  return r?.value ?? null;
}

export async function setMeta(key: string, value: string | null) {
  if (value === null) await db.runAsync('DELETE FROM meta WHERE key = ?', key);
  else await db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
}
