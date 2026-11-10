import { router, useLocalSearchParams } from 'expo-router';
import { TaskEditor } from '@/components/TaskEditor';

// Telefon (dar ekran): görev editörü tam ekran sayfa olarak açılır.
export default function TaskRoute() {
  const p = useLocalSearchParams<{ id: string; title?: string; date?: string }>();
  return (
    <TaskEditor
      id={p.id}
      initialTitle={p.title}
      initialDate={p.date === 'none' ? null : p.date || undefined}
      onClose={() => router.back()}
    />
  );
}
