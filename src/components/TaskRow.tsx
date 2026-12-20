import { memo } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Bell, Check, Repeat, RotateCcw, Trash2 } from 'lucide-react-native';
import { toggleComplete, type Task } from '@/db/repo';
import { completeWithUndo, deleteWithUndo } from '@/lib/taskActions';
import { formatRelative, todayKey } from '@/lib/dates';
import { useTheme } from '@/theme/settings';
import { space } from '@/theme/tokens';
import { useLayout } from '@/lib/layout';
import { useDetail, useOpenTask } from './detail';
import { SwipeRow } from './SwipeRow';
import { Checkbox, Row, Txt } from './ui';

const PRIORITY_MARK = ['', '!', '!!', '!!!'];

function TaskRowBase({
  task,
  tagName,
  showDate = true,
  today = todayKey(),
}: {
  task: Task;
  tagName?: string;
  showDate?: boolean;
  today?: string;
}) {
  const c = useTheme();
  const { open } = useOpenTask();
  const { target } = useDetail();
  const { isWide } = useLayout();
  const selected = isWide && target?.id === task.id;
  const done = !!task.completed_at;
  const overdue = !done && !!task.due_date && task.due_date < today;
  const subDone = task.subtasks.filter((s) => s.done).length;

  const meta: { key: string; node: React.ReactNode }[] = [];
  if (task.priority > 0 && !done)
    meta.push({
      key: 'p',
      node: (
        <Txt variant="mono" tone={task.priority === 3 ? 'accent' : 'faint'}>
          {PRIORITY_MARK[task.priority]}
        </Txt>
      ),
    });
  if (showDate && task.due_date)
    meta.push({
      key: 'd',
      node: (
        <Txt variant="mono" tone={overdue ? 'danger' : 'faint'}>
          {formatRelative(task.due_date, today)}
        </Txt>
      ),
    });
  if (task.due_time)
    meta.push({ key: 't', node: <Txt variant="mono" tone={overdue ? 'danger' : 'faint'}>{task.due_time}</Txt> });
  if (task.subtasks.length)
    meta.push({
      key: 's',
      node: (
        <Txt variant="mono" tone="faint">
          {subDone}/{task.subtasks.length}
        </Txt>
      ),
    });
  if (task.recurrence) meta.push({ key: 'r', node: <Repeat size={12} color={c.textFaint} /> });
  if (task.reminder !== null && !done) meta.push({ key: 'b', node: <Bell size={12} color={c.textFaint} /> });
  if (tagName)
    meta.push({
      key: 'g',
      node: (
        <Txt variant="caption" tone="faint">
          #{tagName}
        </Txt>
      ),
    });

  const row = (
    <Row
      onPress={() => open(task.id)}
      style={{
        alignItems: 'flex-start',
        paddingVertical: space[3],
        paddingHorizontal: space[5],
        gap: space[3],
        backgroundColor: selected ? c.surface : undefined,
      }}
    >
      <View style={{ paddingTop: 1 }}>
        <Checkbox
          checked={done}
          emphasis={task.priority === 3}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            toggleComplete(task);
          }}
        />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt
          numberOfLines={2}
          tone={done ? 'faint' : 'default'}
          style={done ? { textDecorationLine: 'line-through' } : undefined}
        >
          {task.title}
        </Txt>
        {meta.length > 0 && !done && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], flexWrap: 'wrap' }}>
            {meta.map((m) => (
              <View key={m.key}>{m.node}</View>
            ))}
          </View>
        )}
      </View>
    </Row>
  );

  // Geniş ekranda (fare) kaydırma yok: sürükleme metin seçimiyle karışır, işlemler sağ panelde
  if (isWide) return row;

  return (
    <SwipeRow
      right={{
        color: c.accent,
        label: done ? 'Geri aç' : 'Tamamla',
        icon: done ? <RotateCcw size={18} color={c.accentText} /> : <Check size={18} color={c.accentText} strokeWidth={2.5} />,
        onTrigger: () => completeWithUndo(task),
      }}
      left={{
        color: c.danger,
        label: task.recurrence && !done ? 'Atla' : 'Sil',
        icon: <Trash2 size={18} color="#fff" />,
        onTrigger: () => deleteWithUndo(task),
      }}
    >
      {row}
    </SwipeRow>
  );
}

export const TaskRow = memo(TaskRowBase);
