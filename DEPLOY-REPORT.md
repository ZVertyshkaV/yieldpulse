> **Исторический отчёт от 23 декабря 2026 года.** Этот документ описывает старый снимок проекта и не отражает актуальную ветку/версию. Текущее состояние 3.0.1 находится в `redesign/3.0`; используйте `README.md`, `RELEASE.md` и `AUDIT-REPORT-3.0.md`.

# True Yieldi — Отчёт о деплое

## 1. Что изменено

### Созданные файлы
- `.github/workflows/ci.yml` — GitHub Actions CI для проверки TypeScript, ESLint и экспорта JS bundle
- `.github/workflows/build-apk.yml` — сборка Debug APK (предупреждения о LF/CRLF игнорируются)
- `.github/workflows/release-apk.yml` — сборка подписанного Release APK и публикация в `ZVertyshkaV/trueyieldi-releases`

### Полученные улучшения (из origin/main)
- Патч для expo-modules-autolinking (fix для JSON.parse при пустом списке Kotlin)
- Добавлены gradle.properties для react-native-platform-components (minSdk/compileSdk/targetSdk)
- В build-apk.yml: только release сборка (debug убрана), улучшена оптимизация
- В release-apk.yml: автоматическая подпись APK, публикация в публичный репозиторий trueyieldi-releases

### Текущая версия
- `app.json` version: **2.1.5**
- `app.json` android.versionCode: **39**

## 2. Реализованные функции

### ✅ Проверено и работоспособно
- **TypeScript typecheck** — без ошибок
- **ESLint** — без ошибок и предупреждений
- **Экспорт JS bundle** — успешно (`dist/expo/App.*.js`, 2.8MB)
- **Workflow файлы** — CI, build-apk, release-apk настроены
- **Git remote** — `https://github.com/ZVertyshkaV/yieldpulse.git`
- **Keystore** — `keystore/yieldpulse-release.jks` существует
- **Сертификат** — `certs/russian_trusted_ca.pem` существует
- **Changelog** — `changelog.json` содержит запись для версии 2.1.5

### ⚠️ Требует действий пользователя
- **GitHub Secrets** — не настроены (gh CLI не установлен локально, но настройки описаны ниже)
- **Подписанный APK** — не собран (нужны secrets)
- **Релизная публикация** — не запущена (нужны secrets и tag)

## 3. Что проверено

### Команды и результаты
```bash
npm ci --legacy-peer-deps                    # Установлено 767 пакетов, 22 уязвимости
npm run typecheck                            # ✅ 0 ошибок
npm run lint                                  # ✅ 0 предупреждений
npx expo export --platform android            # ✅ JS bundle экспортирован (2.8MB)
git remote -v                                 # origin/https://github.com/ZVertyshkaV/yieldpulse.git
git log -5 --oneline                          # Последние коммиты: gradle.properties, version badge, сборка
```

### Статус репозитория
- Branch: `main`
- Remote: `https://github.com/ZVertyshkaV/yieldpulse.git`
- Status: чистый (все изменения применены из origin/main)
- CI workflows: настроены, но ещё не запускались (нет коммитов в main)

## 4. APK / AAB / JS Bundle

### JS Bundle
- **Файл:** `dist/expo/App.*.js`
- **Размер:** ~2.8MB
- **Путь:** `C:\Users\VIP KAZAX\Documents\deepseek-harness\default-workspace\yieldpulse\dist\expo\`
- **Статус:** ✅ экспортирован локально

### APK
- **Debug APK:** не собран (workflow есть, но не запускался)
- **Release APK:** не собран (нужны секреты и release workflow)
- **AAB:** не собран

## 5. Где лежит готовый APK / Actions artifact / release URL

### Локально
- **JS Bundle:** `dist/expo/`
- **Keystore:** `keystore/yieldpulse-release.jks`

### В GitHub Actions
- **Workflows:** `.github/workflows/ci.yml`, `build-apk.yml`, `release-apk.yml`
- **Artifacts:** не создавались (нет коммитов, триггеров)
- **Release URL:** `https://github.com/ZVertyshkaV/trueyieldi-releases/releases/latest/download/TrueYieldi.apk` — пока не существует (нужен релиз)

## 6. Ветка, коммит и tag

### Git
- **Ветка:** `main`
- **Последний коммит:** `a9ef004 chore: gradle.properties local`
- **Tag:** отсутствует (нет релиза v2.1.5)
- **Push:** уже выполнен (проект синхронизирован с origin/main)

### Tag для релиза
Для релиза нужно создать тег:
```bash
git tag v2.1.5
git push origin v2.1.5
```

## 7. GitHub Secrets — какие ожидаются

### Обязательные для Release APK workflow
Имена секретей (никаких значений не показано):

