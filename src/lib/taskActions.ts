import * as Haptics from 'expo-haptics';
import { showToast } from '@/components/Toast';
import { deleteTask, restoreTask, skipOccurrence, toggleComplete, type Task } from '@/db/repo';

// Ekrandan tetiklenen görev işlemleri: dokunsal geri bildirim + "Geri al" bildirimi.
// Silme onay penceresi yerine geri al kullanılıyor; yanlışlıkla silinen görev tek dokunuşla döner.

const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

export async function completeWithUndo(task: Task) {
  tap();
  await toggleComplete(task);
  if (!task.completed_at) {
    showToast('Görev tamamlandı', { label: 'Geri al', onPress: () => restoreTask(task) });
  }
}

/** Tekrarlı görevde yalnızca bu günü atlar (seri sürer), tekrarsız görevi siler. */
export async function deleteWithUndo(task: Task) {
  tap();
  const recurring = !!task.recurrence && !task.completed_at;
  if (recurring) await skipOccurrence(task);
  else await deleteTask(task.id);
  showToast(recurring ? 'Bu tekrar atlandı' : 'Görev silindi', {
    label: 'Geri al',
    onPress: () => restoreTask(task),
  });
}
