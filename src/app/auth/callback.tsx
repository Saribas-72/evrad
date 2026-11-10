import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/lib/supabase';

// OAuth dönüş bağlantısı uygulamaya düşerse burası açılır. Kodu normalde signInWithGoogle işler;
// burada yalnızca o işlemediyse (oturum hâlâ yoksa) yedek olarak işliyoruz, sonra ana ekrana dönüyoruz.
export default function AuthCallback() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        if (code && supabase && !(await supabase.auth.getSession()).data.session) {
          await supabase.auth.exchangeCodeForSession(code);
        }
      } catch {
        // kod zaten kullanılmış olabilir
      }
      if (Platform.OS !== 'web' && router.canGoBack()) router.back();
      else router.replace('/settings');
    }, Platform.OS === 'web' ? 0 : 1500);
    return () => clearTimeout(t);
  }, [code]);
  return null;
}
