import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import { Column } from '@/components/chrome';
import { IconButton, Txt } from '@/components/ui';
import { useTheme } from '@/theme/settings';
import { space } from '@/theme/tokens';

// Google OAuth "Branding" sayfasının istediği gizlilik politikası. Web'de evrad.expo.app/privacy adresinde.
const SECTIONS: { title: string; body: string }[] = [
  {
    title: 'Hangi bilgileri tutuyoruz',
    body:
      'Google ile giriş yaptığında Google hesabının e-posta adresi ve adı, hesabını tanımak için kullanılır. ' +
      'Uygulamaya eklediğin görevler, alt görevler, etiketler, tarih ve hatırlatıcı ayarları kaydedilir.',
  },
  {
    title: 'Nerede saklanıyor',
    body:
      'Görevlerin önce cihazında saklanır. Giriş yaptıysan cihazlar arasında eşitlenmesi için Supabase üzerinde, ' +
      'yalnızca senin hesabının erişebileceği şekilde tutulur. Giriş yapmazsan veriler cihazından çıkmaz.',
  },
  {
    title: 'Kimlerle paylaşılıyor',
    body:
      'Verilerin satılmaz, reklam için kullanılmaz ve üçüncü kişilerle paylaşılmaz. Yalnızca uygulamanın çalışması ' +
      'için gereken hizmetler (giriş için Google, veri saklama için Supabase) kullanılır.',
  },
  {
    title: 'Silme',
    body:
      'Görevlerini uygulama içinden istediğin zaman silebilirsin. Hesabının ve sunucudaki tüm verilerinin silinmesini ' +
      'istersen, Google giriş ekranında görünen destek e-posta adresine yazman yeterli.',
  },
];

export default function PrivacyScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <Column max={720}>
        <View
          style={{
            paddingTop: insets.top + space[2],
            paddingHorizontal: space[3],
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[1],
          }}
        >
          <IconButton label="Geri" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
            <ChevronLeft size={22} color={c.textMuted} />
          </IconButton>
          <Txt variant="heading">Gizlilik politikası</Txt>
        </View>
        <ScrollView contentContainerStyle={{ padding: space[5], paddingBottom: insets.bottom + space[8], gap: space[6] }}>
          <Txt tone="muted">
            Evrad bir görev ve alışkanlık takip uygulamasıdır. Bu sayfa hangi verilerin neden tutulduğunu açıklar.
          </Txt>
          {SECTIONS.map((s) => (
            <View key={s.title} style={{ gap: space[2] }}>
              <Txt variant="heading">{s.title}</Txt>
              <Txt tone="muted" style={{ lineHeight: 22 }}>
                {s.body}
              </Txt>
            </View>
          ))}
          <Txt variant="caption" tone="faint">
            Son güncelleme: 4 Kasım 2026
          </Txt>
        </ScrollView>
      </Column>
    </View>
  );
}
