import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { BarChart3, CalendarDays, CalendarRange, Sun, Timer } from 'lucide-react-native';
import { useDetail } from '@/components/detail';
import { Sidebar } from '@/components/Sidebar';
import { TaskEditor } from '@/components/TaskEditor';
import { Txt } from '@/components/ui';
import { useLayout } from '@/lib/layout';
import { useTheme } from '@/theme/settings';
import { font, space } from '@/theme/tokens';

export default function TabsLayout() {
  const c = useTheme();
  const { isWide } = useLayout();

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.canvas }}>
      <View style={{ flex: 1 }}>
        <Tabs
          // Geniş ekranda sekmeler solda kenar menüsü olur
          tabBar={isWide ? (props) => <Sidebar {...props} /> : undefined}
          screenOptions={{
            headerShown: false,
            tabBarPosition: isWide ? 'left' : 'bottom',
            sceneStyle: { backgroundColor: c.canvas },
            tabBarActiveTintColor: c.text,
            tabBarInactiveTintColor: c.textFaint,
            tabBarStyle: {
              backgroundColor: c.canvas,
              borderTopColor: c.border,
              borderTopWidth: 1,
              elevation: 0,
            },
            tabBarLabelStyle: { fontFamily: font.medium, fontSize: 11 },
          }}
        >
          <Tabs.Screen
            name="index"
            options={{ title: 'Bugün', tabBarIcon: ({ color }) => <Sun size={20} color={color} strokeWidth={1.75} /> }}
          />
          <Tabs.Screen
            name="upcoming"
            options={{
              title: 'Yaklaşan',
              tabBarIcon: ({ color }) => <CalendarRange size={20} color={color} strokeWidth={1.75} />,
            }}
          />
          <Tabs.Screen
            name="calendar"
            options={{
              title: 'Takvim',
              tabBarIcon: ({ color }) => <CalendarDays size={20} color={color} strokeWidth={1.75} />,
            }}
          />
          <Tabs.Screen
            name="focus"
            options={{ title: 'Odak', tabBarIcon: ({ color }) => <Timer size={20} color={color} strokeWidth={1.75} /> }}
          />
          <Tabs.Screen
            name="stats"
            options={{
              title: 'İstatistik',
              tabBarIcon: ({ color }) => <BarChart3 size={20} color={color} strokeWidth={1.75} />,
            }}
          />
        </Tabs>
      </View>
      {isWide && <DetailPane />}
    </View>
  );
}

/** Geniş ekranda sağdaki görev paneli: seçili görevi düzenler ya da yeni görev ekler. */
function DetailPane() {
  const c = useTheme();
  const { target, setTarget } = useDetail();
  return (
    <View style={{ width: 440, borderLeftWidth: 1, borderColor: c.border, backgroundColor: c.canvas }}>
      {target ? (
        <TaskEditor
          key={'nonce' in target ? `new-${target.nonce}` : target.id}
          id={target.id}
          initialDate={'nonce' in target ? target.date : undefined}
          onClose={() => setTarget(null)}
          embedded
        />
      ) : (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: space[8], gap: space[2] }}>
          <Txt tone="muted">Ayrıntıları görmek için bir göreve dokun</Txt>
          <Txt variant="caption" tone="faint" style={{ textAlign: 'center' }}>
            Yeni görev için soldaki “Yeni görev” düğmesini ya da listenin altındaki çubuğu kullan.
          </Txt>
        </View>
      )}
    </View>
  );
}
