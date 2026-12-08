
// Обновление APK через GitHub Releases: проверка, скачивание, запуск установщика Android.
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';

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

// Возвращает данные о новой версии или null, если установлена последняя
// Результат проверки кэшируем на 10 минут: экран настроек открывают часто, а у GitHub API лимит запросов
let updateCache: { at: number; value: LatestRelease | null } | null = null;
const UPDATE_TTL_MS = 10 * 60 * 1000;

export const checkForUpdate = async (): Promise<LatestRelease | null> => {
  // Репозиторий не настроен — проверка недоступна, но это не ошибка для пользователя
  if (GITHUB_REPO.startsWith('YOUR_GITHUB_USER')) return null;
  if (updateCache && Date.now() - updateCache.at < UPDATE_TTL_MS) return updateCache.value;

  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub вернул ошибку ${res.status}`);
  const json = (await res.json()) as {
    tag_name?: string;
    assets?: Array<{ name: string; browser_download_url: string; size: number }>;
  };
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

// Скачивает APK и открывает системный установщик. onProgress получает долю загрузки 0..1.
export const updateApp = async (onProgress: (percent: number) => void): Promise<void> => {
  const release = await checkForUpdate();
  if (!release) throw new Error('Установлена последняя версия');

  // Expo SDK 58: cacheDirectory заменён на Paths.cache.
  const target = `${FileSystem.Paths.cache}true-yieldi-${release.version}.apk`;
  const task = FileSystem.createDownloadResumable(release.url, target, {}, (p) => {
    const total = p.totalBytesExpectedToWrite || release.size || 1;
    onProgress(Math.min(1, p.totalBytesWritten / total));
  });

  const result = await task.downloadAsync();
  if (!result || result.status !== 200) throw new Error('Не удалось скачать APK');

  // Android 7+ требует content:// вместо file://
  const contentUri = await FileSystem.getContentUriAsync(result.uri);
  await IntentLauncher.startActivityAsync('android.intent.action.INSTALL_PACKAGE', {
    data: contentUri,
    flags: 1,
    type: 'application/vnd.android.package-archive',
  });
};

// ============================================================================

// ==============================================================================
