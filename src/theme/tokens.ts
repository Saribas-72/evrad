// Nötr monokrom + tek vurgu (amber). Derinlik gölgeyle değil, 1px kenarlıkla.

export type Palette = {
  canvas: string;
  surface: string;
  popover: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentText: string; // vurgu zemini üzerindeki metin
  accentSoft: string;
  danger: string;
  overlay: string;
  pressed: string;
};

export const dark: Palette = {
  canvas: '#09090b', // zinc-950
  surface: '#18181b', // zinc-900
  popover: '#27272a', // zinc-800
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.14)',
  text: '#f4f4f5', // zinc-100
  textMuted: '#a1a1aa', // zinc-400
  textFaint: '#71717a', // zinc-500
  accent: '#f59e0b', // amber-500
  accentText: '#09090b',
  accentSoft: 'rgba(245,158,11,0.12)',
  danger: '#ef4444',
  overlay: 'rgba(0,0,0,0.6)',
  pressed: 'rgba(255,255,255,0.04)',
};

export const light: Palette = {
  canvas: '#fafafa', // zinc-50
  surface: '#ffffff',
  popover: '#ffffff',
  border: 'rgba(9,9,11,0.08)',
  borderStrong: 'rgba(9,9,11,0.16)',
  text: '#18181b',
  textMuted: '#52525b', // zinc-600
  textFaint: '#a1a1aa',
  accent: '#d97706', // amber-600: açık zeminde okunurluk için bir ton koyu
  accentText: '#ffffff',
  accentSoft: 'rgba(217,119,6,0.10)',
  danger: '#dc2626',
  overlay: 'rgba(9,9,11,0.35)',
  pressed: 'rgba(9,9,11,0.03)',
};

export const font = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  mono: 'GeistMono_400Regular',
  monoMedium: 'GeistMono_500Medium',
} as const;

// 8'lik grid
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 } as const;

export const radius = { sm: 6, md: 10, lg: 14 } as const;

// Öncelik: renk değil, yoğunluk. Sadece "yüksek" vurgu rengini alır.
export const priorityLabel = ['Yok', 'Düşük', 'Orta', 'Yüksek'] as const;
