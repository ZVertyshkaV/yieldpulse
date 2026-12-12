// Сгенерировать HTML-версии документов для GitHub Pages.
// Запуск: node scripts/gen-legal-html.js
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
const tmp = path.join(root, '.legal-build.cjs');

execSync(
  `npx esbuild src/legal.ts --bundle --format=cjs --platform=node --outfile="${tmp}"`,
  { cwd: root, stdio: 'inherit' },
);
const L = require(tmp);
fs.unlinkSync(tmp);

const outDir = path.join(root, 'docs');

const esc = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const page = (title, paragraphs) => `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — True Yieldi</title>
<style>
  :root { color-scheme: dark; }
  body {
    margin: 0;
    padding: 24px 16px 64px;
    background: #0B0E11;
    color: #E8EAED;
    font: 16px/1.65 -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  }
  main { max-width: 720px; margin: 0 auto; }
  h1 { font-size: 26px; line-height: 1.25; margin: 0 0 8px; color: #fff; }
  .meta { color: #8B95A5; font-size: 14px; margin-bottom: 28px; }
  p { margin: 0 0 16px; }
  strong { color: #fff; }
  footer {
    margin-top: 40px; padding-top: 16px;
    border-top: 1px solid #232A31;
    color: #6B7280; font-size: 13px;
  }
  a { color: #E8B44C; }
</style>
</head>
<body>
<main>
  <h1>${esc(title)}</h1>
  <div class="meta">True Yieldi · ${esc(L.DOC_SUBTITLE || 'Дата вступления в силу: 6 декабря 2026 г.')}</div>
${paragraphs.map((p) => '  <p>' + esc(p) + '</p>').join('\n')}
  <footer>
    True Yieldi не является инвестиционной рекомендацией и не связано с Т-Банком.
    Поддержка: <a href="mailto:${L.SUPPORT_EMAIL}">${L.SUPPORT_EMAIL}</a>
  </footer>
</main>
</body>
</html>
`;

const writeHtml = (file, title, paragraphs) => {
  const html = page(title, paragraphs);
  fs.writeFileSync(path.join(outDir, file), html, 'utf8');
  console.log(`  ${file} — ${Buffer.byteLength(html)} байт`);
};

writeHtml('privacy.html', L.PRIVACY_TITLE, L.PRIVACY_TEXT);
writeHtml('terms.html', L.TERMS_TITLE, L.TERMS_TEXT);

// Индексная страница со ссылками на оба документа
const index = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>True Yieldi — документы</title>
<style>
  body { margin:0; padding:48px 16px; background:#0B0E11; color:#E8EAED;
         font:16px/1.65 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; }
  main { max-width:520px; margin:0 auto; }
  h1 { font-size:24px; margin:0 0 24px; }
  a { display:block; padding:16px; margin-bottom:12px; background:#161A1E;
      border:1px solid #232A31; border-radius:12px; color:#E8B44C;
      text-decoration:none; font-weight:600; }
  a:hover { border-color:#E8B44C; }
  p { color:#8B95A5; font-size:14px; }
</style>
</head>
<body>
<main>
  <h1>True Yieldi</h1>
  <a href="privacy.html">Политика конфиденциальности</a>
  <a href="terms.html">Пользовательское соглашение</a>
  <p>Поддержка: ${L.SUPPORT_EMAIL}</p>
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(outDir, 'index.html'), index, 'utf8');
console.log(`  index.html — ${Buffer.byteLength(index)} байт`);
console.log(`\nГотово. Файлы в ${outDir}`);
