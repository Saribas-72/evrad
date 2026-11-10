import 'expo-sqlite/localStorage/install';
import { AppState, Platform } from 'react-native';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { getExpoGoProjectConfig, isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** .env doldurulmadıysa null: uygulama tamamen yerel çalışır. */
// Web export sırasında sayfalar Node'da ön-render edilir; orada istemciye gerek yok (WebSocket/localStorage yok).
const isServerRender = Platform.OS === 'web' && typeof window === 'undefined';

export const supabase: SupabaseClient | null =
  url && key && !isServerRender
    ? createClient(url, key, {
        auth: {
          storage: localStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          flowType: 'pkce',
        },
      })
    : null;

if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

if (typeof window !== 'undefined') WebBrowser.maybeCompleteAuthSession();

/**
 * OAuth dönüş adresi. Expo Go'da exp://<geliştirme sunucusu>/--/auth/callback olmalı;
 * makeRedirectUri bu sürümde Expo Go'yu algılayamayıp tik:// döndürebildiği için
 * Expo Go'yu isRunningInExpoGo() ile kendimiz tespit ediyoruz.
 */
function buildRedirect() {
  if (Platform.OS !== 'web' && isRunningInExpoGo()) {
    // linkingUri Expo Go'nun kendi bildirdiği adres: exp://ip:8081/--/ ya da tünelde exps://xxx.exp.direct/--/
    const linking = Constants.linkingUri;
    if (linking && /^exps?:\/\//.test(linking)) {
      return linking.replace(/\/--\/?$/, '').replace(/\/+$/, '') + '/--/auth/callback';
    }
    const host = (Constants.expoConfig?.hostUri ?? getExpoGoProjectConfig()?.debuggerHost ?? '').replace(/\/+$/, '');
    if (host) return `exp://${host}/--/auth/callback`;
  }
  return makeRedirectUri({ path: 'auth/callback' });
}

export const redirectTo = buildRedirect();

export async function completeAuthFromUrl(link: string) {
  if (!supabase) return;
  // Parametreler sorguda (?code=) ya da hash'te (#access_token=) gelebilir
  const params: Record<string, string> = {};
  for (const part of link.split(/[?#]/).slice(1)) {
    new URLSearchParams(part).forEach((v, k) => (params[k] = v));
  }
  if (params.error) throw new Error(params.error_description || params.error);
  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code);
    // Kod tek kullanımlık; /auth/callback ekranı onu bizden önce işlediyse oturum zaten açılmıştır
    if (error && !(await supabase.auth.getSession()).data.session) throw error;
  } else if (params.access_token && params.refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (error) throw error;
  }
}

export async function signInWithGoogle(): Promise<'ok' | 'cancel'> {
  if (!supabase) throw new Error('Sunucu yapılandırılmamış (.env eksik).');
  if (Platform.OS === 'web') {
    // Web'de sayfa Google'a gidip /auth/callback?code=... ile geri döner; kodu orada işliyoruz.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
    return 'ok';
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return 'cancel';
  await completeAuthFromUrl(res.url);
  return 'ok';
}

export async function signOut() {
  await supabase?.auth.signOut();
}
