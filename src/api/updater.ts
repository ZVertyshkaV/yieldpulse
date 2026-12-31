// Обновление через GitHub Releases.
//
// RuStore-модерация запрещает REQUEST_INSTALL_PACKAGES и установку APK изнутри
// приложения. Поэтому приложение только проверяет новую версию и открывает
// страницу релиза в браузере: скачивание и установку выполняет система/магазин.
import Constants from 'expo-constants';
import { Linking } from 'react-native';

// Публичный репозиторий с APK в Releases (обновления и юр. документы на GitHub Pages).
export const GITHUB_REPO = 'ZVertyshkaV/trueyieldi-releases';
export const APK_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;

export interface LatestRelease {
  version: string;
  sizeMb: string;
  url: string;
  size: number;
}

export const currentVersion = (): string => Constants.expoConfig?.version ?? '0.0.0';

// Сравнение версий вида 1.2.10 > 1.2.9 (по числам, не по строкам)
export const isNewer = (remote: string, local: string): boolean => {
  const a = remote.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const b = local.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
};

// Возвращает данные о новой версии или null, если установлена последняя.
// Результат проверки кэшируем на 10 минут: экран настроек открывают часто,
// а у GitHub API лимит запросов.
let updateCache: { at: number; value: LatestRelease | null } | null = null;
const UPDATE_TTL_MS = 10 * 60 * 1000;

export const checkForUpdate = async (): Promise<LatestRelease | null> => {
  // Репозиторий не настроен — проверка недоступна, но это не ошибка для пользователя
  if (GITHUB_REPO.startsWith('YOUR_GITHUB_USER')) return null;
  if (updateCache && Date.now() - updateCache.at < UPDATE_TTL_MS) return updateCache.value;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  let json: {
    tag_name?: string;
    assets?: Array<{ name: string; browser_download_url: string; size: number }>;
  };
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      if (res.status === 404) throw new Error('В репозитории пока нет опубликованных релизов');
      if (res.status === 403 || res.status === 429) throw new Error('GitHub временно ограничил запросы. Повторите проверку позже.');
      throw new Error(`GitHub вернул ошибку ${res.status}`);
    }
    json = (await res.json()) as {
      tag_name?: string;
      assets?: Array<{ name: string; browser_download_url: string; size: number }>;
    };
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('GitHub не ответил за 12 секунд. Проверьте соединение и повторите проверку.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
  const version = (json.tag_name ?? '').replace(/^v/i, '');
  const apk = (json.assets ?? []).find((a) => a.name.toLowerCase().endsWith('.apk'));
  if (!version || !apk) throw new Error('В последнем релизе нет APK');
  const value: LatestRelease | null = isNewer(version, currentVersion())
    ? {
        version,
        size: apk.size,
        sizeMb: (apk.size / 1024 / 1024).toFixed(1),
        url: apk.browser_download_url,
      }
    : null;
  updateCache = { at: Date.now(), value };
  return value;
};

/**
 * Открывает страницу обновления в браузере.
 *
 * Так работают и RuStore, и Google Play: приложение не просит право установки
 * пакетов и не запускает системный установщик само. Для RuStore правильный путь —
 * опубликовать новую версию в магазине; для прямых сборок — скачать APK в браузере.
 */
export const openUpdatePage = async (release?: LatestRelease | null): Promise<void> => {
  const url = release?.url ?? APK_URL;
  const supported = await Linking.canOpenURL(url);
  if (!supported) throw new Error('Не удалось открыть браузер');
  await Linking.openURL(url);
};
