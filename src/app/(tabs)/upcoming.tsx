import { ScrollView, View } from 'react-native';
import { Column, ScreenHeader, QuickAdd, TaskList, useTagMap } from '@/components/chrome';
import { Empty, SectionHeader, Txt } from '@/components/ui';
import { allOpen, type Task } from '@/db/repo';
import { addDays, startOfWeek } from '@/lib/dates';
import { useLive, useToday } from '@/lib/hooks';
import { space } from '@/theme/tokens';

const none: Task[] = [];

export default function UpcomingScreen() {
  const today = useToday();
  const tagMap = useTagMap();
  const open = useLive(allOpen, [], none);

  const tomorrow = addDays(today, 1);
  const endOfWeek = addDays(startOfWeek(today), 6);

  const groups = [
    { title: 'Yarın', items: open.filter((t) => t.due_date === tomorrow) },
    {
      title: 'Bu hafta',
      items: open.filter((t) => t.due_date && t.due_date > tomorrow && t.due_date <= endOfWeek),
    },
    {
      title: 'Daha sonra',
      items: open
        .filter((t) => t.due_date && t.due_date > endOfWeek && t.due_date > tomorrow)
        .sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1)),
    },
    { title: 'Plansız', items: open.filter((t) => !t.due_date) },
  ];
  const any = groups.some((g) => g.items.length);

  return (
    <Column>
      <ScreenHeader
        title="Yaklaşan"
        subtitle={
          <Txt variant="caption" tone="muted">
            Bekleyen görevler
          </Txt>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: space[8] }} keyboardShouldPersistTaps="handled">
        {!any && <Empty title="Bekleyen görev yok." hint="Bugünden sonrası boş görünüyor." />}
        {groups
          .filter((g) => g.items.length)
          .map((g) => (
            <View key={g.title}>
              <SectionHeader title={g.title} count={g.items.length} />
              <TaskList tasks={g.items} tagMap={tagMap} today={today} showDate={g.title !== 'Yarın'} />
            </View>
          ))}
      </ScrollView>
      <QuickAdd dueDate={null} placeholder="Plansız görev ekle" />
    </Column>
  );
}
