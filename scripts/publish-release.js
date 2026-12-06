// Публикация релиза True Yieldi в ПУБЛИЧНЫЙ репозиторий trueyieldi-releases.
// Вызывается из GitHub Actions (release-apk.yml) после сборки и подписи APK.
//
// Приложение проверяет обновления через https://api.github.com/repos/
// ZVertyshkaV/trueyieldi-releases/releases/latest — репозиторий публичный,
// поэтому анонимный запрос из телефона работает без токена.
//
// Переменные окружения:
//   RELEASE_TOKEN  — PAT с правами repo (секрет репозитория yieldpulse)
//   RELEASES_REPO  — например ZVertyshkaV/trueyieldi-releases
//   APK_FILE       — путь к подписанному APK (по умолчанию TrueYieldi.apk)
const fs = require('fs');
const https = require('https');

const REPO = process.env.RELEASES_REPO || 'ZVertyshkaV/trueyieldi-releases';
const TOKEN = process.env.RELEASE_TOKEN;
const APK_FILE = process.env.APK_FILE || 'TrueYieldi.apk';

if (!TOKEN) {
  console.error('Нет секрета RELEASE_TOKEN');
  process.exit(1);
}

const app = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const version = app.expo.version;
const title =
  (JSON.parse(fs.readFileSync('changelog.json', 'utf8')).entries.find(
    (e) => e.version === version,
  ) || {}).title || `True Yieldi ${version}`;

// Тело релиза из changelog.json
const buildNotes = () => {
  const c = JSON.parse(fs.readFileSync('changelog.json', 'utf8'));
  const e = c.entries.find((x) => x.version === version) || { items: [] };
  const lines = [`**${version}**`];
  for (const it of e.items) lines.push('- ' + it);
  lines.push('');
  lines.push(`APK: https://github.com/${REPO}/releases/latest/download/TrueYieldi.apk`);
  return lines.join('\n');
};

// Простой HTTP-клиент на https
const req = (method, url, { body, headers = {}, raw } = {}) =>
  new Promise((resolve, reject) => {
    const u = new URL(url);
    const r = https.request(
      {
        method,
        hostname: u.hostname,
        path: u.pathname + u.search,
        headers: { 'User-Agent': 'release-publisher', ...headers },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          resolve({ status: res.statusCode, body: buf, headers: res.headers });
        });
      },
    );
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });

const api = (method, path, body, extra) =>
  req(method, `https://api.github.com${path}`, {
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      Authorization: `token ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      ...extra,
    },
  });

(async () => {
  const tag = `v${version}`;

  // 1. Удаляем старый релиз, если перезапускаем
  const oldRel = await api('GET', `/repos/${REPO}/releases/tags/${tag}`);
  if (oldRel.status === 200) {
    const id = JSON.parse(oldRel.body).id;
    console.log(`Удаляю старый релиз ${tag} (id=${id})`);
    await api('DELETE', `/repos/${REPO}/releases/${id}`);
  }

  // 2. Удаляем старый тег (git ref) — релиз создаст его заново
  await api('DELETE', `/repos/${REPO}/git/refs/tags/${tag}`);

  // 3. Создаём релиз (тег создастся автоматически)
  const rel = await api('POST', `/repos/${REPO}/releases`, {
    tag_name: tag,
    name: title,
    body: buildNotes(),
    draft: false,
    prerelease: false,
  });
  if (rel.status < 200 || rel.status >= 300) {
    console.error(`Не удалось создать релиз: ${rel.status} ${rel.body}`);
    process.exit(1);
  }
  const releaseId = JSON.parse(rel.body).id;
  console.log(`Релиз создан: ${tag} → ${title}`);

  // 4. Загружаем APK как ассет
  const apk = fs.readFileSync(APK_FILE);
  const upload = await req(
    'POST',
    `https://uploads.github.com/repos/${REPO}/releases/${releaseId}/assets?name=TrueYieldi.apk`,
    {
      body: apk,
      headers: {
        Authorization: `token ${TOKEN}`,
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Length': apk.length,
      },
    },
  );
  if (upload.status < 200 || upload.status >= 300) {
    console.error(`Не удалось загрузить APK: ${upload.status} ${upload.body}`);
    process.exit(1);
  }
  const asset = JSON.parse(upload.body);
  console.log(`APK загружен: ${asset.name} (${Math.round(asset.size / 1024 / 1024)} МБ)`);
  console.log(`Готово: https://github.com/${REPO}/releases/tag/${tag}`);
})().catch((e) => {
  console.error('Ошибка:', e.message);
  process.exit(1);
});
