/**
 * Проверка RuStore: перечисление версий и статусов через Publishing API.
 * Только чтение, ничего не меняет.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.env.NODE_EXTRA_CA_CERTS ||= path.join(ROOT, 'scripts', 'russian_trusted_root_ca.crt');

const envPath = path.join(ROOT, '.env.rustore');
for (const raw of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const line = raw.trim();
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
}

const PACKAGE = 'com.vertyshka.trueyieldi';
const ts = new Date().toISOString().slice(0, 23) + '+00:00';
const key = crypto.createPrivateKey({
  key: Buffer.from(process.env.RUSTORE_PRIVATE_KEY, 'base64'),
  format: 'der',
  type: 'pkcs8',
});
const signature = crypto
  .sign('sha512', Buffer.from(`${process.env.RUSTORE_KEY_ID}${ts}`, 'utf8'), {
    key,
    padding: crypto.constants.RSA_PKCS1_PADDING,
  })
  .toString('base64');

const authRes = await fetch('https://public-api-m.rustore.ru/public/auth/', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ keyId: process.env.RUSTORE_KEY_ID, timestamp: ts, signature }),
});
const auth = await authRes.json();
if (!auth.body?.jwe) {
  console.error('auth failed', JSON.stringify(auth).slice(0, 300));
  process.exit(1);
}
const token = auth.body.jwe;
console.log('auth OK');

for (const [page, size] of [[0, 20], [1, 20]]) {
  const res = await fetch(
    `https://public-api.rustore.ru/public/v1/application/${PACKAGE}/version?page=${page}&size=${size}`,
    { headers: { 'Public-Token': token } },
  );
  const body = await res.json();
  const list = body.body?.content ?? [];
  for (const v of list) {
    console.log(
      `id=${v.versionId} code=${v.versionCode} name=${v.versionName ?? '-'} status=${v.versionStatus}` +
        ` createdAt=${v.createdAt ?? v.updateTime ?? '-'}`,
    );
  }
  console.log(`-- page ${page}: total=${body.body?.totalElements} --`);
  if (page >= (body.body?.totalPages ?? 1) - 1) break;
}
