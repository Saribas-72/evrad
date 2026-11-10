import { useState } from 'react';
import { Modal, Platform, Pressable, TextInput } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTheme } from '@/theme/settings';
import { font, radius, space } from '@/theme/tokens';
import { Button, Txt } from './ui';

/**
 * Saat seçici (HH:MM). Telefonda sistemin saat penceresi, web'de küçük bir yazı alanı.
 * Gösterildiği an açılır; seçim ya da iptal sonrası onClose çağrılır.
 */
export function TimePicker({
  value,
  title = 'Saat',
  onChange,
  onClose,
}: {
  value: string;
  title?: string;
  onChange: (hhmm: string) => void;
  onClose: () => void;
}) {
  if (Platform.OS === 'web') return <WebTimeSheet title={title} initial={value} onSave={onChange} onClose={onClose} />;

  const [h, m] = value.split(':').map(Number);
  const date = new Date();
  date.setHours(h || 0, m || 0, 0, 0);
  return (
    <DateTimePicker
      value={date}
      mode="time"
      is24Hour
      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
      onChange={(e, picked) => {
        onClose();
        if (e.type === 'set' && picked) {
          const hh = String(picked.getHours()).padStart(2, '0');
          const mm = String(picked.getMinutes()).padStart(2, '0');
          onChange(`${hh}:${mm}`);
        }
      }}
    />
  );
}

function WebTimeSheet({
  title,
  initial,
  onSave,
  onClose,
}: {
  title: string;
  initial: string;
  onSave: (v: string) => void;
  onClose: () => void;
}) {
  const c = useTheme();
  const [v, setV] = useState(initial);
  const m = /^([01]?\d|2[0-3])[:.]?([0-5]\d)$/.exec(v.trim());
  const valid = m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
  const save = () => {
    if (!valid) return;
    onSave(valid);
    onClose();
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: c.overlay, justifyContent: 'center', alignItems: 'center' }} onPress={onClose}>
        <Pressable
          onPress={() => {}}
          style={{
            width: 280,
            backgroundColor: c.popover,
            borderWidth: 1,
            borderColor: c.borderStrong,
            borderRadius: radius.lg,
            padding: space[5],
            gap: space[4],
          }}
        >
          <Txt variant="heading">{title}</Txt>
          <TextInput
            value={v}
            onChangeText={setV}
            onSubmitEditing={save}
            autoFocus
            placeholder="09:00"
            placeholderTextColor={c.textFaint}
            style={{
              color: c.text,
              fontFamily: font.mono,
              fontSize: 22,
              borderWidth: 1,
              borderColor: valid || !v ? c.borderStrong : c.danger,
              borderRadius: radius.md,
              paddingHorizontal: space[3],
              paddingVertical: space[2],
            }}
          />
          <Button label="Tamam" onPress={save} disabled={!valid} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
