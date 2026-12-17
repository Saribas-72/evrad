import { memo, useRef } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Swipeable, { SwipeDirection, type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Bell, Check, Repeat, RotateCcw, Trash2 } from 'lucide-react-native';
import { toggleComplete, type Task } from '@/db/repo';
import { completeWithUndo, deleteWithUndo } from '@/lib/taskActions';
import { formatRelative, todayKey } from '@/lib/dates';
import { useTheme } from '@/theme/settings';
import { space } from '@/theme/tokens';
import { useLayout } from '@/lib/layout';
import { useDetail, useOpenTask } from './detail';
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
  const swipe = useRef<SwipeableMethods>(null);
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
    <Swipeable
      ref={swipe}
      friction={1.4}
      leftThreshold={ACTION_WIDTH * 0.7}
      rightThreshold={ACTION_WIDTH * 0.7}
      overshootLeft={false}
      overshootRight={false}
      dragOffsetFromLeft={16}
      dragOffsetFromRight={16}
      renderLeftActions={() => (
        <SwipeAction color={c.accent} label={done ? 'Geri aç' : 'Tamamla'}>
          {done ? <RotateCcw size={18} color={c.accentText} /> : <Check size={18} color={c.accentText} strokeWidth={2.5} />}
        </SwipeAction>
      )}
      renderRightActions={() => (
        <SwipeAction color={c.danger} label={task.recurrence && !done ? 'Atla' : 'Sil'}>
          <Trash2 size={18} color="#fff" />
        </SwipeAction>
      )}
      onSwipeableOpen={(direction) => {
        swipe.current?.close();
        if (direction === SwipeDirection.RIGHT) completeWithUndo(task);
        else deleteWithUndo(task);
      }}
    >
      {/* Kayarken arkadaki renkli şerit görünmesin diye satırın kendi zemini olmalı */}
      <View style={{ backgroundColor: c.canvas }}>{row}</View>
    </Swipeable>
  );
}

const ACTION_WIDTH = 88;

function SwipeAction({ color, label, children }: { color: string; label: string; children: React.ReactNode }) {
  return (
    <View
      accessibilityLabel={label}
      style={{ width: ACTION_WIDTH, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}
    >
      {children}
    </View>
  );
}

export const TaskRow = memo(TaskRowBase);
