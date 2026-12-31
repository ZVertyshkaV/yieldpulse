const fs = require('node:fs');
const path = require('node:path');

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
const app = readJson('app.json').expo;
const pkg = readJson('package.json');
const lock = readJson('package-lock.json');
const changelog = readJson('changelog.json');
const errors = [];

const version = app?.version;
const versionCode = app?.android?.versionCode;
if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
  errors.push('app.json: expo.version must be a semantic x.y.z version');
}
if (pkg.version !== version) errors.push('package.json version does not match app.json');
if (lock.version !== version) errors.push('package-lock.json root version does not match app.json');
if (lock.packages?.['']?.version !== version) errors.push('package-lock.json packages[""] version does not match app.json');
if (!Number.isInteger(versionCode) || versionCode < 1) errors.push('app.json: android.versionCode must be a positive integer');
if (changelog.version !== version) errors.push('changelog.json version does not match app.json');
if (!Array.isArray(changelog.items) || changelog.items.length === 0) errors.push('changelog.json top-level items must be a non-empty array');
const entry = Array.isArray(changelog.entries) ? changelog.entries.find((item) => item?.version === version) : null;
if (!entry || typeof entry.title !== 'string' || !entry.title.trim() || !Array.isArray(entry.items) || entry.items.length === 0) {
  errors.push('changelog.json must contain a title and non-empty items for the current version');
}

if (errors.length) {
  console.error('Release metadata validation failed:');
  for (const error of errors) console.error(' - ' + error);
  process.exit(1);
}
console.log('Release metadata OK: True Yieldi ' + version + ' (Android versionCode ' + versionCode + ')');
