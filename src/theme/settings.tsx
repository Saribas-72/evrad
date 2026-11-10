import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { getMeta, setMeta } from '@/db/db';
import { dark, light, type Palette } from './tokens';

export type ThemeMode = 'system' | 'dark' | 'light';

type Settings = {
  themeMode: ThemeMode;
  showHijri: boolean;
  notifications: boolean;
  /** Akşam özeti bildirimi saati (HH:MM); null = kapalı */
  eveningSummary: string | null;
};

const DEFAULTS: Settings = { themeMode: 'dark', showHijri: true, notifications: true, eveningSummary: '21:30' };

type Ctx = Settings & {
  c: Palette;
  isDark: boolean;
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
};

const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const system = useColorScheme();

  useEffect(() => {
    getMeta('settings').then((raw) => {
      if (raw) setS({ ...DEFAULTS, ...JSON.parse(raw) });
      setLoaded(true);
    });
  }, []);

  const value = useMemo<Ctx>(() => {
    const isDark = s.themeMode === 'system' ? system !== 'light' : s.themeMode === 'dark';
    return {
      ...s,
      isDark,
      c: isDark ? dark : light,
      set: (key, v) => {
        setS((prev) => {
          const next = { ...prev, [key]: v };
          setMeta('settings', JSON.stringify(next));
          return next;
        });
      },
    };
  }, [s, system]);

  if (!loaded) return null;
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('SettingsProvider eksik');
  return ctx;
}

export const useTheme = () => useSettings().c;