1. `KEYSTORE_BASE64` — base64-encoded keystore file
2. `KEYSTORE_PASSWORD` — пароль keystore
3. `KEY_PASSWORD` — пароль ключа подписи
4. `KEY_ALIAS` — alias ключа подписи
5. `RELEASE_TOKEN` — токен для публикации в `ZVertyshkaV/trueyieldi-releases` (fine-grained, минимальные права)

### Как установить через GitHub CLI (если gh доступен)
```bash
base64 -w 0 /secure/path/release-key.jks | gh secret set KEYSTORE_BASE64 --repo ZVertyshkaV/yieldpulse
printf '%s' "$KEYSTORE_PASSWORD" | gh secret set KEYSTORE_PASSWORD --repo ZVertyshkaV/yieldpulse
printf '%s' "$KEY_PASSWORD" | gh secret set KEY_PASSWORD --repo ZVertyshkaV/yieldpulse
printf '%s' "$KEY_ALIAS" | gh secret set KEY_ALIAS --repo ZVertyshkaV/yieldpulse
printf '%s' "$RELEASE_TOKEN" | gh secret set RELEASE_TOKEN --repo ZVertyshkaV/yieldpulse
```

### Как установить через веб-интерфейс
1. Репозиторий: `ZVertyshkaV/yieldpulse`
2. Settings → Secrets and variables → Actions
3. New repository secret → имя и значение

## 8. Что осталось проверить на физическом Android-телефоне

### Функциональность
- [ ] Вход с токеном (с поддержкой `_`, `-`, `.`)
- [ ] Биометрия (если включена)
- [ ] Смена портфеля
- [ ] Просмотр позиции и вкладка «Обзор» (P/E, P/B, выручка, прибыль, дивиденды, долг/EBITDA)
- [ ] Аналитика доходности по активам
- [ ] Прогноз дивидендов и купонов (1/3/5 лет)
- [ ] Финансовый календарь
- [ ] Распределение портфеля (валюты, отрасли, типы активов)
- [ ] Криптоаналитика (watchlist, свечи)
- [ ] Тёмная / стеклянная темы
- [ ] Настройки (палитра, переключатели Material 3)
- [ ] Уведомления (если включены)

### Проверка APK
- [ ] Установка APK из GitHub Releases
- [ ] Разрешения (интернет, состояние сети)
- [ ] Работа без интернета (cached snapshot)
- [ ] TalkBack и доступность
- [ ] Reduce Motion

## 9. Ограничения точности

### Модельные дивиденды
- Используются 3 года истории выплат
- Годовая динамика ограничена ±10%
- Горизонт данных до 2035 года
- Объявленные выплаты имеют приоритет над модельными
- Дубли убираются

### Купоны
- Прогнозируются только по реально загруженному графику облигации
- Не экстраполируются недоступные купоны
- Не выдаются за объявленные

### Крипто
- CoinGecko watchlist (котировки наблюдаемых монет)
- Нет персональной доходности, общего баланса или алертов
- Нет количества и цены входа пользователя

### Уведомления
- Срабатывают только после успешного обновления данных в приложении
- Без серверного компонента или поддерживаемого фонового мониторинга — не круглосуточное слежение
- Текст уведомления уточняет, что изменение отсчитано от прошлого успешного обновления

### Отрасль/валюта/тип актива
- «Не указано» не должны пропадать из суммы распределения

## 10. Что НЕ готово к production

### Требует действий пользователя
1. **GitHub Secrets** — нужно установить 5 секретей для сборки подписанного APK
2. **Подписанный Release APK** — нужно запустить release workflow (git push tag v2.1.5)
3. **Тестирование на физическом устройстве** — не проводилось
4. **Релизная публикация** — не запущена (нужен tag и секреты)

### Не проверено
- CI workflows не запускались (нет новых коммитов в main)
- Сборка APK на Android (только локальная проверка typecheck/lint/export)
- Подпись APK (нужны секреты)
- Публикация в trueyieldi-releases (нужны секреты и tag)

### Не скрываемые ограничения
- Модельные дивиденды — это прогноз, не гарантия
- Крипто watchlist — нет персонального учёта
- Уведомления — только после обновления приложения

---

## Следующие шаги для релиза

1. **Подготовить keystore и токены** — предоставить файл keystore и данные подписи
2. **Установить GitHub Secrets** — через CLI или веб-интерфейс
3. **Создать тег релиза** — `git tag v2.1.5 && git push origin v2.1.5`
4. **Запустить release workflow** — автоматически соберет APK, подпишет и опубликует в trueyieldi-releases
5. **Установить APK на телефон** — скачать из GitHub Releases
6. **Провести тестирование** — проверить все функции на физическом устройстве
7. **Если всё ок** — сделать коммит в основной ветке, проверить CI и снова сделать релиз

---

**Дата отчёта:** 2026-12-23
**Статус проекта:** код готов, workflow настроены, но APK не собран (нужны секреты)
