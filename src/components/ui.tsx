import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { SlideInDown, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { Check } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayout } from '@/lib/layout';
import { useTheme } from '@/theme/settings';
import { font, radius, space } from '@/theme/tokens';

// ---- Metin ---------------------------------------------------------------

type Variant = 'title' | 'heading' | 'body' | 'label' | 'caption' | 'mono' | 'monoLarge';
type Tone = 'default' | 'muted' | 'faint' | 'accent' | 'danger';

const VARIANTS: Record<Variant, object> = {
  title: { fontFamily: font.semibold, fontSize: 24, letterSpacing: -0.6, lineHeight: 30 },
  heading: { fontFamily: font.semibold, fontSize: 15, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: font.medium, fontSize: 13 },
  caption: { fontFamily: font.regular, fontSize: 12 },
  mono: { fontFamily: font.mono, fontSize: 12, letterSpacing: -0.2 },
  monoLarge: { fontFamily: font.monoMedium, fontSize: 28, letterSpacing: -1 },
};

export function Txt({
  variant = 'body',
  tone = 'default',
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: Tone }) {
  const c = useTheme();
  const color = {
    default: c.text,
    muted: c.textMuted,
    faint: c.textFaint,
    accent: c.accent,
    danger: c.danger,
  }[tone];
  return <Text {...rest} style={[VARIANTS[variant], { color }, style]} />;
}

// ---- Yüzeyler ------------------------------------------------------------

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <View
      style={[
        { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: radius.lg },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const c = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.borderStrong, marginLeft: inset }} />;
}

export function Row({
  children,
  style,
  ...rest
}: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <Pressable
      {...rest}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[4], minHeight: 48 },
        pressed && rest.onPress ? { backgroundColor: c.pressed } : null,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

