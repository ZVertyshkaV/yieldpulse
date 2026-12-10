# True Yieldi 📈

> Android-приложение для просмотра портфеля **Т-Инвестиций (Т-Банк)** — стоимость,
> доходность, дивиденды, купоны, прогноз пассивного дохода и курсы криптовалют.

[![Версия](https://img.shields.io/badge/версия-1.7.7-blue)](./app.json)
[![Expo](https://img.shields.io/badge/Expo%20SDK-58-black)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB)](https://reactnative.dev)
[![APK](https://img.shields.io/badge/скачать-APK-success)](https://github.com/ZVertyshkaV/trueyieldi-releases/releases/latest/download/TrueYieldi.apk)
[![RuStore](https://img.shields.io/badge/RuStore-готовится-orange)](./RUSTORE.md)

**[Скачать последнюю версию APK](https://github.com/ZVertyshkaV/trueyieldi-releases/releases/latest/download/TrueYieldi.apk)** ·
[Политика конфиденциальности](https://zvertyshkav.github.io/trueyieldi-releases/privacy.html) ·
[Пользовательское соглашение](https://zvertyshkav.github.io/trueyieldi-releases/terms.html)

---

## ✨ Возможности

- **Портфель** — стоимость, прибыль, история за 7 дней — всё время, интерактивный график (палец — цена на дату, два пальца — диапазон)
- **Позиции** — поиск, фильтры, сортировка, свечной график OHLC и операции по каждой бумаге
- **Дивиденды и купоны** — календарь выплат на год вперёд, доход за 12 месяцев
- **Цель** — когда портфель начнёт приносить нужный пассивный доход: прогноз на 12 лет, инфляция, пополнения, **своя дата цели** отдельным бейджем
- **Доход** — график по месяцам за 6/12/24 месяца: подсказка по нажатию, тренд и сравнение с прошлым периодом
- **Криптовалюты** — BTC, ETH и любые монеты CoinGecko, график до 1 года, в ₽ или $
- **Глазик** — скрыть все суммы одним нажатием
- **Темы** — тёмная, светлая, системная, «стекло»; 8 акцентных цветов; размер текста; **Material You** на Android 12+
- **Обновления** — проверка новой версии и переход на страницу релиза в браузере (требование RuStore)
- **Демо-режим** — приложение можно посмотреть без брокерского счёта

Работает **только с правом чтения** — не может совершать сделки. Токен хранится
только на устройстве, серверов разработчика нет.

## Что это

Android-приложение, которое показывает ваш брокерский портфель в Т-Инвестициях:
стоимость, доходность, позиции с деталями, историю, дивиденды, купоны и курсы криптовалют.

Работает **только с правом чтения** — не может совершать сделки. Токен хранится
только на устройстве, серверов разработчика нет.

## Стек

| Компонент | Версия |
|---|---|
| React Native | 0.88.1 |
| Expo SDK | 58.1.1 |
| TypeScript | 6.0 |
| Минимальный Android | 7.0 (API 24) |
| Целевой Android | 15 (API 35) |

## Структура

```
src/
├── api/
│   ├── client.ts      # Всё общение с T-Invest API (портфель, история, инструменты)
│   ├── crypto.ts      # CoinGecko: любые монеты + поиск, кэш 60 с
│   ├── updater.ts     # Обновление приложения через GitHub Releases
│   ├── storage.ts     # Токен (SecureStore) + настройки (AsyncStorage)
│   └── mock.ts        # Демо-данные
├── components/
│   ├── ui.tsx         # График с жестами, кольцевая диаграмма, Sparkline
│   ├── IncomeChart.tsx # Доход по месяцам: 6/12/24, тренд, подсказка
│   ├── glass/         # LiquidGlass, фон-подложка и цвета Material You
│   ├── Crypto.tsx     # Блок криптовалют
│   └── Dialog.tsx     # Свои диалоги вместо системных Alert
├── screens/
│   ├── PortfolioScreen.tsx    # Портфель: график, позиции, поиск, фильтры
│   ├── AnalyticsScreen.tsx    # Аналитика: доходность, дивиденды, лучшая/худшая
│   ├── PositionDetail.tsx     # Позиция: график, операции, купоны
│   └── SettingsScreen.tsx     # Настройки: токен, темы, обновление, документы
├── utils/
│   ├── format.ts      # Форматирование денег, дат, склонений
│   └── instruments.ts # Типы бумаг, иконки, цвета
├── types.ts           # Типы данных
├── theme.ts           # Цвета и палитры
├── styles.ts          # Стили
└── legal.ts           # Политика конфиденциальности и соглашение

modules/
└── liquid-glass/      # Локальный Expo-модуль: AGSL-шейдер + Material You (Kotlin)
```

## Быстрый старт

```bash
npm install
npx expo prebuild --platform android --no-install
npm run typecheck
npm run apk
```

Или запустить в разработке:
```bash
npx expo prebuild --platform android --no-install
npx expo run:android
```

> **Expo Go не подойдёт:** в проекте есть локальный нативный модуль
> `modules/liquid-glass` (AGSL + Material You). Нужен Development Build:
> `npx expo run:android` или `eas build --profile development --platform android`.
> После изменения нативного кода (Kotlin) обязательно пересоберите приложение,
> одного перезапуска Metro недостаточно.
>
> `expo prebuild` создаёт `android/` заново и удаляет `android/local.properties`.
> Если Gradle пишет «SDK location not found», создайте файл заново:
> `sdk.dir=C\:\\Users\\<вы>\\AppData\\Local\\Android\\Sdk` (или задайте `ANDROID_HOME`).

## Стекло и Material You

- `src/components/glass/LiquidGlass.tsx` — единый компонент для всех версий.
- Android 13+ (API 33): нативный AGSL `RuntimeShader` из `modules/liquid-glass` —
  оттенок, диагональный блик, хроматическая дисперсия, светлая кромка.
- Android 12 (API 31–32): `expo-blur` (`dimezisBlurViewSdk31Plus`) + оттенок Material You.
- Android 7–11 (API 24–30): без размытия — полупрозрачная заливка и градиент,
  чтобы старые устройства не тормозили.
- iOS: `expo-blur` (`UIBlurEffect`).
- Material You: `modules/liquid-glass` читает `android.R.color.system_accent1_*`
  и `system_neutral1_*`. Включается в «Настройки → Внешний вид».
- Честное ограничение Android: публичного API «захватить фон под View и исказить»
  нет, поэтому шейдер процедурный, а не реальное преломление контента под карточкой.

## 16 КБ страницы (Android 15)

Все `.so` в собранном APK должны иметь выравнивание `0x4000` (16 КБ), иначе
Android 15 может отказаться устанавливать приложение. Проверка:

```bash
# готовый скрипт: сам найдёт последний APK в dist/ и zipalign из Android SDK
npm run verify:16kb

# или вручную
zipalign -c -P 16 -v 4 dist/TrueYieldi-*.apk

# вариант 2: readelf из NDK
llvm-readelf -l lib/arm64-v8a/libreactnative.so | findstr LOAD
# в каждой строке LOAD должно быть 0x4000, а не 0x1000
```

Для этого проекта APK 1.7.0 уже проверен: у всех 19 уникальных библиотек
`LOAD ... 0x4000`. При обновлении NDK/зависимостей проверяйте снова.

## Сборка APK

Автоматически через GitHub Actions:

```bash
git tag v1.6.0
git push origin v1.6.0
```

Workflow:
1. `build-apk.yml` — собирает APK на каждый push в `main` (артефакт)
2. `release-apk.yml` — на тег `v*`: собирает, подписывает, публикует в
   публичный репозиторий `ZVertyshkaV/trueyieldi-releases`

## Обновления в приложении

Приложение проверяет `https://api.github.com/repos/ZVertyshkaV/trueyieldi-releases/releases/latest`
при открытии настроек. Если версия новее — кнопка открывает страницу релиза
**в браузере**: APK скачивает и устанавливает система. Приложение больше не просит
разрешение `REQUEST_INSTALL_PACKAGES` и не запускает установщик само — это
требование модерации RuStore.

**Важно:** релизы должны публиковаться именно в **публичный** репозиторий, иначе
телефон без токена получит 404. В RuStore новая версия приходит через магазин.

### Разрешения

В релизном манифесте остаются только `INTERNET`, `ACCESS_NETWORK_STATE`,
`VIBRATE` и биометрия для защищённого хранилища токена.
`REQUEST_INSTALL_PACKAGES` не запрашивается. `SYSTEM_ALERT_WINDOW` и
`READ/WRITE_EXTERNAL_STORAGE` заблокированы в `app.json` через
`android.blockedPermissions` — приложение ничего не рисует поверх других окон,
а CSV отдаёт через системный Share, без доступа к общей памяти.

## RuStore

Инструкция по публикации — в [RUSTORE.md](./RUSTORE.md).

## Чек-лист релиза

См. [RELEASE.md](./RELEASE.md).

## Безопасность

- Токен Т-Инвестиций хранится в `expo-secure-store` (защищённое хранилище Android)
- Нет регистрации, нет серверов разработчика
- Нет рекламных и аналитических SDK
- TLS pinning: сертификаты Минцифры встроены (`certs/russian_trusted_ca.pem`)
- Все запросы идут только к `invest-public-api.tbank.ru`, `api.coingecko.com` и `api.github.com`

## Документы

- [Политика конфиденциальности](./src/legal.ts) — в приложении: Настройки → Политика конфиденциальности
- [Пользовательское соглашение](./src/legal.ts) — в приложении: Настройки → Пользовательское соглашение
- Поддержка: vertyshka999@yandex.ru

## Лицензия

Приватный проект. Все права защищены.

## Дисклеймер

Не является инвестиционной рекомендацией. Приложение не связано с Т-Банком
и не является его официальным продуктом.

