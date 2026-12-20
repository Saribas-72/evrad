import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition } from 'react-native-reanimated';
import { Plus } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listTags, type Tag, type Task } from '@/db/repo';
import { useLive } from '@/lib/hooks';
import { useTheme } from '@/theme/settings';
import { radius, space } from '@/theme/tokens';
import { useOpenTask } from './detail';
import { Txt } from './ui';
import { TaskRow } from './TaskRow';

/** Geniş ekranda içeriği okunabilir genişlikte ortalar; telefonda tam genişlik. */
export function Column({ children, max = 860 }: { children: ReactNode; max?: number }) {
  return <View style={{ flex: 1, width: '100%', maxWidth: max, alignSelf: 'center' }}>{children}</View>;
}

export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        paddingTop: insets.top + space[4],
        paddingHorizontal: space[5],
        paddingBottom: space[2],
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: space[3],
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="title">{title}</Txt>
        {subtitle}
      </View>
      {right}
    </View>
  );
}

export function useTagMap() {
  const tags = useLive(listTags, [], [] as Tag[]);
  return useMemo(() => Object.fromEntries(tags.map((t) => [t.id, t.name])), [tags]);
}

// Satır eklenip çıkarken yumuşak geçiş: çıkan solar, kalanlar kayarak yerine oturur
const ROW_ENTER = FadeIn.duration(180);
const ROW_EXIT = FadeOut.duration(140);
const ROW_LAYOUT = LinearTransition.duration(200);

export function TaskList({ tasks, tagMap, showDate, today }: { tasks: Task[]; tagMap: Record<string, string>; showDate?: boolean; today: string }) {
  // Liste ilk dolduğunda (ekran açılışı, ilk sorgu) animasyon yok; yalnızca sonraki değişikliklerde
  // (İlk dolu çizimde entering verilmez; hemen ardından gelen çizimde açılır, sonraki satırlar animasyonla girer.)
  const [settled, setSettled] = useState(false);
  if (tasks.length && !settled) setSettled(true);
  return (
    <LayoutAnimationConfig skipEntering={!settled}>
      {tasks.map((t) => (
        <Animated.View
          key={t.id}
          entering={settled ? ROW_ENTER : undefined}
          exiting={ROW_EXIT}
          layout={ROW_LAYOUT}
        >
          <TaskRow task={t} tagName={t.tag_id ? tagMap[t.tag_id] : undefined} showDate={showDate} today={today} />
        </Animated.View>
      ))}
    </LayoutAnimationConfig>
  );
}

/** Ekranın altındaki "Görev ekle" çubuğu: dokununca tam ekran görev editörünü açar. */
export function QuickAdd({ dueDate, placeholder = 'Görev ekle' }: { dueDate: string | null; placeholder?: string }) {
  const c = useTheme();
  const { openNew } = useOpenTask();
  return (
    <Pressable
      onPress={() => openNew(dueDate)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: space[4],
        marginBottom: space[3],
        paddingHorizontal: space[4],
        height: 48,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: c.borderStrong,
        backgroundColor: pressed ? c.popover : c.surface,
        gap: space[3],
      })}
    >
      <Plus size={18} color={c.accent} />
      <Txt tone="faint">{placeholder}</Txt>
    </Pressable>
  );
}
