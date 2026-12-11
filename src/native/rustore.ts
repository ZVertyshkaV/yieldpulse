// RuStore: открытие карточки приложения в магазине и форма оценки.
//
// Update SDK здесь намеренно не подключается: для обновления достаточно
// открыть карточку приложения в RuStore — магазин сам покажет кнопку
// «Обновить», если версия новее. Это дешевле по размеру APK и не требует
// нативного кода, в отличие от Review.
import { Linking, NativeModules, Platform } from 'react-native';

export const PACKAGE_NAME = 'com.vertyshka.trueyieldi';

// Ссылка на карточку в RuStore. rustore:// — нативное приложение,
// https:// — веб-версия, если магазина нет.
export const RUSTORE_APP_URL = `https://www.rustore.ru/catalog/app/${PACKAGE_NAME}`;
const RUSTORE_DEEPLINK = `rustore://apps/details?id=${PACKAGE_NAME}`;

/** Открыть карточку приложения в RuStore. Возвращает false, если не вышло. */
export const openInRuStore = async (): Promise<boolean> => {
  if (Platform.OS !== 'android') return false;
  try {
    await Linking.openURL(RUSTORE_DEEPLINK);
    return true;
  } catch {
    try {
      await Linking.openURL(RUSTORE_APP_URL);
      return true;
    } catch {
      return false;
    }
  }
};

type ReviewModule = {
  requestReviewFlow: () => Promise<boolean>;
  launchReviewFlow: () => Promise<boolean>;
};

const native = (NativeModules as { RustoreReview?: ReviewModule }).RustoreReview;

export type ReviewResult =
  | { ok: true; shown: boolean }
  | { ok: false; code: string; message: string };

// Эти ошибки — не поломка: лимит раз в сутки, уже оценил, магазина нет.
// Показывать их пользователю нельзя, иначе он решит, что приложение сломалось.
export const REVIEW_SILENT: ReadonlySet<string> = new Set([
  'RuStoreRequestLimitReached',
  'RuStoreReviewExists',
  'RuStoreNotInstalledException',
]);

export const isReviewAvailable = (): boolean => Platform.OS === 'android' && !!native;

/**
 * Запросить и показать системную форму оценки.
 * Вызывать только в подходящий момент (например, после удачного обновления
 * данных) и не чаще раза в сутки — ограничение самого RuStore.
 */
export const requestReview = async (): Promise<ReviewResult> => {
  if (!native) {
    return { ok: false, code: 'Unavailable', message: 'форма оценки доступна только в Android-сборке' };
  }
  try {
    const requested = await native.requestReviewFlow();
    if (!requested) return { ok: true, shown: false };
    await native.launchReviewFlow();
    return { ok: true, shown: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const code = message.match(/RuStore[A-Za-z]+/)?.[0] ?? 'RuStoreException';
    return { ok: false, code, message };
  }
};
