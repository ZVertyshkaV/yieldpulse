/**
 * Публикация сборки True Yieldi в RuStore через Publishing API.
 *
 * Что делает (по шагам):
 *   1. выпускает JWE-токен по ключу из RuStore Консоли (keyId + приватный ключ RSA);
 *   2. проверяет, что приложение com.vertyshka.trueyieldi уже создано в консоли;
 *   3. создаёт черновик версии и заполняет карточку (описание, «что нового», возраст);
 *   4. загружает APK, иконку 512×512 и скриншоты;
 *   5. по флагу --send отправляет черновик на модерацию.
 *
 * Настройки берутся из переменных окружения или файла .env.rurore в корне проекта:
 *   RUSTORE_KEY_ID       — ID ключа из консоли
 *   RUSTORE_PRIVATE_KEY  — приватный ключ (Base64 без PEM-заголовков)
 *   RUSTORE_APK          — путь к APK (по умолчанию dist/TrueYieldi-<версия>.apk)
 *   RUSTORE_DRY          — 1: только авторизация и чтение, ничего не менять
 *
 * Запуск: node scripts/rustore-publish.mjs [--send] [--app-only]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://public-api.rustore.ru';
// RuStore подписан российским доверенным корневым сертификатом — его нужно подложить до первого TLS-запроса
process.env.NODE_EXTRA_CA_CERTS ||= path.join(ROOT, 'scripts', 'russian_trusted_root_ca.crt');
const AUTH_URL = 'https://public-api-m.rustore.ru/public/auth/';
const PACKAGE = 'com.vertyshka.trueyieldi';

const args = new Set(process.argv.slice(2));
const DRY = process.env.RUSTORE_DRY === '1' || args.has('--dry');
// --only-auth: ничего не читать и не менять, только проверить ключ
const ONLY_AUTH = process.env.RUSTORE_DRY === '2' || args.has('--only-auth');

// --- окружение -------------------------------------------------------------

function loadEnvFile(name) {
  const file = path.join(ROOT, name);
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    if (process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

loadEnvFile('.env.rustore');

const KEY_ID = process.env.RUSTORE_KEY_ID;
const PRIVATE_KEY = process.env.RUSTORE_PRIVATE_KEY;
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')).expo.version;
const APK_PATH =
  process.env.RUSTORE_APK || path.join(ROOT, 'dist', `TrueYieldi-${VERSION}.apk`);

function die(msg) {
  console.error('ОШИБКА: ' + msg);
  process.exit(1);
}

// --- авторизация -----------------------------------------------------------

function timestampNow() {
  return new Date().toISOString().slice(0, 23) + '+00:00';
}

function loadKey() {
  const text = String(PRIVATE_KEY ?? '').trim();
  if (!text) die('не задан RUSTORE_PRIVATE_KEY');
  if (text.includes('BEGIN')) return crypto.createPrivateKey({ key: text, format: 'pem' });
  const der = Buffer.from(text.replace(/\s+/g, ''), 'base64');
  for (const type of ['pkcs8', 'pkcs1']) {
    try {
      return crypto.createPrivateKey({ key: der, format: 'der', type });
    } catch {
      // пробуем следующий формат
    }
  }
  die('приватный ключ не разобран как RSA (PKCS#8/PKCS#1)');
}

async function getToken() {
  if (!KEY_ID) die('не задан RUSTORE_KEY_ID');
  const ts = timestampNow();
  const signature = crypto
    .sign('sha512', Buffer.from(`${KEY_ID}${ts}`, 'utf8'), {
      key: loadKey(),
      padding: crypto.constants.RSA_PKCS1_PADDING,
    })
    .toString('base64');
  const res = await fetch(AUTH_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ keyId: KEY_ID, timestamp: ts, signature }),
    signal: AbortSignal.timeout(60000),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    die(`авторизация вернула не JSON (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }
  if (body.code !== 'OK' || !body.body?.jwe) {
    die(`авторизация не выдала токен: ${body.code} — ${body.message}`);
  }
  console.log(`Авторизация OK, токен на ${body.body.ttl} с`);
  return String(body.body.jwe);
}

// --- HTTP -------------------------------------------------------------------

function makeApi(token) {
  async function call(method, p, { query, json, form } = {}) {
    const url = new URL(API + p);
    if (query) for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));
    const headers = { 'Public-Token': token, accept: 'application/json' };
    let body;
    if (json !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(json);
    } else if (form) {
      body = form;
    }
    const res = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(300000) });
    const text = await res.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = { raw: text.slice(0, 300) };
    }
    return { status: res.status, payload };
  }
  return { call };
}

function formFile(filePath) {
  const name = path.basename(filePath);
  const buf = fs.readFileSync(filePath);
  const fd = new FormData();
  fd.append('file', new Blob([buf]), name);
  return fd;
}

function ok(r) {
  return r.status >= 200 && r.status < 300 && (!r.payload?.code || r.payload.code === 'OK' || String(r.payload.error ?? '').toUpperCase() === 'OK');
}

function brief(r) {
  const p = r.payload ?? {};
  return `HTTP ${r.status} code=${p.code ?? '-'} error=${p.error ?? '-'} msg=${(p.message ?? p.raw ?? '').toString().slice(0, 200)}`;
}

// --- карточка из RUSTORE-DESCRIPTION.md ------------------------------------

function readCard() {
  const md = fs.readFileSync(path.join(ROOT, 'scripts', 'RUSTORE-DESCRIPTION.md'), 'utf8');
  const lines = md.split(/\r?\n/);
  const short = (lines[lines.indexOf('## Короткое описание (до 80 символов)') + 1] ?? '').trim();
  const fullStart = lines.indexOf('## Полное описание') + 1;
  const fullEnd = lines.indexOf('## Теги');
  let full = lines.slice(fullStart, fullEnd).join('\n').trim();
  full = full.replace(/^---\s*$/gm, '').replace(/\n{3,}/g, '\n\n');
  // в описании нет markdown-жирного в RuStore — убираем двойные звёздочки
  full = full.replace(/\*\*(.+?)\*\*/g, '$1').trim();
  const changelog = JSON.parse(fs.readFileSync(path.join(ROOT, 'changelog.json'), 'utf8'));
  const entry = changelog.entries.find((e) => e.version === VERSION);
  const whatsNew = entry
    ? entry.items.map((i) => '• ' + i).join('\n').slice(0, 500)
    : '';
  return {
    appName: 'True Yieldi',
    appType: 'MAIN',
    categories: ['finance'],
    ageLegal: '18+',
    shortDescription: short.slice(0, 80),
    fullDescription: full.slice(0, 4000),
    whatsNew,
    publishType: 'MANUAL',
  };
}

