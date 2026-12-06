# True Yieldi — чек-лист релиза

## Перед релизом
- [ ] `npm run typecheck` — нет ошибок TS
- [ ] `npm run lint` — нет предупреждений
- [ ] `app.json` — версия и versionCode синхронизированы с `App.tsx` (APP_VERSION)
- [ ] `changelog.json` — запись для новой версии с заголовком `title` и массивом `items`
- [ ] Токен Т-Инвестиций работает (проверка в настройках)
- [ ] APK устанавливается на чистое устройство

## Релиз
```bash
# Обновить версию в трёх местах:
# app.json: version + android.versionCode
# App.tsx: const APP_VERSION = 'x.y.z'
# changelog.json: добавить запись в начало entries[]
```

```bash
git add -A
git commit -m "x.y.z: краткое описание"
git tag vx.y.z
git push origin main && git push origin vx.y.z
```

GitHub Actions автоматически:
1. Собирает APK (build-apk.yml)
2. Подписывает ключом из секретов (release-apk.yml)
3. Публикует в **публичный** репо `ZVertyshkaV/trueyieldi-releases`

## После релиза
- [ ] Проверить анонимный доступ: `curl -I https://github.com/ZVertyshkaV/trueyieldi-releases/releases/latest/download/TrueYieldi.apk`
- [ ] Проверить API: `curl https://api.github.com/repos/ZVertyshkaV/trueyieldi-releases/releases/latest`
- [ ] Протестировать кнопку «Обновить» в приложении

## Секреты в GitHub (репозиторий yieldpulse)
- `KEYSTORE_BASE64` — base64 keystore
- `KEYSTORE_PASSWORD` — пароль keystore
- `KEY_ALIAS` — alias ключа
- `RELEASE_TOKEN` — PAT с правами `repo` для публикации в trueyieldi-releases

## Ключ подписи
Файл: `keystore/yieldpulse-release.jks` (alias `yieldpulse`, pass `yieldpulse2026`)
Хранится локально и в секрете GitHub. **Не коммитить!**
