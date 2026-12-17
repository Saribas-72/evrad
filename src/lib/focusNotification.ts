import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import {
  breakMsOf,
  elapsedMs,
  finishTimer,
  getTimer,
  hadBreak,
  pauseTimer,
  resumeTimer,
  segmentMs,
  type Timer,
} from '@/db/focus';
import { subscribe } from '@/db/repo';

/**
 * Sayaç çalışırken bildirim çekmecesinde duran, kaydırılarak kapatılamayan bildirim:
 * geçen süre + Mola ver / Devam et / Bitir düğmeleri. Süre metni uygulama açıkken
 * (arka planda da) dakikada bir yenilenir.
 */

const ID = 'focus-timer';
const CHANNEL = 'focus';
const RUNNING = 'focus_running';
const PAUSED = 'focus_paused';

let channelId: string | undefined;
let ready: Promise<void> | null = null;

function setup() {
  ready ??= (async () => {
    if (Platform.OS === 'android') {
      try {
        await Notifications.setNotificationChannelAsync(CHANNEL, {
          name: 'Çalışma sayacı',
          // Dakikada bir güncellenir: ses, titreşim ve açılır pencere olmasın
          // eslint-disable-next-line import/namespace -- paket dışa aktarıyor; eklentinin yanlış alarmı
          importance: Notifications.AndroidImportance.LOW,
          sound: null,
          vibrationPattern: null,
          enableVibrate: false,
          showBadge: false,
        });
        channelId = CHANNEL;
      } catch {
        channelId = undefined;
      }
    }
    try {
      await Notifications.setNotificationCategoryAsync(RUNNING, [
        { identifier: 'pause', buttonTitle: 'Mola ver', options: { opensAppToForeground: false } },
        { identifier: 'finish', buttonTitle: 'Bitir', options: { opensAppToForeground: false } },
      ]);
      await Notifications.setNotificationCategoryAsync(PAUSED, [
        { identifier: 'resume', buttonTitle: 'Devam et', options: { opensAppToForeground: false } },
        { identifier: 'finish', buttonTitle: 'Bitir', options: { opensAppToForeground: false } },
      ]);
    } catch {
      // Düğmeler olmadan da bildirim gösterilir
    }
  })();
  return ready;
}

const minutes = (ms: number) => {
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${m} dk`;
  return `${Math.floor(m / 60)} sa ${m % 60} dk`;
};
const clock = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function contentOf(t: Timer, now: number) {
  const work = elapsedMs(t, now);
  const brk = breakMsOf(t, now);
  if (t.pausedAt) {
    return {
      title: `Molada · ${minutes(work)} çalışıldı`,
      body: `Mola ${minutes(now - t.pausedAt)} · başlangıç ${clock(t.startedAt)}`,
      category: PAUSED,
    };
  }
  // Moladan sonra: bu bölümün süresi öne, toplam yanına
  return {
    title: hadBreak(t)
      ? `Çalışıyor · ${minutes(segmentMs(t, now))} (toplam ${minutes(work)})`
      : `Çalışıyor · ${minutes(work)}`,
    body: `Başlangıç ${clock(t.startedAt)}${brk >= 60_000 ? ` · ${minutes(brk)} mola` : ''}`,
    category: RUNNING,
  };
}

let shown: string | null = null;

async function render() {
  const t = await getTimer();
  if (!t) {
    if (shown !== null) {
      shown = null;
      await Notifications.dismissNotificationAsync(ID).catch(() => {});
    }
    return;
  }
  const c = contentOf(t, Date.now());
  const key = c.title + c.body + c.category;
  if (key === shown) return;

  await setup();
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain && shown === null) perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return;

  shown = key;
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: {
      title: c.title,
      body: c.body,
      sticky: true,
      autoDismiss: false,
      categoryIdentifier: c.category,
      data: { screen: 'focus' },
    },
    trigger: channelId ? { channelId } : null,
  }).catch(() => {
    shown = null;
  });
}

/** Bildirimdeki düğmeye ya da bildirimin kendisine dokunulunca */
async function handle(res: Notifications.NotificationResponse) {
  if (res.notification.request.identifier !== ID && res.notification.request.content.data?.screen !== 'focus') return;
  switch (res.actionIdentifier) {
    case 'pause':
      return pauseTimer();
    case 'resume':
      return resumeTimer();
    case 'finish':
      return finishTimer();
    default:
      router.navigate('/focus');
  }
}

export function startFocusNotification(enabled: boolean) {
  if (Platform.OS === 'web') return () => {};
  if (!enabled) {
    shown = null;
    Notifications.dismissNotificationAsync(ID).catch(() => {});
    return () => {};
  }
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await render();
    } finally {
      busy = false;
    }
  };
  tick();
  const unsub = subscribe(tick);
  const id = setInterval(tick, 15_000);
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  // Uygulama bildirimdeki düğmeyle açıldıysa o yanıtı da işle
  Notifications.getLastNotificationResponseAsync()
    .then((res) => {
      if (res?.notification.request.identifier === ID) {
        Notifications.clearLastNotificationResponseAsync?.();
        return handle(res);
      }
    })
    .catch(() => {});
  return () => {
    unsub();
    clearInterval(id);
    sub.remove();
  };
}
