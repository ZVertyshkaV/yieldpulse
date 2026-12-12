// Сгенерировать публичные документы (privacy.md, terms.md) из src/legal.ts.
// Нужны для RuStore: там требуются URL на политику и соглашение.
// Запуск: node scripts/gen-legal-docs.js
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');

// Транспилируем TypeScript в CommonJS, чтобы прочитать константы
const tmp = path.join(root, '.legal-build.cjs');
execSync(
  `npx esbuild src/legal.ts --bundle --format=cjs --platform=node --outfile="${tmp}"`,
  { cwd: root, stdio: 'inherit' },
);

const L = require(tmp);
fs.unlinkSync(tmp);

const outDir = path.join(root, 'docs');
fs.mkdirSync(outDir, { recursive: true });

const write = (file, title, paragraphs) => {
  // Дата вступления в силу и номер редакции — из legal.ts, чтобы не разъезжались
  const subtitle = L.DOC_SUBTITLE ? `**${L.DOC_SUBTITLE}**\n\n` : '';
  const text =
    `# ${title}\n\n` +
    subtitle +
    paragraphs.join('\n\n') +
    '\n';
  fs.writeFileSync(path.join(outDir, file), text, 'utf8');
  console.log(`  ${file} — ${Buffer.byteLength(text)} байт`);
};

write('privacy.md', L.PRIVACY_TITLE, L.PRIVACY_TEXT);
write('terms.md', L.TERMS_TITLE, L.TERMS_TEXT);

console.log(`\nГотово. Файлы в ${outDir}`);
console.log('Загрузите их в GitHub Gist и возьмите Raw-ссылки для RuStore.');
