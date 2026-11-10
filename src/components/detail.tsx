import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { useLayout } from '@/lib/layout';

/** Sağ panelde açık olan görev: mevcut bir görev ya da verilen tarihe yeni görev. */
/** date: undefined = bugün, null = tarihsiz. nonce: her yeni görev açılışında editörü sıfırlamak için. */
export type DetailTarget = { id: string } | { id: 'new'; date?: string | null; nonce: number };

type Ctx = {
  target: DetailTarget | null;
  setTarget: (t: DetailTarget | null) => void;
};

const DetailContext = createContext<Ctx | null>(null);

export function DetailProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<DetailTarget | null>(null);
  const value = useMemo(() => ({ target, setTarget }), [target]);
  return <DetailContext.Provider value={value}>{children}</DetailContext.Provider>;
}

export function useDetail() {
  const ctx = useContext(DetailContext);
  if (!ctx) throw new Error('DetailProvider eksik');
  return ctx;
}

/**
 * Görevi açar. Geniş ekranda sağ panelde, dar ekranda tam ekran sayfa olarak.
 * Görev satırları ve "Görev ekle" çubuğu bunu kullanır.
 */
export function useOpenTask() {
  const { setTarget } = useDetail();
  const { isWide } = useLayout();

  const open = useCallback(
    (id: string) => {
      if (isWide) setTarget({ id });
      else router.push({ pathname: '/task/[id]', params: { id } });
    },
    [isWide, setTarget],
  );

  const openNew = useCallback(
    (date?: string | null) => {
      if (isWide) setTarget({ id: 'new', date, nonce: Date.now() });
      else
        router.push({
          pathname: '/task/[id]',
          params: date === undefined ? { id: 'new' } : { id: 'new', date: date ?? 'none' },
        });
    },
    [isWide, setTarget],
  );

  return { open, openNew };
}
