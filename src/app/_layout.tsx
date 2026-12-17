import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold } from '@expo-google-fonts/geist';
import { GeistMono_400Regular, GeistMono_500Medium } from '@expo-google-fonts/geist-mono';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ToastHost } from '@/components/Toast';
import { DetailProvider } from '@/components/detail';
import { migrate, resetLocalDatabase } from '@/db/db';
import { SettingsProvider, useSettings } from '@/theme/settings';
import { startReminderEngine } from '@/lib/notifications';
import { startFocusNotification } from '@/lib/focusNotification';
import { startSyncEngine } from '@/lib/sync';
import { materializeSeries } from '@/db/repo';
import { useToday } from '@/lib/hooks';

SplashScreen.preventAutoHideAsync();

// Web: tarayıcının yazı alanlarına eklediği odak çerçevesini ve textarea boyutlandırma tutamacını kaldır
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = 'input, textarea { outline: none !important; } textarea { resize: none; }';
  document.head.appendChild(style);
  document.title = 'Evrad';
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    GeistMono_400Regular,
    GeistMono_500Medium,
  });
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    migrate()
      .then(() => setDbReady(true))
      .catch((e) => setDbError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    if ((fontsLoaded && dbReady) || dbError) SplashScreen.hideAsync();
  }, [fontsLoaded, dbReady, dbError]);

  // Veritabanı açılamazsa boş ekran yerine nedenini göster
  if (dbError) {
    return (
      <View style={{ flex: 1, backgroundColor: '#09090b', justifyContent: 'center', padding: 24, gap: 8 }}>
        <Text style={{ color: '#f4f4f5', fontSize: 16 }}>Veritabanı açılamadı</Text>
        <Text style={{ color: '#a1a1aa', fontSize: 13 }}>{dbError}</Text>
        {Platform.OS === 'web' ? (
          <>
            <Text onPress={() => window.location.reload()} style={{ color: '#f59e0b', fontSize: 14, marginTop: 8 }}>
              Yeniden dene
            </Text>
            <Text
              onPress={async () => {
                if (
                  !window.confirm(
                    'Bu tarayıcıdaki yerel veriler silinsin mi?\n\nHesabına giriş yaptıysan görevlerin sunucuda; sayfa yenilenince geri gelir. Giriş yapmadan eklediklerin silinir.',
                  )
                )
                  return;
                await resetLocalDatabase();
                window.location.reload();
              }}
              style={{ color: '#a1a1aa', fontSize: 13, marginTop: 4, textDecorationLine: 'underline' }}
            >
              Bu tarayıcıdaki verileri sıfırla
            </Text>
          </>
        ) : null}
      </View>
    );
  }
  if (!fontsLoaded || !dbReady) return <Booting waitingFor={!dbReady ? 'Veritabanı açılıyor…' : 'Yazı tipleri yükleniyor…'} />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SettingsProvider>
          <Shell />
        </SettingsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Açılış ekranı: beyaz boşluk yerine koyu zemin; birkaç saniyeyi geçerse neyi beklediğini yazar. */
function Booting({ waitingFor }: { waitingFor: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(t);
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: '#09090b', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      {slow ? (
        <Text style={{ color: '#71717a', fontSize: 13, textAlign: 'center' }}>
          {waitingFor}
          
        </Text>
      ) : null}
    </View>
  );
}

function Shell() {
  const { c, isDark, notifications, eveningSummary } = useSettings();

  const today = useToday();
  useEffect(() => startSyncEngine(), []);
  // Tekrarlı görevlerin eksik günlerini oluştur (açılışta ve gün dönünce)
  useEffect(() => {
    materializeSeries();
  }, [today]);
  // Web: kaydırma çubukları ve form denetimleri temaya uysun
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  }, [isDark]);
  useEffect(
    () => startReminderEngine({ enabled: notifications, evening: eveningSummary }),
    [notifications, eveningSummary],
  );
  useEffect(() => startFocusNotification(notifications), [notifications]);

  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <DetailProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.canvas },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="task/[id]" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="tags" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="privacy" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="indir" options={{ title: 'Evrad · İndir' }} />
      </Stack>
      </DetailProvider>
      <ToastHost />
    </View>
  );
}
