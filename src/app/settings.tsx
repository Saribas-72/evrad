import { useState } from 'react';
import { ActivityIndicator, ScrollView, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react-native';
import { Button, Card, Divider, IconButton, OptionSheet, Row, SectionHeader, Txt } from '@/components/ui';
import { signInWithGoogle, supabase } from '@/lib/supabase';
import { confirm, notify } from '@/lib/dialog';
import { signOutAndClear, syncNow, useSyncState } from '@/lib/sync';
import { Column } from '@/components/chrome';
import { TimePicker } from '@/components/TimePicker';
import { useSettings, type ThemeMode } from '@/theme/settings';
import { space } from '@/theme/tokens';

const THEME_LABEL: Record<ThemeMode, string> = { dark: 'Koyu', light: 'Açık', system: 'Sistem' };

export default function SettingsScreen() {
  const s = useSettings();
  const { c } = s;
  const insets = useSafeAreaInsets();
  const sync = useSyncState();
  const [themeSheet, setThemeSheet] = useState(false);
  const [eveningPicker, setEveningPicker] = useState(false);
  const [lastEvening, setLastEvening] = useState(s.eveningSummary ?? '21:30');
  const [busy, setBusy] = useState(false);

  const login = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      notify('Giriş başarısız', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    const ok = await confirm(
      'Çıkış yapılsın mı?',
      'Görevlerin hesabında kalır ve bu cihazdan kaldırılır. Tekrar giriş yapınca geri gelir.',
      'Çıkış yap',
      { destructive: true },
    );
    if (!ok) return;
    setBusy(true);
    try {
      await signOutAndClear((unsent) =>
        confirm(
          'Gönderilemeyen değişiklikler var',
          `${unsent} değişiklik sunucuya gönderilemedi. Şimdi çıkarsan bu değişiklikler kaybolur. İnternet bağlantını kontrol edip sonra tekrar deneyebilirsin.`,
          'Yine de çık',
          { destructive: true },
        ),
      );
    } catch (e) {
      notify('Çıkış yapılamadı', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const syncLabel =
    sync.status === 'syncing'
      ? 'Eşitleniyor…'
      : sync.status === 'error'
        ? `Hata: ${sync.error}`
        : sync.lastSyncedAt
          ? `Son eşitleme ${new Date(sync.lastSyncedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`
          : 'Bekliyor';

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
        <Txt variant="heading">Ayarlar</Txt>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space[8] }}>
        <SectionHeader title="Hesap" />
        <Card style={{ marginHorizontal: space[4], padding: space[5], gap: space[4] }}>
          {!supabase ? (
            <View style={{ gap: space[1] }}>
              <Txt>Yalnızca bu cihaz</Txt>
              <Txt variant="caption" tone="muted" style={{ lineHeight: 18 }}>
                Sunucu yapılandırılmadı. Eşitleme için .env dosyasına Supabase bilgilerini ekle.
              </Txt>
            </View>
          ) : sync.email ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt numberOfLines={1}>{sync.email}</Txt>
                  <Txt variant="mono" tone={sync.status === 'error' ? 'danger' : 'faint'} numberOfLines={2}>
                    {syncLabel}
                  </Txt>
                </View>
                {sync.status === 'syncing' ? (
                  <ActivityIndicator color={c.textMuted} />
                ) : (
                  <IconButton label="Şimdi eşitle" onPress={syncNow}>
                    <RefreshCw size={18} color={c.textMuted} />
                  </IconButton>
                )}
              </View>
              <Button kind="secondary" label={busy ? 'Çıkış yapılıyor…' : 'Çıkış yap'} onPress={logout} disabled={busy} />
            </>
          ) : (
            <>
              <View style={{ gap: space[1] }}>
                <Txt>Görevlerin tüm cihazlarında olsun</Txt>
                <Txt variant="caption" tone="muted" style={{ lineHeight: 18 }}>
                  Giriş yapınca bu cihazdaki görevler hesabına aktarılır ve otomatik eşitlenir.
                </Txt>
              </View>
              <Button label={busy ? 'Bekleniyor…' : 'Google ile giriş yap'} onPress={login} disabled={busy} />
            </>
          )}
        </Card>

        <SectionHeader title="Görünüm" />
        <Card style={{ marginHorizontal: space[4], overflow: 'hidden' }}>
          <Row onPress={() => setThemeSheet(true)} style={{ paddingHorizontal: space[5] }}>
            <Txt style={{ flex: 1 }}>Tema</Txt>
            <Txt tone="muted" style={{ fontSize: 14 }}>
              {THEME_LABEL[s.themeMode]}
            </Txt>
          </Row>
          <Divider inset={space[5]} />
          <Row style={{ paddingHorizontal: space[5] }}>
            <View style={{ flex: 1, gap: 2, paddingVertical: space[3] }}>
              <Txt>Hicri tarih</Txt>
              <Txt variant="caption" tone="faint">
                Başlıkta ve takvimde göster
              </Txt>
            </View>
            <Switch
              value={s.showHijri}
              onValueChange={(v) => s.set('showHijri', v)}
              trackColor={{ true: c.accent, false: c.borderStrong }}
              thumbColor="#fff"
            />
          </Row>
        </Card>

        <SectionHeader title="Görevler" />
        <Card style={{ marginHorizontal: space[4], overflow: 'hidden' }}>
          <Row onPress={() => router.push('/tags')} style={{ paddingHorizontal: space[5] }}>
            <View style={{ flex: 1, gap: 2, paddingVertical: space[3] }}>
              <Txt>Etiketler</Txt>
              <Txt variant="caption" tone="faint">
                Alt görev şablonları
              </Txt>
            </View>
            <ChevronRight size={18} color={c.textFaint} />
          </Row>
          <Divider inset={space[5]} />
          <Row style={{ paddingHorizontal: space[5] }}>
            <View style={{ flex: 1, gap: 2, paddingVertical: space[3] }}>
              <Txt>Hatırlatıcılar</Txt>
              <Txt variant="caption" tone="faint">
                Kapalıysa hiçbir bildirim planlanmaz
              </Txt>
            </View>
            <Switch
              value={s.notifications}
              onValueChange={(v) => s.set('notifications', v)}
              trackColor={{ true: c.accent, false: c.borderStrong }}
              thumbColor="#fff"
            />
          </Row>
          <Divider inset={space[5]} />
          <Row style={{ paddingHorizontal: space[5], opacity: s.notifications ? 1 : 0.5 }}>
            <View style={{ flex: 1, gap: 2, paddingVertical: space[3] }}>
              <Txt>Akşam özeti</Txt>
              <Txt variant="caption" tone="faint">
                Günün görevleri, çalışma süresi ve gün notu hatırlatması
              </Txt>
            </View>
            <Switch
              value={!!s.eveningSummary}
              disabled={!s.notifications}
              onValueChange={(v) => s.set('eveningSummary', v ? lastEvening : null)}
              trackColor={{ true: c.accent, false: c.borderStrong }}
              thumbColor="#fff"
            />
          </Row>
          {s.eveningSummary && s.notifications ? (
            <>
              <Divider inset={space[5]} />
              <Row onPress={() => setEveningPicker(true)} style={{ paddingHorizontal: space[5] }}>
                <Txt style={{ flex: 1 }}>Özet saati</Txt>
                <Txt variant="mono" tone="muted" style={{ fontSize: 14 }}>
                  {s.eveningSummary}
                </Txt>
              </Row>
            </>
          ) : null}
        </Card>
      </ScrollView>

      {eveningPicker && (
        <TimePicker
          title="Özet saati"
          value={s.eveningSummary ?? lastEvening}
          onClose={() => setEveningPicker(false)}
          onChange={(v) => {
            setLastEvening(v);
            s.set('eveningSummary', v);
          }}
        />
      )}
      <OptionSheet
        visible={themeSheet}
        title="Tema"
        options={(['dark', 'light', 'system'] as ThemeMode[]).map((m) => ({ value: m, label: THEME_LABEL[m] }))}
        selected={s.themeMode}
        onSelect={(v) => s.set('themeMode', v)}
        onClose={() => setThemeSheet(false)}
      />
      </Column>
    </View>
  );
}
