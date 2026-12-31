const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const helperPath = path.join(root, 'src/api/secure-store-key.ts');
const helperSource = fs.readFileSync(helperPath, 'utf8');
const compiled = ts.transpileModule(helperSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const helperModule = { exports: {} };
vm.runInNewContext(compiled, { module: helperModule, exports: helperModule.exports });
const { profileTokenStorageKey } = helperModule.exports;

const ids = ['main', 'profile-123', 'portfolio:primary', 'profile.with.dots', 'Портфель №1', '😀'];
const seen = new Set();
for (const id of ids) {
  const key = profileTokenStorageKey(id);
  if (!/^[A-Za-z0-9._-]+$/.test(key)) throw new Error('Недопустимый SecureStore key для ID: ' + id);
  if (seen.has(key)) throw new Error('Коллизия SecureStore key для ID: ' + id);
  seen.add(key);
  if (profileTokenStorageKey(id) !== key) throw new Error('Ключ не детерминирован для ID: ' + id);
}
let emptyRejected = false;
try { profileTokenStorageKey(''); } catch { emptyRejected = true; }
if (!emptyRejected) throw new Error('Пустой ID должен отклоняться');

const secureStoreFiles = [
  ['src/api/storage.ts', ['TOKEN_KEY']],
  ['src/api/vault.ts', ['VAULT_KEY', 'BIOMETRIC_FLAG', 'GATE_KEY', 'GATE_PIN_KEY', 'GATE_TOKEN_KEY']],
];
for (const [file, names] of secureStoreFiles) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  for (const name of names) {
    const match = source.match(new RegExp('const\\s+' + name + '\\s*=\\s*[\'"]([^\'"]+)[\'"]'));
    if (!match) throw new Error('Не найден ключ ' + name + ' в ' + file);
    if (!/^[A-Za-z0-9._-]+$/.test(match[1])) throw new Error('Недопустимый SecureStore key ' + name + ': ' + match[1]);
  }
}
const profilesSource = fs.readFileSync(path.join(root, 'src/api/profiles.ts'), 'utf8');
if ((profilesSource.match(/profileTokenStorageKey\(id\)/g) || []).length !== 3) {
  throw new Error('Сохранение, чтение и удаление должны использовать один генератор ключа профиля');
}
if (profilesSource.includes('profile-token:')) throw new Error('Обнаружен старый недопустимый ключ с двоеточием');

console.log('SecureStore key validation OK: all known keys valid; profile IDs encoded safely.');
