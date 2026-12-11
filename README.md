# Evrad

Görev uygulaması: Expo (React Native) + SQLite (yerel öncelikli) + Supabase (Google girişi ve eşitleme).

## Çalıştırma

```sh
npm install
npx expo start
```

Telefonda **Expo Go** ile QR kodu okut. Supabase ayarı olmadan da uygulama tamamen yerel çalışır.

## Sunucu (Supabase + Google)

1. supabase.com'da proje aç. **SQL Editor**'de `supabase/schema.sql` dosyasını çalıştır.
2. `.env.example` dosyasını `.env` olarak kopyala ve **Project Settings › API** değerlerini yaz.
3. **Authentication › Providers › Google**'ı aç. Google Cloud Console'da bir *Web application* OAuth istemcisi oluştur.
   Yetkili yönlendirme URI'si: `https://<proje>.supabase.co/auth/v1/callback`. Client ID/Secret'ı Supabase'e gir.
4. **Authentication › URL Configuration › Redirect URLs** listesine ekle:
   - `tik://auth/callback` (geliştirme/mağaza build'i)
   - `exp://**` (Expo Go ile denerken)
   - `exps://**`
5. Expo Go ile denerken **tünel modunda** başlat: `npx expo start --tunnel ngrok --clear`.
   Supabase IP'li dönüş adreslerini (`exp://192.168…`) kabul etmiyor; tünel IP yerine `*.exp.direct` alan adı verir.
   Kendi derlemende (`tik://`) bu gerekmez.
6. **Ayarlar › Google ile giriş yap**'a dokun.

## Yapı

```
src/app/            ekranlar (expo-router)
  (tabs)/           Bugün · Yaklaşan · Takvim · İstatistik
  task/[id].tsx     görev ekle/düzenle
  settings.tsx      hesap, tema, Hicri tarih, hatırlatıcılar
  tags.tsx          etiketler (alt görev şablonları)
src/db/             SQLite şeması ve sorgular
src/lib/            tarih, Hicri takvim, tekrar, seri, bildirim, eşitleme
src/theme/          renk/yazı tokenları, tema ayarları
supabase/schema.sql sunucu tabloları + RLS
```

## Tasarım kuralları

- Nötr monokrom + tek vurgu (amber). Derinlik gölgeyle değil, 1px kenarlıkla verilir.
- Arayüz metni Geist. Sayı, tarih, saat ve sayaçlar Geist Mono.
- Hiyerarşi boyutla değil, ağırlık ve opaklıkla kurulur. Seçenek dizileri açıkta durmaz, alttan açılan menüye girer.
# evrad
# evrad
