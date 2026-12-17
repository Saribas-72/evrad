import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayout } from '@/lib/layout';
import { useTheme } from '@/theme/settings';
import { font, radius, space } from '@/theme/tokens';
import { Txt } from './ui';

// Altta kısa süre görünen bildirim, isteğe bağlı "Geri al" düğmesiyle.
// React dışından da çağrılabilsin diye durum modül düzeyinde tutuluyor (repo'daki dinleyici gibi).

type Toast = { id: number; message: string; action?: { label: string; onPress: () => void } };

const DURATION = 4500;
let current: Toast | null = null;
let seq = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const watchers = new Set<(t: Toast | null) => void>();

function set(t: Toast | null) {
  current = t;
  watchers.forEach((w) => w(t));
}

export function showToast(message: string, action?: Toast['action']) {
  clearTimeout(timer);
  const t = { id: ++seq, message, action };
  set(t);
  timer = setTimeout(() => current?.id === t.id && set(null), DURATION);
}

export function hideToast() {
  clearTimeout(timer);
  set(null);
}

/** Uygulamanın en dışına bir kez konur. Telefonda sekme çubuğunun üstünde, geniş ekranda altta ortada durur. */
export function ToastHost() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useLayout();
  const [toast, setToast] = useState(current);
  useEffect(() => {
    watchers.add(setToast);
    return () => {
      watchers.delete(setToast);
    };
  }, []);

  // Dış kutu hep yerinde: içteki bildirim kalkarken çıkış animasyonu oynayabilsin
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        // Telefonda sekme çubuğu (~50) ve "Görev ekle" çubuğunun (~60) üstü
        bottom: insets.bottom + (isWide ? space[6] : 116),
        alignItems: 'center',
        paddingHorizontal: space[4],
      }}
    >
      {toast ? (
      <Animated.View
        key={toast.id}
        entering={FadeInDown.duration(180)}
        exiting={FadeOutDown.duration(140)}
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[4],
          width: '100%',
          maxWidth: 440,
          minHeight: 48,
          paddingLeft: space[4],
          paddingRight: toast.action ? space[2] : space[4],
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: c.borderStrong,
          backgroundColor: c.popover,
        }}
      >
        <Txt style={{ flex: 1, fontSize: 14 }} numberOfLines={2}>
          {toast.message}
        </Txt>
        {toast.action ? (
          <Pressable
            onPress={() => {
              hideToast();
              toast.action!.onPress();
            }}
            hitSlop={8}
            style={({ pressed }) => ({
              paddingHorizontal: space[3],
              height: 36,
              justifyContent: 'center',
              borderRadius: radius.sm,
              backgroundColor: pressed ? c.pressed : undefined,
            })}
          >
            <Txt style={{ fontFamily: font.medium, fontSize: 14, color: c.accent }}>{toast.action.label}</Txt>
          </Pressable>
        ) : null}
      </Animated.View>
      ) : null}
    </View>
  );
}
