// Патч autolinking для Expo 58 (как в .github/workflows/release-apk.yml).
// Без него сборка падает на задаче generateInlineModules.
const fs = require('fs');

const p1 = 'node_modules/expo-modules-autolinking/build/commands/autolinkingOptions.js';
let s1 = fs.readFileSync(p1, 'utf8');
const old1 =
  "'The platform that the resulting modules must support. Available options: \\\"apple\\\", \\\"android\\\"', 'apple')";
const new1 =
  "'The platform that the resulting modules must support. Available options: \\\"apple\\\", \\\"android\\\"')";
const before1 = s1.length;
s1 = s1.replace(old1, new1);
if (s1.length !== before1) {
  const opt =
    "'--project-root <projectRoot>', 'The path to the root of the project. Defaults to current working directory', process.cwd())";
  const opt2 =
    opt +
    ".option('--kotlin-files-mirror-directory <path>','tmp').option('--inline-modules-list-directory <path>','tmp').option('--watched-directories-serialized <watchedDirectories>','tmp')";
  s1 = s1.replace(opt, opt2);
  fs.writeFileSync(p1, s1);
}
console.log('options patched:', s1.length !== before1);

const p2 = 'node_modules/expo-modules-autolinking/build/commands/mirrorKotlinInlineModulesCommand.js';
let s2 = fs.readFileSync(p2, 'utf8');
const old2 = 'const watchedDirectories = JSON.parse(watchedDirectoriesSerialized);';
const new2 =
  'let watchedDirectories; try { watchedDirectories = JSON.parse(watchedDirectoriesSerialized); } catch (_) { watchedDirectories = []; }';
const before2 = s2.length;
s2 = s2.replace(old2, new2);
fs.writeFileSync(p2, s2);
console.log('mirror patched:', s2.length !== before2);
