import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, Plus, Trash2, X } from 'lucide-react-native';
import { Button, Card, Divider, Empty, IconButton, Row, SectionHeader, SheetFrame, Txt } from '@/components/ui';
import { deleteTag, listTags, saveTag, type Tag } from '@/db/repo';
import { confirm } from '@/lib/dialog';
import { useLive } from '@/lib/hooks';
import { Column } from '@/components/chrome';
import { useTheme } from '@/theme/settings';
import { font, radius, space } from '@/theme/tokens';

type Editing = { id?: string; name: string; subtasks: string[] };

export default function TagsScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const tags = useLive(listTags, [], [] as Tag[]);
  const [editing, setEditing] = useState<Editing | null>(null);

  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <Column max={680}>
      <View
        style={{
          paddingTop: insets.top + space[2],
          paddingHorizontal: space[3],
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[1],
        }}
      >
        <IconButton label="Geri" onPress={() => router.back()}>
          <ChevronLeft size={22} color={c.textMuted} />
        </IconButton>
        <Txt variant="heading" style={{ flex: 1 }}>
          Etiketler
        </Txt>
        <IconButton label="Yeni etiket" onPress={() => setEditing({ name: '', subtasks: [] })}>
          <Plus size={20} color={c.text} />
        </IconButton>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space[8] }}>
        <Txt variant="caption" tone="faint" style={{ paddingHorizontal: space[5], paddingTop: space[3], lineHeight: 18 }}>
          Görev eklerken bir etiket seçtiğinde, burada kaydettiğin alt görevler otomatik eklenir.
        </Txt>
        <SectionHeader title="Kayıtlı" count={tags.length} />
        {tags.length === 0 ? (
          <Empty title="Henüz kaydedilmiş etiket yok." hint="Sağ üstten yeni etiket oluştur." />
        ) : (
          <Card style={{ marginHorizontal: space[4], overflow: 'hidden' }}>
            {tags.map((t, i) => (
              <View key={t.id}>
                {i > 0 && <Divider inset={space[5]} />}
                <Row
                  onPress={() => setEditing({ id: t.id, name: t.name, subtasks: t.subtasks })}
                  style={{ paddingHorizontal: space[5] }}
                >
                  <Txt style={{ flex: 1 }}>#{t.name}</Txt>
                  <Txt variant="mono" tone="faint">
                    {t.subtasks.length} alt görev
                  </Txt>
                </Row>
              </View>
            ))}
          </Card>
        )}
      </ScrollView>

      {editing && <TagEditor initial={editing} onClose={() => setEditing(null)} />}
      </Column>
    </View>
  );
}

function TagEditor({ initial, onClose }: { initial: Editing; onClose: () => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(initial.name);
  const [subs, setSubs] = useState(initial.subtasks);
  const [draft, setDraft] = useState('');

  const add = () => {
    if (!draft.trim()) return;
    setSubs((s) => [...s, draft.trim()]);
    setDraft('');
  };

  const save = async () => {
    const extra = draft.trim() ? [draft.trim()] : [];
    await saveTag({ id: initial.id, name: name.replace(/^#/, ''), subtasks: [...subs, ...extra].filter(Boolean) });
    onClose();
  };

  const remove = async () => {
    if (!(await confirm('Etiket silinsin mi?', 'Görevlerdeki alt görevler silinmez.', 'Sil', { destructive: true })))
      return;
    await deleteTag(initial.id!);
    onClose();
  };

  const input = { color: c.text, fontFamily: font.regular, fontSize: 15, paddingVertical: 10 };

  return (
    <SheetFrame visible onClose={onClose} style={{ padding: space[5], paddingBottom: insets.bottom + space[4] }}>
      <KeyboardAvoidingView behavior="padding" style={{ gap: space[4] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt variant="heading" style={{ flex: 1 }}>
              {initial.id ? 'Etiketi düzenle' : 'Yeni etiket'}
            </Txt>
            {initial.id ? (
              <IconButton label="Sil" onPress={remove}>
                <Trash2 size={18} color={c.textMuted} />
              </IconButton>
            ) : null}
          </View>
          <View style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingHorizontal: space[3] }}>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Etiket adı"
              placeholderTextColor={c.textFaint}
              selectionColor={c.accent}
              autoFocus={!initial.id}
              style={input}
            />
          </View>
          <Txt variant="label" tone="muted">
            Alt görev şablonu
          </Txt>
          <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
            {subs.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                <Txt variant="mono" tone="faint" style={{ width: 20 }}>
                  {i + 1}
                </Txt>
                <TextInput
                  value={s}
                  onChangeText={(v) => setSubs((arr) => arr.map((x, j) => (j === i ? v : x)))}
                  selectionColor={c.accent}
                  style={[input, { flex: 1 }]}
                />
                <IconButton label="Kaldır" onPress={() => setSubs((arr) => arr.filter((_, j) => j !== i))}>
                  <X size={14} color={c.textFaint} />
                </IconButton>
              </View>
            ))}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Plus size={16} color={c.textFaint} style={{ width: 20 }} />
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={add}
                submitBehavior="submit"
                placeholder="Alt görev ekle"
                placeholderTextColor={c.textFaint}
                selectionColor={c.accent}
                returnKeyType="done"
                style={[input, { flex: 1 }]}
              />
            </View>
          </ScrollView>
          <Button label="Kaydet" onPress={save} disabled={!name.trim()} />
      </KeyboardAvoidingView>
    </SheetFrame>
  );
}
