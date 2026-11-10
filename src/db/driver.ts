// Telefon (Android/iOS) veritabanı sürücüsü: expo-sqlite.
// Web'de Metro bunun yerine driver.web.ts dosyasını kullanır.
import * as SQLite from 'expo-sqlite';

export type Param = string | number | null;

let opened: Promise<SQLite.SQLiteDatabase> | null = null;
const conn = () => (opened ??= SQLite.openDatabaseAsync('tik.db'));

export const driver = {
  execAsync: async (sql: string) => (await conn()).execAsync(sql),
  runAsync: async (sql: string, ...params: Param[]) => {
    const r = await (await conn()).runAsync(sql, ...params);
    return { changes: r.changes };
  },
  getAllAsync: async <T>(sql: string, ...params: Param[]) => (await conn()).getAllAsync<T>(sql, ...params),
  getFirstAsync: async <T>(sql: string, ...params: Param[]) => (await conn()).getFirstAsync<T>(sql, ...params),
};

/** Yalnızca web'de anlamlı; telefonda veritabanı sıfırlanmaz. */
export async function resetLocalDatabase() {}
