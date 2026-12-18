// Локальные уведомления: напоминание о выплатах за N дней до даты.
// Пользователь просил: «за 3 дня до выплаты/реестра».
// Реестр (recordDate) приходит в справочнике акций, дата выплаты — из GetDividends/GetBondCoupons.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { UpcomingDividend } from '../api/client';

// Канал Android (нужен для Android 8+)
const CHANNEL_ID = 'payouts';
// За сколько дней предупреждать (миллисекунды)
const LEAD_MS = 3 * 24 * 60 * 60 * 1000;
// Префикс идентификатора, чтобы находить/удалять только свои уведомления
const ID_PREFIX = 'payout:';

// Как показывать уведомление, если приложение открыто
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// Запрос разрешения. Возвращает true, если можно планировать.
export const requestNotificationPermission = async (): Promise<boolean> => {
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.status === 'granted') return true;
    if (!cur.canAskAgain) return false;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.status === 'granted';
  } catch {
    return false;
  }
};

// Создать канал на Android (один раз, при первом планировании)
let channelReady = false;
const ensureChannel = async (): Promise<void> => {
  if (Platform.OS !== 'android' || channelReady) return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Выплаты',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 200, 100, 200],
      lightColor: '#E8B44C',
    });
    channelReady = true;
  } catch {
    // канал не критичен
  }
};

// Отменить все ранее запланированные напоминания о выплатах
export const cancelPayoutNotifications = async (): Promise<void> => {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    const mine = all.filter((n) => n.identifier.startsWith(ID_PREFIX));
    await Promise.all(mine.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  } catch {
    // тихо
  }
};

// Дата события − 3 дня (мс). null, если момент уже в прошлом.
const remindAt = (eventTimeMs: number, now: number): number | null => {
  const t = eventTimeMs - LEAD_MS;
  if (!Number.isFinite(t) || t <= now) return null;
  return t;
};

// Запланировать напоминания по списку ближайших выплат (дивиденды/купоны).
// Каждый вызов сначала снимает старые напоминания, затем ставит новые.
export const schedulePayoutNotifications = async (items: UpcomingDividend[]): Promise<void> => {
  if (items.length === 0) {
    await cancelPayoutNotifications();
    return;
  }
  if (!(await requestNotificationPermission())) return;
  await ensureChannel();
  await cancelPayoutNotifications();

  const now = Date.now();
  // Берём ближайшие события: дата выплаты уже в будущем, напоминание ещё не прошло.
  const selected = items
    .map((d) => ({ d, at: remindAt(d.t, now) }))
    .filter((x): x is { d: UpcomingDividend; at: number } => x.at !== null)
    .sort((a, b) => a.at - b.at)
    .slice(0, 40);

  for (const { d, at } of selected) {
    const title = d.kind === 'dividend' ? 'Ближайшие дивиденды' : 'Ближайший купон';
    const body =
      d.kind === 'dividend'
        ? `${d.ticker}: выплата через 3 дня, ${Math.round(d.total)} ₽`
        : `${d.ticker}: купон через 3 дня, ${Math.round(d.total)} ₽`;
    await Notifications.scheduleNotificationAsync({
      identifier: `${ID_PREFIX}${d.figi}:${d.t}:${d.kind}`,
      content: { title, body, data: { figi: d.figi, t: d.t, kind: d.kind } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: CHANNEL_ID,
      },
    });
  }
};
