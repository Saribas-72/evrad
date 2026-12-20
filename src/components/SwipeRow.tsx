import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/settings';

// Yana kaydırınca işlem yapan satır. Yalnızca yatay sürüklemeyi tanıyan tek bir hareket var:
// kısa bir dokunuşta hareket hiç devreye girmez, böylece satırın içindeki düğmeler (satıra basma,
// onay kutusu) dokunuşu normal şekilde alır. (Kütüphanenin hazır Swipeable'ı satırın üstüne ayrıca
// bir dokunma hareketi ve pointerEvents değişimi koyuyordu; telefonda içerideki dokunuşlar kayboluyordu.)

const ACTION_WIDTH = 88;
const TRIGGER = ACTION_WIDTH * 0.7;

export type SwipeSide = { color: string; icon: ReactNode; label: string; onTrigger: () => void };

export function SwipeRow({ children, right, left }: { children: ReactNode; right: SwipeSide; left: SwipeSide }) {
  const c = useTheme();
  const x = useSharedValue(0);

  const pan = usePanGesture({
    runOnJS: true,
    // Yatayda 16 pt gidince başlar; önce dikey 12 pt kayarsa liste kaydırması kazanır
    activeOffsetX: [-16, 16],
    failOffsetY: [-12, 12],
    onUpdate: (e) => {
      const max = ACTION_WIDTH * 1.3;
      x.set(Math.max(-max, Math.min(max, e.translationX / 1.2)));
    },
    onDeactivate: (e) => {
      const v = x.get();
      x.set(withTiming(0, { duration: 180 }));
      if (e.canceled) return;
      // Sağa çekince soldaki işlem (tamamla), sola çekince sağdaki işlem (sil) açılır
      if (v > TRIGGER) right.onTrigger();
      else if (v < -TRIGGER) left.onTrigger();
    },
    onFinalize: () => {
      if (x.get() !== 0) x.set(withTiming(0, { duration: 180 }));
    },
  });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const rightStrip = useAnimatedStyle(() => ({ opacity: x.get() > 0 ? 1 : 0 }));
  const leftStrip = useAnimatedStyle(() => ({ opacity: x.get() < 0 ? 1 : 0 }));

  return (
    <GestureDetector gesture={pan}>
      <View>
        <Animated.View
          accessibilityLabel={right.label}
          style={[StyleSheet.absoluteFill, styles.strip, { backgroundColor: right.color, alignItems: 'flex-start' }, rightStrip]}
        >
          <View style={styles.icon}>{right.icon}</View>
        </Animated.View>
        <Animated.View
          accessibilityLabel={left.label}
          style={[StyleSheet.absoluteFill, styles.strip, { backgroundColor: left.color, alignItems: 'flex-end' }, leftStrip]}
        >
          <View style={styles.icon}>{left.icon}</View>
        </Animated.View>
        {/* Satırın kendi zemini: kayarken arkadaki şerit yalnızca açılan boşlukta görünsün */}
        <Animated.View style={[{ backgroundColor: c.canvas }, rowStyle]}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  strip: { justifyContent: 'center' },
  icon: { width: ACTION_WIDTH, alignItems: 'center', justifyContent: 'center' },
});
