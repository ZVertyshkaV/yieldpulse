// Собрать файлы src/ обратно в единый ALL-IN-ONE файл.
// Запуск: node scripts/build-all-in-one.js [корень-проекта] [выходной-файл]
const fs = require('fs');
const path = require('path');

const root = process.argv[2] || process.cwd();
const outFile = process.argv[3] || path.join(root, 'TrueYieldi-ALL-IN-ONE.ts');

const ORDER = [
  'src/types.ts',
  'src/theme.ts',
  'src/utils/format.ts',
  'src/utils/instruments.ts',
  'src/api/mock.ts',
  'src/api/storage.ts',
  'src/api/client.ts',
  'src/styles.ts',
  'src/components/ui.tsx',
  'src/screens/PortfolioScreen.tsx',
  'src/screens/AnalyticsScreen.tsx',
  'src/screens/SettingsScreen.tsx',
  'App.tsx',
  'index.ts',
  'src/api/crypto.ts',
  'src/components/Crypto.tsx',
  'src/screens/PositionDetail.tsx',
  'src/components/Dialog.tsx',
  'src/legal.ts',
  'src/api/goal.ts',
  'src/api/updater.ts',
  'src/screens/GoalScreen.tsx',
];

const ANNOTATIONS = {
  'src/api/client.ts': '  <<< ГЛАВНЫЙ ФАЙЛ: сеть и логика T-Invest',
};

const SEP = '// ' + '='.repeat(78);

const out = [];
out.push(SEP);
out.push('// True Yieldi — ВЕСЬ КОД ПРИЛОЖЕНИЯ В ОДНОМ ФАЙЛЕ');
out.push(SEP);
out.push('//');
out.push('// Приложение для просмотра портфеля Т-Инвестиций (T-Invest API).');
out.push('// Стек: React Native 0.88.1 + Expo SDK 58.1.1 + TypeScript 6.');
out.push('//');
out.push("// ВАЖНО: секции разделены заголовками '// ====' и соответствуют");
out.push('// отдельным файлам проекта. При правке в одном файле сохраняйте');
out.push('// разбивку: каждая секция — это файл по указанному пути.');
out.push('//');
out.push('// ОГЛАВЛЕНИЕ:');
ORDER.forEach((f, i) => out.push(`//   ${i + 1}. ${f}`));
out.push('');

let count = 0;
ORDER.forEach((rel, i) => {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    console.error('Пропущен (нет файла): ' + rel);
    return;
  }
  const body = fs.readFileSync(full, 'utf8').trim();
  out.push(SEP);
  out.push('// ' + (i + 1) + '. ' + rel + (ANNOTATIONS[rel] || ''));
  out.push(SEP);
  out.push('');
  out.push(body);
  out.push('');
  count++;
});

const text = out.join('\n');
fs.writeFileSync(outFile, text, 'utf8');
console.log('Собрано файлов: ' + count);
console.log('Выход: ' + outFile + ' (' + Math.round(fs.statSync(outFile).size / 1024) + ' КБ)');
