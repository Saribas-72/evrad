import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { subscribe } from '@/db/repo';
import { todayKey } from './dates';

/** Veritabanı her değiştiğinde sorguyu yeniden çalıştırır. */
export function useLive<T>(query: () => Promise<T>, deps: unknown[], initial: T): T {
  const [value, setValue] = useState<T>(initial);
  const q = useRef(query);
  useEffect(() => {
    q.current = query;
  });

  useEffect(() => {
    let seq = 0;
    let alive = true;
    const run = () => {
      const mine = ++seq;
      q.current().then((v) => alive && mine === seq && setValue(v));
    };
    run();
    const unsub = subscribe(run);
    return () => {
      alive = false;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return value;
}

/** Gün dönünce (uygulama açık kalsa bile) güncellenen bugün anahtarı. */
export function useToday(): string {
  const [today, setToday] = useState(todayKey());
  useEffect(() => {
    const tick = () => setToday(todayKey());
    const sub = AppState.addEventListener('change', (s) => s === 'active' && tick());
    const id = setInterval(tick, 60_000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, []);
  return today;
}
