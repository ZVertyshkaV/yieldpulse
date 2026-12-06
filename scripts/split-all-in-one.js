// Разложить ALL-IN-ONE файл обратно по файлам проекта.
// Запуск: node scripts/split-all-in-one.js <путь-к-файлу> [корень-проекта]
const fs = require('fs');
const path = require('path');

const src = process.argv[2];
const root = process.argv[3] || process.cwd();
if (!src) {
  console.error('Укажите путь к ALL-IN-ONE файлу');
  process.exit(1);
}

const text = fs.readFileSync(src, 'utf8');
const lines = text.split(/\r?\n/);

// Ищем заголовки вида: "// 7. src/api/client.ts  <<< ..."
const headerRe = /^\/\/ (\d+)\. (\S+?)(\s|$)/;
const sections = [];

for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(headerRe);
  if (m) {
    sections.push({ index: Number(m[1]), file: m[2], start: i });
  }
}

if (!sections.length) {
  console.error('Секции не найдены — проверьте формат заголовков');
  process.exit(1);
}

// Тело секции начинается после строки "// =====" и заканчивается перед
// строкой "// =====" следующей секции
let written = 0;
for (let s = 0; s < sections.length; s++) {
  const cur = sections[s];
  const next = sections[s + 1];

  // Пропускаем саму строку заголовка и следующую строку из "="
  let bodyStart = cur.start + 1;
  while (bodyStart < lines.length && /^\/\/ =+$/.test(lines[bodyStart].trim())) bodyStart++;

  let bodyEnd = next ? next.start : lines.length;
  // Отрезаем заголовок следующей секции: он состоит из трёх строк "=====",
  // текста и ещё "====="
  if (next) {
    while (bodyEnd > bodyStart && /^\s*$/.test(lines[bodyEnd - 1])) bodyEnd--;
  }

  const body = lines.slice(bodyStart, bodyEnd).join('\n').trimEnd();
  const target = path.join(root, cur.file.replace(/\//g, path.sep));

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, body + '\n', 'utf8');
  written++;
  console.log(`  ${cur.file}  (${body.split('\n').length} строк)`);
}

console.log(`\nРазложено файлов: ${written}`);
