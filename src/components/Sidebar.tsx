import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { BarChart3, CalendarDays, CalendarRange, Hash, Plus, Settings2, Sun, Timer } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayout } from '@/lib/layout';
import { useTheme } from '@/theme/settings';
import { font, radius, space } from '@/theme/tokens';
import { useOpenTask } from './detail';
import { Logo } from './Logo';
import { Txt } from './ui';

const ICONS: Record<string, typeof Sun> = {
  index: Sun,
  upcoming: CalendarRange,
  calendar: CalendarDays,
  focus: Timer,
  stats: BarChart3,
};

/** Geniş ekranda alt sekme çubuğunun yerine geçen sol kenar menüsü. Dar genişlikte yalnızca simgeler. */
export function Sidebar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { hasDetailPane } = useLayout();
  const compact = !hasDetailPane;
  const { openNew } = useOpenTask();

  const item = (key: string, label: string, Icon: typeof Sun, active: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: compact ? 'center' : 'flex-start',
        gap: space[3],
        height: 40,
        paddingHorizontal: compact ? 0 : space[3],
        borderRadius: radius.md,
        backgroundColor: active ? c.surface : pressed ? c.pressed : 'transparent',
        borderWidth: 1,
        borderColor: active ? c.border : 'transparent',
      })}
    >
      <Icon size={18} color={active ? c.text : c.textMuted} strokeWidth={1.75} />
      {!compact && (
        <Txt variant="label" style={{ color: active ? c.text : c.textMuted, fontSize: 14 }}>
          {label}
        </Txt>
      )}
    </Pressable>
  );

  return (
    <View
      style={{
        width: compact ? 72 : 232,
        paddingTop: insets.top + space[5],
        paddingBottom: insets.bottom + space[4],
        paddingHorizontal: space[3],
        borderRightWidth: 1,
        borderColor: c.border,
        backgroundColor: c.canvas,
        gap: space[1],
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: compact ? 'center' : 'flex-start',
          gap: space[3],
          paddingHorizontal: compact ? 0 : space[3],
          marginBottom: space[5],
          height: 32,
        }}
      >
        <Logo size={compact ? 24 : 26} color={c.text} />
        {!compact && (
          <Txt style={{ fontFamily: font.semibold, fontSize: 22, letterSpacing: -0.6 }}>Evrad</Txt>
        )}
      </View>

      <Pressable
        onPress={() => openNew()}
        accessibilityLabel="Yeni görev"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space[2],
          height: 40,
          borderRadius: radius.md,
          backgroundColor: c.text,
          opacity: pressed ? 0.85 : 1,
          marginBottom: space[4],
        })}
      >
        <Plus size={16} color={c.canvas} />
        {!compact && <Txt style={{ color: c.canvas, fontFamily: font.medium, fontSize: 14 }}>Yeni görev</Txt>}
      </Pressable>

      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label = typeof options.title === 'string' ? options.title : route.name;
        const active = state.index === index;
        return item(route.key, label, ICONS[route.name] ?? Sun, active, () => {
          if (!active) navigateToTab(route.key);
        });
      })}

      <View style={{ flex: 1 }} />
      {item('tags', 'Etiketler', Hash, false, () => router.push('/tags'))}
      {item('settings', 'Ayarlar', Settings2, false, () => router.push('/settings'))}
    </View>
  );
}
