import { useEffect } from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';

// Değişen rakamlar dikey olarak kayarak yerine gelir (sayaç gibi). Rakam dışı karakterler ("/", ":")
// olduğu gibi yazılır. Geist Mono'da bütün rakamlar aynı genişlikte olduğu için satır oynamaz.

const DIGITS = '0123456789';

function Digit({ value, lineHeight, style }: { value: number; lineHeight: number; style: StyleProp<TextStyle> }) {
  const y = useSharedValue(-value * lineHeight);
  useEffect(() => {
    y.set(withTiming(-value * lineHeight, { duration: 420, easing: Easing.out(Easing.cubic) }));
  }, [value, lineHeight, y]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <View style={{ height: lineHeight, overflow: 'hidden' }}>
      {/* Genişliği belirleyen görünmez rakam; asıl sütun onun üstünde kayar */}
      <Text style={[style, { lineHeight, opacity: 0 }]}>0</Text>
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0 }, anim]}>
        {DIGITS.split('').map((d) => (
          <Text key={d} style={[style, { lineHeight }]}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

export function AnimatedNumber({
  value,
  style,
  lineHeight,
}: {
  value: string | number;
  style: StyleProp<TextStyle>;
  /** Kayma mesafesi; yazı boyutuna uygun açık bir değer verilmeli */
  lineHeight: number;
}) {
  const text = String(value);
  return (
    <View accessible accessibilityLabel={text} style={{ flexDirection: 'row' }}>
      {text.split('').map((ch, i) => {
        // Sağdan sayılan anahtar: 9 -> 10 olunca birler basamağı yerinde kalıp kayar
        const key = text.length - i;
        return DIGITS.includes(ch) ? (
          <Digit key={key} value={Number(ch)} lineHeight={lineHeight} style={style} />
        ) : (
          <Text key={`c${key}`} style={[style, { lineHeight }]}>
            {ch}
          </Text>
        );
      })}
    </View>
  );
}
