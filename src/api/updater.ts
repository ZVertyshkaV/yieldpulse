// Обновление приложения «в один тап»: скачиваем свежий APK с GitHub Releases
// и запускаем системный установщик Android.
//
// ВАЖНО: релизы лежат в ПУБЛИЧНОМ репозитории trueyieldi-releases.
// Основной код — в приватном репозитории, но анонимно его API не читается,
// поэтому обновления не приходили. Публичный репозиторий содержит только APK.
//
// Для установки APK из приложения нужны разрешения:
//   - INTERNET                        — скачать файл
//   - REQUEST_INSTALL_PACKAGES        — запустить установщик (выдаётся в настройках)
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Application from 'expo-application';

// Репозиторий только для релизов APK (публичный — читается без токена)
const RELEASES_REPO = 'ZVertyshkaV/trueyieldi-releases';

// Постоянная ссылка на последний APK в GitHub Releases
export const APK_URL = `https://github.com/${RELEASES_REPO}/releases/latest/download/TrueYieldi.apk`;

// GitHub API: последний релиз (для сравнения версий и показа «что нового»)
const LATEST_API = `https://api.github.com/repos/${RELEASES_REPO}/releases/latest`;

const APK_PATH = `${FileSystem.cacheDirectory}TrueYieldi-update.apk`;

export interface LatestRelease {
  version: string;
  notes: string;
  sizeMb: number;
  publishedAt: string;
}

// Сравнение версий вида "1.3.0" > "1.2.9" — возвращает true, если remote новее local
export const isNewer = (remote: string, local: string): boolean => {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('.')
      .map((x) => parseInt(x, 10) || 0);
  const a = parse(remote);
  const b = parse(local);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
};

// Текущая версия установленного приложения
export const currentVersion = (): string =>
  Application.nativeApplicationVersion ?? '0.0.0';

// Узнаём, есть ли на GitHub релиз новее текущего
export const checkForUpdate = async (): Promise<LatestRelease | null> => {
  try {
    const res = await fetch(LATEST_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        // Без User-Agent GitHub может отклонить запрос
        'User-Agent': 'TrueYieldi-App',
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      assets?: Array<{ name?: string; size?: number }>;
    };
    const version = (data.tag_name || data.name || '').replace(/^v/i, '');
    if (!version || !isNewer(version, currentVersion())) return null;

    const asset = data.assets?.find((a) => a.name === 'TrueYieldi.apk');
    return {
      version,
      notes: data.body || '',
      sizeMb: asset?.size ? Math.round((asset.size / 1024 / 1024) * 10) / 10 : 0,
      publishedAt: data.published_at || '',
    };
  } catch {
    // Нет сети или GitHub недоступен — молча считаем, что обновлений нет
    return null;
  }
};

// Скачивание APK с прогрессом. onProgress получает 0..1
export const downloadApk = async (onProgress?: (value: number) => void): Promise<string> => {
  // Старый файл мог остаться от неудачной попытки
  try {
    const info = await FileSystem.getInfoAsync(APK_PATH);
    if (info.exists) await FileSystem.deleteAsync(APK_PATH, { idempotent: true });
  } catch {
    // удалять нечего
  }

  const res = await FileSystem.downloadAsync(APK_URL, APK_PATH);
  onProgress?.(1);
  if (res.status !== 200) {
    throw new Error(`сервер вернул ${res.status}`);
  }
  return res.uri;
};

// Запуск системного установщика для скачанного файла
export const installApk = async (uri: string): Promise<void> => {
  if (Platform.OS !== 'android') throw new Error('Установка доступна только на Android');

  // content:// обязателен: file:// Android 7+ не отдаёт другим приложениям
  const contentUri = await FileSystem.getContentUriAsync(uri);

  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
    type: 'application/vnd.android.package-archive',
  });
};

// Полный сценарий обновления
export const updateApp = async (onProgress?: (value: number) => void): Promise<void> => {
  const uri = await downloadApk(onProgress);
  await installApk(uri);
};
