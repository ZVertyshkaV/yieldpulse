# True Yieldi 📈

> Портфель Т-Инвестиций в кармане: стоимость, доходность, дивиденды, купоны,
> прогноз пассивного дохода и криптовалюты — в одном Android-приложении.

[![Версия](https://img.shields.io/badge/версия-3.0.1-blue)](./app.json)
[![Expo](https://img.shields.io/badge/Expo%20SDK-58-black)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB)](https://reactnative.dev)
[![APK](https://img.shields.io/badge/скачать-APK-success)](https://github.com/ZVertyshkaV/trueyieldi-releases/releases/latest/download/TrueYieldi.apk)
[![RuStore](https://img.shields.io/badge/RuStore-Готов-orange)](./RUSTORE.md)

**[Скачать последнюю версию APK](https://github.com/ZVertyshkaV/trueyieldi-releases/releases/latest/download/TrueYieldi.apk)** ·
[Политика конфиденциальности](https://zvertyshkav.github.io/trueyieldi-releases/privacy.html) ·
[Пользовательское соглашение](https://zvertyshkav.github.io/trueyieldi-releases/terms.html)

---

## Зачем это приложение

True Yieldi показывает ваш брокерский счёт в Т-Инвестициях без лишнего:
сколько стоит портфель, сколько он приносит, какие выплаты ждут впереди
и когда пассивный доход достигнет нужной суммы.

Приложение работает **только на чтение** — токен не даёт права покупать,
продавать или выводить деньги. Токен и настройки хранятся на устройстве,
серверов разработчика нет. Код доступа необязателен: его можно не задавать.

## Что внутри

| Экран | Что можно сделать |
|---|---|
| **Портфель** | Стоимость, прибыль, история за 7 дней — всё время. Интерактивный график: палец — цена на дату, два пальца — диапазон |
| **Позиция** | Свечной график OHLC, операции, купоны и дивиденды по бумаге, справочная информация |
| **Аналитика** | Доходность, лучшая и худшая позиция, теплокарта, календарь выплат, график дохода за 6/12/24 месяца |
| **Цель** | Когда портфель начнёт приносить нужный доход: прогноз на 12 лет, инфляция, пополнения и **своя дата цели** отдельным бейджем |
| **Настройки** | Токен, темы, 16 акцентных цветов, размер текста, Material You, порядок вкладок, обновление и документы |

Дополнительно:

- **Криптовалюты** — BTC, ETH и любые монеты CoinGecko, график до 1 года, в ₽ или $.
- **Глазик** — скрыть все суммы одним нажатием.
- **Демо-режим** — мгновенный вход без токена и кода доступа.
- **Необязательный PIN** — дополнительная блокировка реального портфеля; его можно включить или отключить в настройках.
- **Экспорт CSV** — через системное меню «Поделиться».
- **Обновления** — проверка версии и переход на страницу релиза в браузере.

## Технологии

| Компонент | Версия |
|---|---|
| React Native | 0.88.1 |
| Expo SDK | 58.1.1 |
| React | 19.3.0 |
| TypeScript | 6.0 |
| react-native-svg | 15.16.0 |
| Минимальный Android | 7.0 (API 24) |
| Целевой Android | 16 (API 36) |

Архитектура — New Architecture, сборка — Development Build. Expo Go не подойдёт:
в проекте есть локальный нативный модуль для стекла и Material You.

## Быстрый старт

```bash
npm install
npx expo prebuild --platform android --no-install
npm run typecheck
npm run apk
```

Запуск в разработке:

```bash
npx expo prebuild --platform android --no-install
npx expo run:android
```

> **Почему не Expo Go.** В `modules/liquid-glass` есть Kotlin-код: AGSL-шейдер
> для Android 13+ и чтение системной палитры Material You. Нужен Development Build:
> `npx expo run:android` или `eas build --profile development --platform android`.
> После изменения Kotlin пересоберите приложение — перезапуска Metro недостаточно.
>
> **После `expo prebuild`** папка `android/` создаётся заново, а
> `android/local.properties` удаляется. Если Gradle пишет «SDK location not found»,
> создайте файл заново:
> `sdk.dir=C\:\\Users\\<вы>\\AppData\\Local\\Android\\Sdk`
> или задайте `ANDROID_HOME`.

## Структура

```text
src/
├── api/
│   ├── client.ts      # T-Invest API: портфель, история, инструменты, доход
│   ├── crypto.ts      # CoinGecko: любые монеты, поиск, кэш
│   ├── goal.ts        # Прогноз достижения цели
│   ├── updater.ts     # Проверка версии и открытие страницы релиза
│   ├── storage.ts     # Токен (SecureStore) + настройки (AsyncStorage)
│   └── mock.ts        # Демо-данные
├── components/
│   ├── ui.tsx         # Графики с жестами, кольцевая диаграмма, Sparkline
│   ├── IncomeChart.tsx # Доход по месяцам: 6/12/24, тренд, подсказка
│   ├── glass/         # LiquidGlass, подложка, цвета Material You
│   ├── Crypto.tsx     # Блок криптовалют
│   └── Dialog.tsx     # Свои диалоги вместо системных Alert
├── screens/           # Портфель, аналитика, цель, позиция, настройки
├── utils/             # Форматирование, типы бумаг, иконки
├── types.ts           # Типы данных
├── theme.ts           # Палитры и вычисление контрастного текста
├── styles.ts          # Стили, пересобираемые при смене темы
└── legal.ts           # Политика конфиденциальности и соглашение

modules/
└── liquid-glass/      # Локальный Expo-модуль: AGSL + Material You (Kotlin)
```

## Стекло и Material You

`src/components/glass/LiquidGlass.tsx` — единый компонент для всех версий:

- **Android 13+ (API 33)** — нативный AGSL `RuntimeShader`: оттенок, диагональный
  блик, хроматическая дисперсия и светлая кромка.
- **Android 12 (API 31–32)** — `expo-blur` + слой Material You.
- **Android 7–11 (API 24–30)** — без размытия: полупрозрачная заливка и градиент,
  чтобы старые устройства не тормозили.
- **iOS** — `expo-blur` (`UIBlurEffect`).

Material You читает `android.R.color.system_accent1_*`, `system_accent2_*` и
`system_neutral1_*` на Android 12+. Если прошивка не отдаёт ресурсы — остаётся
акцент, выбранный вручную. Включается в **Настройки → Внешний вид**.

Честное ограничение Android: публичного API «захватить фон под View и исказить»
нет. Поэтому шейдер процедурный — он рисует правдоподобное стекло, а не
преломляет реальный контент под карточкой.

## Сборка и релиз

CI работает на GitHub Actions:

1. `build-apk.yml` — собирает APK на каждый push в `main`.
2. `release-apk.yml` — на тег `v*`: собирает, подписывает release-ключом
   и публикует в **публичный** репозиторий
   [`ZVertyshkaV/trueyieldi-releases`](https://github.com/ZVertyshkaV/trueyieldi-releases).

Релиз:

```bash
git tag v1.7.7
git push origin main
git push origin v1.7.7
```

Перед тегом обязательно:

- поднять `version` и `versionCode` в `app.json`;
- синхронизировать версию в `package.json` и `package-lock.json`;
- добавить запись в `changelog.json` — из неё собирается тело релиза;
- обновить бейдж версии в README и `versionCode` в `RUSTORE.md`.

> **Важно:** workflow берёт версию из `app.json`, а не из имени тега. Если тег
> и `app.json` расходятся, релиз опубликуется с версией из `app.json`.

`npm run apk` собирает **локальный** release APK с debug-подписью — он годится
для проверки, но не для публикации. CI пересобирает и подписывает APK
release-ключом из секретов.

## RuStore и разрешения

Инструкция по публикации — в [RUSTORE.md](./RUSTORE.md).

В релизном манифесте остаются только безопасные разрешения:

| Разрешение | Зачем |
|---|---|
| `INTERNET`, `ACCESS_NETWORK_STATE` | Запросы к API Т-Инвестиций и CoinGecko |
| `VIBRATE` | Тактильный отклик |
| `USE_BIOMETRIC`, `USE_FINGERPRINT` | Разблокировка защищённого хранилища токена |

Заблокированы через `android.blockedPermissions`:

- `REQUEST_INSTALL_PACKAGES` — не запрашивается вообще;
- `SYSTEM_ALERT_WINDOW` — приложение не рисует поверх других окон;
- `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` — CSV отдаётся через Share.

Обновление работает через браузер: приложение открывает страницу релиза, APK
скачивает и устанавливает система. Это требование модерации RuStore — приложение
не должно само запускать установщик.

## Проверка 16 КБ (Android 15)

Все `.so` в APK должны иметь выравнивание `0x4000` (16 КБ), иначе Android 15
может отказаться устанавливать приложение.

```bash
# готовый скрипт: найдёт последний APK в dist/ и zipalign из Android SDK
npm run verify:16kb

# вручную
zipalign -c -P 16 -v 4 dist/TrueYieldi-*.apk

# или через NDK
llvm-readelf -l lib/arm64-v8a/libreactnative.so | findstr LOAD
# в каждой строке LOAD должно быть 0x4000, а не 0x1000
```

APK 1.7.0 уже проверен: у всех 19 уникальных библиотек `LOAD ... 0x4000`.
После обновления NDK или зависимостей проверяйте снова.

## Безопасность

- Токен Т-Инвестиций хранится в `expo-secure-store`.
- Нет регистрации, рекламных и аналитических SDK.
- Нет серверов разработчика: все данные остаются на устройстве.
- Сертификаты Минцифры встроены (`certs/russian_trusted_ca.pem`).
- Запросы идут только к `invest-public-api.tbank.ru`, `api.coingecko.com`
  и `api.github.com`.

## Документы и поддержка

- [Политика конфиденциальности](./src/legal.ts) — в приложении: Настройки → Политика конфиденциальности.
- [Пользовательское соглашение](./src/legal.ts) — в приложении: Настройки → Пользовательское соглашение.
- Поддержка: vertyshka999@yandex.ru.

## Лицензия

Приватный проект. Все права защищены.

## Дисклеймер

Не является инвестиционной рекомендацией. Приложение не связано с Т-Банком
и не является его официальным продуктом.

---

## Для ИИ-ассистентов

> Сжатый технический контекст для кодовых ассистентов. Человеческое описание — выше.

### Проект

- **True Yieldi** — Android-клиент портфеля Т-Инвестиций. UI на русском.
- Версия: `3.0.1`, `versionCode: 40`.
- Исходники: `ZVertyshkaV/yieldpulse`.
- Публичные релизы: `ZVertyshkaV/trueyieldi-releases` (оттуда приложение проверяет обновления).
- Стек: Expo SDK `58.1.1`, React Native `0.88.1`, React `19.3.0`, TypeScript `~6.0.3`,
  New Architecture, Hermes.
- Android: `minSdk 24`, `targetSdk 36`. iOS-код есть только как fallback, проект Android-first.

### Жёсткие ограничения

- **Expo Go не поддерживается.** Локальный нативный модуль `modules/liquid-glass`
  требует Development Build.
- **`android/` — генерируемая папка.** Она в `.gitignore`, создаётся
  `expo prebuild`. Не редактируйте её как источник истины: правки делайте в
  `app.json`, config plugins, `modules/` и Kotlin-исходниках модуля.
- **Нативные зависимости** подключаются только через Expo config plugins/prebuild.
- **Не добавляйте тяжёлые библиотеки** без необходимости: графики уже на
  `react-native-svg`, стекло — на собственном модуле.
- Все пользовательские строки — на русском, стиль — 2 пробела, функциональные
  компоненты, строгая типизация.

### Команды

```bash
npm install
npm run typecheck                 # tsc --noEmit
npm run lint                      # eslint src --max-warnings 0
npx expo prebuild --platform android --no-install
npx expo run:android              # Development Build
npm run apk                       # локальный release APK (debug-подпись)
npm run verify:16kb               # проверка выравнивания .so
npx expo export --platform android --no-bytecode  # быстрая проверка JS-бандла
```

### Карта кода

| Путь | Ответственность |
|---|---|
| `App.tsx` | Загрузка данных, тема, `applyTheme`, `GlassProvider`, вкладки, обновление |
| `src/api/client.ts` | T-Invest API: портфель, история, инструменты, `fetchIncome` (24 месяца) |
| `src/api/storage.ts` | `Prefs`, токен, валидация сохранений, миграции |
| `src/api/goal.ts` | `buildGoalPlan`: прогноз дохода и достижения цели |
| `src/api/updater.ts` | `checkForUpdate` + `openUpdatePage` через `Linking` |
| `src/theme.ts` | Палитры, `withAlpha`, `luminance`, `onAccent` |
| `src/styles.ts` | `s` — стили, пересобираются в `applyTheme` |
| `src/components/glass/` | `LiquidGlass`, `GlassContext`, `useMaterialYou`, мост к модулю |
| `modules/liquid-glass/` | Kotlin: `LiquidGlassView`, `GlassRenderer33`, `MaterialYouColors` |
| `src/components/IncomeChart.tsx` | SVG-график дохода: 6/12/24, tooltip, тренд |
| `src/screens/GoalScreen.tsx` | Цель, дата цели, бейдж, параметры |
| `src/screens/AnalyticsScreen.tsx` | Аналитика и встраивание графика дохода |
| `scripts/verify-16kb.ps1` | Проверка 16 КБ выравнивания APK |

### Инварианты, которые легко сломать

1. **Тема мутабельная.** `applyTheme(dark, accent, scale, glass)` меняет модульные
   `C` и `s`. Вызывается до отрисовки экранов. Material You должен передавать
   эффективный акцент в `applyTheme`, а не статический `StyleSheet`.
2. **`LiquidGlass` опционален.** Нативный модуль подключается через
   `requireOptionalNativeModule`/`requireNativeView`. Без модуля приложение
   обязано работать на `expo-blur`/градиенте и не падать.
3. **`BlurView` на Android требует `BlurTargetView`.** `blurTarget` передаётся
   только после `targetReady`, иначе blur молча откатывается в `none`.
4. **AGSL только API 33+.** Пользовательские функции в шейдере запрещены, весь
   расчёт — в `main`. Имена uniform-переменных должны совпадать с
   `setFloatUniform` в `GlassRenderer33.kt`.
5. **Material You** читает `android.R.color.system_accent1_*`/`system_neutral1_*`
   на API 31+. Если ресурсов нет — `available: false`, остаётся ручной акцент.
6. **Дата цели** хранится в `Prefs.goalDate` как ISO `YYYY-MM-DD`, валидируется
   как реальная дата. При сохранении синхронизируется `goalYear`; выбор года
   очищает `goalDate`.
7. **Доход** — 24 календарных месяца UTC. Итоги за 12 месяцев считаются по
   скользящему году. Для сравнения «24 к прошлым 24» нужно 48 месяцев истории.
8. **Обновления только через браузер.** `REQUEST_INSTALL_PACKAGES` не
   используется, `expo-intent-launcher` удалён. Не возвращайте in-app установку APK.
9. **Разрешения.** В release-манифесте не должно быть `SYSTEM_ALERT_WINDOW` и
   `READ/WRITE_EXTERNAL_STORAGE` — они заблокированы в `app.json`.
10. **Версия и тег.** Workflow читает версию из `app.json`. Перед тегом
    синхронизируйте `app.json`, `package.json`, `package-lock.json`,
    `changelog.json`, README и `RUSTORE.md`.
11. **16 КБ.** Все `.so` должны иметь `LOAD` с `0x4000`. Проверяйте
    `npm run verify:16kb` после смены NDK/зависимостей.
12. **Локальная подпись.** `npm run apk` даёт debug-подпись. Публикация —
    только через CI, который подписывает release-ключом.

### Definition of done

Перед коммитом:

```bash
npm run typecheck
npm run lint
```

Перед релизом дополнительно:

```bash
npx expo prebuild --platform android --no-install
cd android && ./gradlew :liquid-glass:compileReleaseKotlin :app:processReleaseMainManifest
```

Проверить merged-манифест: без `REQUEST_INSTALL_PACKAGES`, `SYSTEM_ALERT_WINDOW`
и storage-разрешений.

### Известные ограничения

- Android не даёт публичного API для live-захвата фона под View — стекло
  процедурное.
- `expo-glass-effect` — iOS-only, для Android используется свой модуль.
- На некоторых прошивках нет ресурсов Material You — нужен fallback.
- API 24–30 остаются без blur, чтобы не было лагов.
- `TrueYieldi-ALL-IN-ONE.ts` — устаревший файл, не участвует в сборке.
- На Windows возможен сбой `hermesc.exe` при `expo export` (permission denied);
  для проверки JS используйте `--no-bytecode`, релиз собирает CI на Linux.
