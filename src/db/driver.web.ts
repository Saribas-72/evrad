// Web veritabanı sürücüsü: sql.js (SQLite'ın WebAssembly derlemesi) sayfanın içinde çalışır.
// Dosya kilidi, ayrı iş parçacığı ya da özel HTTP başlığı gerektirmez. Veritabanının tamamı
// yazmalardan kısa süre sonra IndexedDB'ye kaydedilir ve açılışta oradan yüklenir.
import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import { Asset } from 'expo-asset';

export type Param = string | number | null;

const IDB_NAME = 'tik';
const IDB_STORE = 'sqlite';
const IDB_KEY = 'main';

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(): Promise<Uint8Array | null> {
  const d = await idb();
  return new Promise((resolve, reject) => {
    const req = d.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(IDB_KEY);
    req.onsuccess = () => resolve((req.result as Uint8Array | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(value: Uint8Array | null) {
  const d = await idb();
  return new Promise<void>((resolve, reject) => {
    const tx = d.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    if (value) store.put(value, IDB_KEY);
    else store.delete(IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

let opened: Promise<Database> | null = null;

async function open(): Promise<Database> {
  // WebAssembly dosyası uygulamayla birlikte paketlenir (harici CDN yok)
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro varlık modülü
  const wasm = Asset.fromModule(require('sql.js/dist/sql-wasm.wasm'));
  const SQL = await initSqlJs({ locateFile: () => wasm.uri });
  let saved: Uint8Array | null = null;
  try {
    saved = await idbGet();
  } catch (e) {
    console.warn('Kayıtlı veritabanı okunamadı, boş başlatılıyor', e);
  }
  try {
    return saved ? new SQL.Database(saved) : new SQL.Database();
  } catch (e) {
    console.warn('Kayıtlı veritabanı bozuk, boş başlatılıyor', e);
    return new SQL.Database();
  }
}

const conn = () => (opened ??= open());

// ---- kalıcılık: yazmalardan sonra kısa gecikmeyle IndexedDB'ye kaydet ----
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving: Promise<void> = Promise.resolve();

async function saveNow() {
  clearTimeout(saveTimer);
  if (!opened) return;
  const d = await opened;
  const bytes = d.export();
  saving = saving.then(() => idbPut(bytes)).catch((e) => console.warn('Veritabanı kaydedilemedi', e));
  await saving;
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 250);
}

if (typeof document !== 'undefined') {
  // Sekme gizlenirken / kapanırken bekleyen kaydı hemen yap
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveNow();
  });
  window.addEventListener('pagehide', () => saveNow());
}

function bindAll(d: Database, sql: string, params: Param[]) {
  const stmt = d.prepare(sql);
  stmt.bind(params.map((p) => (p === undefined ? null : p)) as SqlValue[]);
  return stmt;
}

export const driver = {
  execAsync: async (sql: string) => {
    const d = await conn();
    d.exec(sql);
    scheduleSave();
  },
  runAsync: async (sql: string, ...params: Param[]) => {
    const d = await conn();
    const stmt = bindAll(d, sql, params);
    try {
      stmt.step();
    } finally {
      stmt.free();
    }
    const changes = d.getRowsModified();
    scheduleSave();
    return { changes };
  },
  getAllAsync: async <T>(sql: string, ...params: Param[]) => {
    const d = await conn();
    const stmt = bindAll(d, sql, params);
    const rows: T[] = [];
    try {
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
    } finally {
      stmt.free();
    }
    return rows;
  },
  getFirstAsync: async <T>(sql: string, ...params: Param[]) => {
    const d = await conn();
    const stmt = bindAll(d, sql, params);
    try {
      return stmt.step() ? (stmt.getAsObject() as T) : null;
    } finally {
      stmt.free();
    }
  },
};

/** Tarayıcıdaki yerel veritabanını siler. Giriş yapılmışsa görevler sunucudan yeniden gelir. */
export async function resetLocalDatabase() {
  clearTimeout(saveTimer);
  opened = null;
  await idbPut(null);
}
