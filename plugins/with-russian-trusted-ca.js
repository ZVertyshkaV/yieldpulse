// Expo config-плагин: добавляет российский доверенный сертификат (Минцифры)
// в сетевую конфигурацию Android.
//
// Зачем: invest-public-api.tbank.ru отдаёт сертификат от «Russian Trusted Sub CA»
// (Минцифры). Его корня нет в стандартном хранилище Android, поэтому запрос
// обрывается на проверке TLS ещё до отправки — приложение решает, что сети нет.
//
// Плагин:
//   1) копирует certs/russian_trusted_ca.pem в android/app/src/main/res/raw/
//   2) генерирует res/xml/network_security_config.xml с дополнительным trust-anchor
//   3) прописывает android:networkSecurityConfig в AndroidManifest.xml
//
// Идемпотентен: при повторном prebuild не дублирует атрибут.

const fs = require('fs');
const path = require('path');

const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');

const RES_RAW = 'app/src/main/res/raw';
const RES_XML = 'app/src/main/res/xml';
const PEM_NAME = 'russian_trusted_ca';
const CONFIG_NAME = 'network_security_config';

const NETWORK_CONFIG = `<?xml version="1.0" encoding="utf-8"?>
<!--
  Доверяем сертификаты Минцифры (Russian Trusted Root/Sub CA) дополнительно к системным.
  Без этого TLS-соединение с invest-public-api.tbank.ru не устанавливается.
-->
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
            <certificates src="@raw/${PEM_NAME}" />
        </trust-anchors>
    </base-config>
</network-security-config>
`;

function copyCertificates(projectRoot) {
  const src = path.join(projectRoot, 'certs', 'russian_trusted_ca.pem');
  if (!fs.existsSync(src)) {
    console.warn('[with-russian-trusted-ca] Не найден файл certs/russian_trusted_ca.pem — пропускаю');
    return;
  }
  const rawDir = path.join(projectRoot, 'android', RES_RAW);
  const xmlDir = path.join(projectRoot, 'android', RES_XML);

  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(xmlDir, { recursive: true });

  fs.copyFileSync(src, path.join(rawDir, `${PEM_NAME}.pem`));
  fs.writeFileSync(path.join(xmlDir, `${CONFIG_NAME}.xml`), NETWORK_CONFIG, 'utf8');
}

module.exports = function withRussianTrustedCa(config) {
  // Шаг 1: файлы ресурсов
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      copyCertificates(cfg.modRequest.projectRoot);
      return cfg;
    },
  ]);

  // Шаг 2: атрибут в манифесте
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (!app) return cfg;

    const attrName = 'android:networkSecurityConfig';
    const existing = app.$?.[attrName];
    if (!existing || !existing.includes(CONFIG_NAME)) {
      app.$ = app.$ || {};
      app.$[attrName] = `@xml/${CONFIG_NAME}`;
    }
    return cfg;
  });

  return config;
};