export function IconButton({
  children,
  onPress,
  label,
  style,
}: {
  children: ReactNode;
  onPress: () => void;
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [
        { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
        pressed && { backgroundColor: c.pressed },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  icon?: ReactNode;
  disabled?: boolean;
}) {
  const c = useTheme();
  const bg = kind === 'primary' ? c.text : 'transparent';
  const fg = kind === 'primary' ? c.canvas : kind === 'danger' ? c.danger : c.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        {
          height: 44,
          borderRadius: radius.md,
          backgroundColor: bg,
          borderWidth: kind === 'primary' ? 0 : 1,
          borderColor: c.borderStrong,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space[2],
          paddingHorizontal: space[4],
          opacity: disabled ? 0.4 : pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon}
      <Text style={{ fontFamily: font.medium, fontSize: 14, color: fg }}>{label}</Text>
    </Pressable>
  );
}

// ---- Onay kutusu ---------------------------------------------------------

export function Checkbox({
  checked,
  onPress,
  emphasis,
  size = 20,
}: {
  checked: boolean;
  onPress: () => void;
  emphasis?: boolean;
  size?: number;
}) {
  const c = useTheme();
  // İşaretlenince kısa bir büyüyüp oturma; ilk çizimde (zaten işaretliyse) animasyon yok
  const scale = useSharedValue(1);
  const tick = useSharedValue(checked ? 1 : 0);
  const prev = useRef(checked);
  useEffect(() => {
    if (prev.current === checked) return;
    prev.current = checked;
    if (checked) {
      scale.set(withSequence(withTiming(1.18, { duration: 90 }), withSpring(1, { damping: 12, stiffness: 320 })));
      tick.set(0);
      tick.set(withTiming(1, { duration: 160 }));
    } else {
      tick.set(0);
    }
  }, [checked, scale, tick]);
  const boxStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const tickStyle = useAnimatedStyle(() => ({ opacity: tick.get(), transform: [{ scale: 0.6 + 0.4 * tick.get() }] }));

  return (
    <Pressable onPress={onPress} hitSlop={12} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <Animated.View
        style={[
          {
            width: size,
            height: size,
            borderRadius: 6,
            borderWidth: 1.5,
            borderColor: checked ? c.accent : emphasis ? c.accent : c.textFaint,
            backgroundColor: checked ? c.accent : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          },
          boxStyle,
        ]}
      >
        {checked && (
          <Animated.View style={tickStyle}>
            <Check size={size - 6} color={c.accentText} strokeWidth={3} />
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

// ---- Bölüm başlığı -------------------------------------------------------

export function SectionHeader({ title, count, right }: { title: string; count?: number; right?: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: space[5],
        paddingTop: space[6],
        paddingBottom: space[2],
        gap: space[2],
      }}
    >
      <Txt variant="label" tone="muted">
        {title}
      </Txt>
      {count !== undefined && (
        <Txt variant="mono" tone="faint">
          {count}
        </Txt>
      )}
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={{ paddingHorizontal: space[5], paddingVertical: space[6], gap: space[1] }}>
      <Txt variant="body" tone="muted">
        {title}
      </Txt>
      {hint ? (
        <Txt variant="caption" tone="faint">
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

// ---- Açılır pencere çerçevesi ------------------------------------------

/**
 * Telefonda alttan açılan sayfa, geniş ekranda (tablet yatay / web) ortada küçük pencere.
 * İçerik çocuk olarak verilir; kapatmak için arka plana dokunulur.
 */
export function SheetFrame({
  visible,
  onClose,
  children,
  style,
  width = 440,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  width?: number;
}) {
  const c = useTheme();
  const { isWide } = useLayout();

  // Telefonda tutamaçtan aşağı sürükleyerek kapatma
  const drag = useSharedValue(0);
  useEffect(() => {
    if (visible) drag.set(0);
  }, [visible, drag]);
  const pan = usePanGesture({
    runOnJS: true,
    enabled: !isWide,
    onUpdate: (e) => {
      drag.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      if (e.translationY > 90 || e.velocityY > 900) {
        drag.set(withTiming(800, { duration: 160 }));
        setTimeout(onClose, 160);
      } else {
        drag.set(withSpring(0, { damping: 20, stiffness: 260 }));
      }
    },
  });
  const dragStyle = useAnimatedStyle(() => ({ transform: [{ translateY: drag.get() }] }));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* Android'de Modal ayrı bir pencere: dokunma hareketleri için kendi kökü gerekli */}
      <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Klavye açılınca alttan açılan pencere klavyenin üstüne çıksın */}
      <KeyboardAvoidingView
        behavior="padding"
        style={{ flex: 1, justifyContent: isWide ? 'center' : 'flex-end', alignItems: 'center' }}
      >
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} onPress={onClose} />
        <Animated.View
          entering={isWide ? undefined : SlideInDown.duration(220)}
          style={[
            dragStyle,
            {
              backgroundColor: c.popover,
              borderColor: c.borderStrong,
              maxHeight: isWide ? '80%' : '85%',
              width: isWide ? width : '100%',
              maxWidth: '100%',
            },
            isWide
              ? { borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' }
              : { borderTopWidth: 1, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
            style,
          ]}
        >
          {!isWide && (
            <GestureDetector gesture={pan}>
              <View
                accessibilityLabel="Kapatmak için aşağı sürükle"
                style={{ height: 22, alignItems: 'center', justifyContent: 'center', marginBottom: -space[2] }}
              >
                <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong }} />
              </View>
            </GestureDetector>
          )}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

// ---- Seçim menüsü (alttan açılan) ---------------------------------------

export type Option<T> = { value: T; label: string; hint?: string; destructive?: boolean };

export function OptionSheet<T>({
  visible,
  title,
  message,
  options,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title?: string;
  message?: string;
  options: Option<T>[];
  selected?: T;
  onSelect: (v: T) => void;
  onClose: () => void;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <SheetFrame visible={visible} onClose={onClose} style={{ paddingBottom: insets.bottom + space[2] }}>
        {(title || message) && (
          <View style={{ padding: space[5], paddingBottom: space[3], gap: space[1] }}>
            {title ? <Txt variant="heading">{title}</Txt> : null}
            {message ? (
              <Txt variant="caption" tone="muted" style={{ lineHeight: 18 }}>
                {message}
              </Txt>
            ) : null}
          </View>
        )}
        <ScrollView>
          {options.map((o, i) => (
            <Row
              key={i}
              onPress={() => {
                onSelect(o.value);
                onClose();
              }}
              style={{ paddingHorizontal: space[5] }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Txt tone={o.destructive ? 'danger' : 'default'}>{o.label}</Txt>
                {o.hint ? (
                  <Txt variant="caption" tone="faint">
                    {o.hint}
                  </Txt>
                ) : null}
              </View>
              {selected !== undefined && o.value === selected && <Check size={18} color={c.accent} />}
            </Row>
          ))}
        </ScrollView>
    </SheetFrame>
  );
}

// ---- Büyüyen çok satırlı yazı alanı -------------------------------------

/**
 * Telefonda çok satırlı TextInput içeriğe göre kendiliğinden uzar; web'de (textarea) sabit kalır,
 * fazla satır içeride kayar ve üst satırlar kesik görünür. Web'de yüksekliği içerikten hesaplıyoruz.
 */
export function GrowingInput({ style, minHeight, ...props }: TextInputProps & { minHeight: number }) {
  const ref = useRef<TextInputInstance>(null);
  // Web: her değer değişiminde yüksekliği sıfırlayıp gerçek içerik yüksekliğini ölç (büyür ve küçülür)
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = ref.current as unknown as HTMLTextAreaElement | null;
    if (!el?.style) return;
    el.style.height = '0px';
    el.style.height = `${Math.max(minHeight, el.scrollHeight)}px`;
  }, [props.value, minHeight]);

  if (Platform.OS !== 'web') return <TextInput {...props} multiline style={style} />;
  return <TextInput {...props} ref={ref} multiline rows={1} style={[style, { minHeight, overflow: 'hidden' }]} />;
}