// --- сценарий ---------------------------------------------------------------

const VERSION_FIELDS = [
  'appName',
  'shortDescription',
  'fullDescription',
  'whatsNew',
  'ageLegal',
  'categories',
];

async function main() {
  console.log(`Версия ${VERSION}, пакет ${PACKAGE}${DRY ? ' [DRY]' : ''}`);

  const token = await getToken();
  if (ONLY_AUTH) {
    console.log('Только авторизация — ключ рабочий. Доступ к API не проверялся.');
    return;
  }
  const api = makeApi(token);

  // 1. Есть ли приложение в консоли
  const apps = await api.call('GET', '/public/v1/application', {
    query: { appPackage: PACKAGE, pagination: false },
  });
  if (!ok(apps)) die('список приложений: ' + brief(apps));
  const list = apps.payload?.body?.content ?? apps.payload?.body ?? [];
  const arr = Array.isArray(list) ? list : list?.content ?? [];
  const mine =
    arr.find((a) => String(a?.packageName ?? a?.package ?? a?.appPackage ?? '') === PACKAGE) ?? null;
  if (!mine) {
    die(
      'приложение не найдено в консоли RuStore. API умеет работать только с уже созданным приложением — ' +
        'создайте его в консоли один раз (пакет com.vertyshka.trueyieldi), потом этот скрипт подхватит его сам. ' +
        'Что вернул API: ' + JSON.stringify(apps.payload?.body ?? {}).slice(0, 300),
    );
  }
  console.log('Приложение найдено:', mine.appName ?? mine.name ?? PACKAGE, 'id=' + (mine.id ?? mine.appId ?? '-'));

  // 2. Активная версия — нужна для создания черновика
  const active = await api.call('GET', `/public/v1/application/${PACKAGE}/version`, {
    query: { size: 5, page: 0 },
  });
  console.log('Версии:', brief(active));
  if (process.env.RUSTORE_DEBUG === '1') console.log(JSON.stringify(active.payload).slice(0, 1800));
  const cards = active.payload?.content ?? active.payload?.body?.content ?? [];
  const activeVersions = Array.isArray(cards) ? cards : cards?.content ?? [];
  console.log(
    'Найдено версий:',
    activeVersions.length,
    activeVersions.slice(0, 3).map((v) => `${v.versionCode ?? v.version}/${v.versionStatus ?? '?'}`).join(', '),
  );

  if (DRY) {
    console.log('DRY: на этом шаге остановлено (ключ и доступ в порядке).');
    return;
  }

  // 3. Черновик версии
  const card = readCard();
  console.log(`Карточка: «${card.shortDescription}» (${card.shortDescription.length} зн.)`);
  const draft = await api.call('POST', `/public/v1/application/${PACKAGE}/version`, { json: card });
  if (!ok(draft)) {
    // v1 мог быть закрыт — пробуем v2 (PATCH-редактирование не поможет, нужен POST) с теми же полями
    die('создание черновика: ' + brief(draft));
  }
  const versionId = draft.payload?.content?.versionId ?? draft.payload?.body?.versionId ?? draft.payload?.body?.content?.versionId;
  if (!versionId) die('черновик без versionId: ' + JSON.stringify(draft.payload).slice(0, 300));
  console.log('Черновик создан, versionId =', versionId);

  // 4. APK
  if (!fs.existsSync(APK_PATH)) die('нет файла APK: ' + APK_PATH);
  const apkSize = fs.statSync(APK_PATH).size;
  console.log(`Загружаю APK (${(apkSize / 1048576).toFixed(1)} МБ)…`);
  const up = await api.call('POST', `/public/v1/application/${PACKAGE}/version/${versionId}/apk`, {
    query: { isMainApk: true, servicesType: 'Unknown' },
    form: formFile(APK_PATH),
  });
  if (!ok(up)) die('загрузка APK: ' + brief(up));
  console.log('APK загружен');

  // 5. Иконка 512×512
  const icon = path.join(ROOT, 'assets', 'icon.png');
  if (fs.existsSync(icon)) {
    const iconRes = await api.call('POST', `/public/v1/application/${PACKAGE}/version/${versionId}/image/icon`, {
      form: formFile(icon),
    });
    console.log('Иконка:', ok(iconRes) ? 'OK' : brief(iconRes));
  }

  // 6. Скриншоты (если лежат в scripts/rustore-screens)
  const screensDir = path.join(ROOT, 'scripts', 'rustore-screens');
  if (fs.existsSync(screensDir)) {
    const files = fs
      .readdirSync(screensDir)
      .filter((f) => /\.(png|jpe?g)$/i.test(f))
      .sort();
    for (let i = 0; i < files.length; i++) {
      const res = await api.call(
        'POST',
        `/public/v1/application/${PACKAGE}/version/${versionId}/image/screenshot/PORTRAIT/${i + 1}`,
        { form: formFile(path.join(screensDir, files[i])) },
      );
      console.log(`Скриншот ${i + 1}/${files.length}:`, ok(res) ? 'OK' : brief(res));
    }
  } else {
    console.log('Скриншоты не заданы (scripts/rustore-screens/) — модерация без них не пройдёт');
  }

  // 7. Отправка на модерацию — только по явному флагу
  if (args.has('--send')) {
    const send = await api.call('POST', `/public/v1/application/${PACKAGE}/version/${versionId}/commit`, {
      query: { priorityUpdate: 0 },
    });
    if (!ok(send)) die('отправка на модерацию: ' + brief(send));
    console.log('Отправлено на модерацию, versionId =', versionId);
  } else {
    console.log('Черновик готов, на модерацию НЕ отправлен. Запустите с --send, когда всё проверено.');
  }
}

main().catch((e) => die(e?.stack ?? String(e)));
