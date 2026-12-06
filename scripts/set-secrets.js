// Загрузка секретов подписи в GitHub Actions через API.
// Ключ хранится в секретах репозитория и НЕ попадает в код или репозиторий.
// Запуск: node scripts/set-secrets.js <github-token>
//
// GitHub шифрует секреты через libsodium sealed box (Curve25519 + XSalsa20),
// а не RSA. Встроенный crypto здесь не подходит — нужен tweetnacl.
const fs = require('fs');
const https = require('https');
const path = require('path');

const REPO = 'ZVertyshkaV/yieldpulse';
const token = process.argv[2];
if (!token) {
  console.error('Укажите GitHub-токен: node scripts/set-secrets.js <token>');
  process.exit(1);
}

const api = (method, url, body) =>
  new Promise((resolve, reject) => {
    const req = https.request(
      {
        method,
        hostname: 'api.github.com',
        path: url,
        headers: {
          Authorization: `token ${token}`,
          'User-Agent': 'set-secrets',
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(data ? JSON.parse(data) : {});
          } else {
            reject(new Error(`${res.statusCode}: ${data}`));
          }
        });
      },
    );
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });

// libsodium sealed box: SenderKey(32 случайных байта) -> для получателя
// NaCl sealed box = ephemKeyPair + crypto_box(ephemPriv, recipientPub)
const sealBox = async (publicKeyB64, value) => {
  const sodium = require('libsodium-wrappers');
  await sodium.ready;
  const rawKey = Buffer.from(publicKeyB64, 'base64');
  const sealed = sodium.crypto_box_seal(Buffer.from(value, 'utf8'), rawKey);
  return Buffer.from(sealed).toString('base64');
};

(async () => {
  const ksPath = path.join(__dirname, '..', 'keystore', 'yieldpulse-release.jks');
  if (!fs.existsSync(ksPath)) {
    console.error('Не найден keystore/yieldpulse-release.jks');
    process.exit(1);
  }
  const keystoreB64 = fs.readFileSync(ksPath).toString('base64');

  const { key_id: keyId, key: rawKey } = await api(
    'GET',
    `/repos/${REPO}/actions/secrets/public-key`,
  );

  const secrets = {
    KEYSTORE_BASE64: keystoreB64,
    KEYSTORE_PASSWORD: 'yieldpulse2026',
    KEY_ALIAS: 'yieldpulse',
  };

  for (const [name, value] of Object.entries(secrets)) {
    const encrypted = await sealBox(rawKey, value);
    await api('PUT', `/repos/${REPO}/actions/secrets/${name}`, {
      encrypted_value: encrypted,
      key_id: keyId,
    });
    console.log(`  ${name} — загружен`);
  }
  console.log('\nСекреты подписи установлены');
})().catch((e) => {
  console.error('Ошибка:', e.message);
  process.exit(1);
});
