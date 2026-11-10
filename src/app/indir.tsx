import { Linking, ScrollView, View } from 'react-native';
import { Download } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Column } from '@/components/chrome';
import { Logo } from '@/components/Logo';
import { Button, Card, Txt } from '@/components/ui';
import { fromKey, MONTHS } from '@/lib/dates';
import { LATEST_APK } from '@/lib/release';
import { useTheme } from '@/theme/settings';
import { font, space } from '@/theme/tokens';

// evrad.expo.app/indir: herkese verilecek sabit adres. APK bağlantısı src/lib/release.ts içinde.
const STEPS = [
  'Aşağıdaki düğmeyle APK dosyasını telefonuna indir.',
  'İnen dosyayı aç. Telefon izin isterse, tarayıcına "bilinmeyen uygulamaları yükleme" izni ver.',
  'Yükle\'ye dokun. Daha önce kurduysan üzerine kur; görevlerin silinmez.',
  'Uygulamayı aç. Yeni sürümler bundan sonra uygulama açılırken kendiliğinden gelir.',
];

export default function DownloadScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const d = fromKey(LATEST_APK.date);

  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + space[8] * 2,
          paddingBottom: insets.bottom + space[8],
          paddingHorizontal: space[5],
        }}
      >
        <Column max={440}>
          <View style={{ alignItems: 'center', gap: space[4], marginBottom: space[8] }}>
            <Logo size={56} color={c.text} />
            <View style={{ alignItems: 'center', gap: space[2] }}>
              <Txt style={{ fontFamily: font.semibold, fontSize: 30, letterSpacing: -0.9 }}>Evrad</Txt>
              <Txt tone="muted" style={{ textAlign: 'center' }}>
                Görevler, tekrarlar, çalışma süresi ve gün notları.
              </Txt>
            </View>
          </View>

          <Button
            label="Android için indir"
            icon={<Download size={16} color={c.canvas} />}
            onPress={() => Linking.openURL(LATEST_APK.url)}
          />
          <Txt variant="mono" tone="faint" style={{ textAlign: 'center', marginTop: space[3] }}>
            sürüm {LATEST_APK.version} · {d.getDate()} {MONTHS[d.getMonth()]} {d.getFullYear()} · APK
          </Txt>

          <Card style={{ marginTop: space[8], padding: space[5], gap: space[4] }}>
            <Txt variant="label" tone="muted">
              Kurulum
            </Txt>
            {STEPS.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: space[3] }}>
                <Txt variant="mono" tone="accent" style={{ width: 16, lineHeight: 21 }}>
                  {i + 1}
                </Txt>
                <Txt style={{ flex: 1, fontSize: 14, lineHeight: 21 }} tone="default">
                  {s}
                </Txt>
              </View>
            ))}
          </Card>

          <Txt variant="caption" tone="faint" style={{ textAlign: 'center', marginTop: space[6], lineHeight: 18 }}>
            iPhone ya da bilgisayarda kurulum gerekmez: evrad.expo.app adresini tarayıcıda açman yeterli.
          </Txt>
        </Column>
      </ScrollView>
    </View>
  );
}
