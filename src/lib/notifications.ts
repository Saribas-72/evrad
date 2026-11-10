import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { db } from '@/db/db';
import { subscribe, type Task } from '@/db/repo';
import { focusByDay, formatDuration, getNote } from '@/db/focus';
import { addDays, fromKey, todayKey } from './dates';

export const REMINDER_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Yok' },
  { value: 0, label: 'Zamanında' },
  { value: 10, label: '10 dakika önce' },
  { value: 30, label: '30 dakika önce' },
  { value: 60, label: '1 saat önce' },
  { value: 1440, label: '1 gün önce' },
];

export function reminderLabel(v: number | null) {
  return REMINDER_OPTIONS.find((o) => o.value === v)?.label ?? 'Yok';
}

const CHANNEL = 'reminders';
const MAX_SCHEDULED = 60; // iOS en fazla 64 bekleyen bildirime izin verir

// Expo Go (Android) kanal oluştururken yerel tarafta NullPointerException atabiliyor.
// Hata uygulamayı düşürmesin; kanal yoksa bildirimler Android'in varsayılan kanalına gider.
let channelId: string | undefined;
async function ensureChannel() {
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Hatırlatıcılar',
      // eslint-disable-next-line import/namespace -- paket dışa aktarıyor; eklentinin yanlış alarmı
      importance: Notifications.AndroidImportance.HIGH,
    });
  } catch {
    // Kanal yine de oluşmuş olabilir (hata dönüş değerini okurken çıkıyor olabilir)
  }
  try {
    channelId = (await Notifications.getNotificationChannelAsync(CHANNEL)) ? CHANNEL : undefined;
  } catch {
    channelId = undefined;
  }
}

export function fireDate(t: Pick<Task, 'due_date' | 'due_time' | 'reminder'>): Date | null {
  if (!t.due_date || t.reminder === null) return null;
  const d = fromKey(t.due_date);
  const [h, m] = (t.due_time ?? '09:00').split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return new Date(d.getTime() - t.reminder * 60_000);
}

let running = false;
let again = false;
let lastOptions: ReminderOptions = { enabled: false, evening: null };

export type ReminderOptions = { enabled: boolean; /** Akşam özeti saati (HH:MM); null = kapalı */ evening: string | null };

const SUMMARY_DAYS = 7;

/** Önümüzdeki günlerin akşam özetleri. Bugünkü özet güncel veriyle yazılır; veri değiştikçe yeniden planlanır. */
async function eveningSummaries(time: string, now: number) {
  const out: { at: Date; body: string }[] = [];
  const today = todayKey();
  const [h, m] = time.split(':').map(Number);
  for (let i = 0; i < SUMMARY_DAYS; i++) {
    const day = addDays(today, i);
    const at = fromKey(day);
    at.setHours(h, m, 0, 0);
    if (at.getTime() <= now) continue;
    const r = await db.getFirstAsync<{ total: number; done: number | null }>(
      'SELECT COUNT(*) AS total, SUM(completed_at IS NOT NULL) AS done FROM tasks WHERE deleted = 0 AND due_date = ?',
      day,
    );
    const total = r?.total ?? 0;
    const done = r?.done ?? 0;
    const parts: string[] = [];
    if (!total) parts.push('Bugün için görev yok.');
    else if (done === total) parts.push(`${total} görevin hepsi tamam.`);
    else parts.push(`${done}/${total} görev tamamlandı, ${total - done} açık.`);
    if (i === 0) {
      const sec = (await focusByDay(day, day))[day]?.sec ?? 0;
      if (sec >= 60) parts.push(`${formatDuration(sec)} çalıştın.`);
    }
    if (!(i === 0 && (await getNote(day)))) parts.push('Gün notunu yazmayı unutma.');
    out.push({ at, body: parts.join(' ') });
  }
  return out;
}

async function rescheduleAll({ enabled, evening }: ReminderOptions) {
  lastOptions = { enabled, evening };
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!enabled) return;

    const rows = await db.getAllAsync<Pick<Task, 'id' | 'title' | 'due_date' | 'due_time' | 'reminder'>>(
      `SELECT id, title, due_date, due_time, reminder FROM tasks
       WHERE deleted = 0 AND completed_at IS NULL AND reminder IS NOT NULL AND due_date IS NOT NULL`,
    );
    const now = Date.now();
    const upcoming = rows
      .map((t) => ({ t, at: fireDate(t) }))
      .filter((x): x is { t: (typeof rows)[number]; at: Date } => !!x.at && x.at.getTime() > now)
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .slice(0, MAX_SCHEDULED - SUMMARY_DAYS);
    const summaries = evening ? await eveningSummaries(evening, now) : [];
    if (!upcoming.length && !summaries.length) return;

    const perm = await Notifications.getPermissionsAsync();
    let granted = perm.granted;
    if (!granted && perm.canAskAgain) granted = (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return;

    for (const { t, at } of upcoming) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: t.title,
          body: t.due_time ? `Saat ${t.due_time}` : 'Bugün yapılacak',
          data: { taskId: t.id },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId },
      });
    }
    for (const { at, body } of summaries) {
      await Notifications.scheduleNotificationAsync({
        content: { title: 'Gün özeti', body, data: { screen: 'calendar' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId },
      });
    }
  } catch (e) {
    console.warn('Hatırlatıcılar planlanamadı', e);
  } finally {
    running = false;
    if (again) {
      again = false;
      rescheduleAll(lastOptions);
    }
  }
}

/** Veritabanı değiştikçe (kısa gecikmeyle) bütün hatırlatıcıları yeniden planlar. */
export function startReminderEngine(opts: ReminderOptions) {
  if (Platform.OS === 'web') return () => {};

  Notifications.setNotificationHandler({
    // Sayaç bildirimi dakikada bir güncellenir: uygulama açıkken üstten açılıp ses çıkarmasın
    handleNotification: async (n) => {
      const quiet = n.request.identifier === 'focus-timer';
      return { shouldShowBanner: !quiet, shouldShowList: true, shouldPlaySound: !quiet, shouldSetBadge: false };
    },
  });
  if (Platform.OS === 'android') ensureChannel();

  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => rescheduleAll(opts), 800);
  };
  schedule();
  const unsub = subscribe(schedule);
  // Bildirime dokununca ilgili görevi aç
  const tap = Notifications.addNotificationResponseReceivedListener((res) => {
    const id = res.notification.request.content.data?.taskId;
    if (typeof id === 'string') router.push({ pathname: '/task/[id]', params: { id } });
    else if (res.notification.request.content.data?.screen === 'calendar') router.navigate('/calendar');
  });
  return () => {
    clearTimeout(timer);
    unsub();
    tap.remove();
  };
}
