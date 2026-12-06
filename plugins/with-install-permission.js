// Config-плагин: разрешения для обновления «в один тап».
//
// Чтобы приложение само запускало установщик APK, нужно:
//   - android.permission.REQUEST_INSTALL_PACKAGES — право запросить установку;
//   - FileProvider уже настроен в Expo (expo-file-system) — дополнительно не нужен.
//
// Пользователь отдельно разрешит «Установка из неизвестных источников» для
// этого приложения; манифест лишь даёт право попросить.
const { withAndroidManifest } = require('@expo/config-plugins');

const PERMISSION = 'android.permission.REQUEST_INSTALL_PACKAGES';

module.exports = function withInstallPermission(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];

    const exists = manifest['uses-permission'].some(
      (p) => p.$ && p.$['android:name'] === PERMISSION,
    );
    if (!exists) {
      manifest['uses-permission'].push({ $: { 'android:name': PERMISSION } });
    }
    return cfg;
  });
};
