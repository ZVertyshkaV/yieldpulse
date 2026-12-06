# True Yieldi — техпакет для передачи другому ИИ

Дата срезки: 2026-12-06. Версия приложения: **1.1.0**.

Этот документ описывает приложение, его архитектуру, найденные подводные камни
T-Invest API и готовые образцы ответов. Всё проверено на живом API с реальным
read-only токеном.

---

## 1. Что это

Android-приложение для просмотра портфеля Т-Инвестиций (T-Invest API).
Показывает стоимость, прибыль, распределение и список позиций. Только чтение —
ничего не покупает и не продаёт.

| Параметр | Значение |
|---|---|
| Название | True Yieldi |
| Пакет | `com.vertyshka.trueyieldi` |
| Версия | 1.1.0 (versionCode 4) |
| Стек | React Native 0.88.1, Expo SDK 58, TypeScript 6, React 19.3 |
| Android | minSdk 24, target 36 |
| Сборка | Expo prebuild + Gradle, GitHub Actions |
| Подпись | релизный keystore (CN=YieldPulse) |

---

## 2. Структура проекта

```
yieldpulse/
├── App.tsx                  # корень: состояние, вкладки, загрузка
├── index.ts                 # registerRootComponent
├── app.json                 # конфиг Expo (имя, пакет, версия, плагины)
├── plugins/
│   └── with-russian-trusted-ca.js   # встраивает сертификат Минцифры
├── certs/
│   └── russian_trusted_ca.pem       # Russian Trusted Root + Sub CA
├── src/
│   ├── api/
│   │   ├── client.ts        # весь сетевой слой T-Invest API
│   │   ├── storage.ts       # токен в SecureStore
│   │   └── mock.ts          # демо-данные
│   ├── screens/             # PortfolioScreen, AnalyticsScreen, SettingsScreen
│   ├── components/ui.tsx    # Pill, Sparkline, Donut
│   ├── utils/format.ts      # форматирование денег, дат, склонений
│   ├── utils/instruments.ts # типы инструментов
│   ├── types.ts
│   ├── theme.ts
│   └── styles.ts
├── scripts/
│   ├── build-apk.ps1          # локальная сборка (prebuild + докачка + gradlew)
│   ├── fetch-rn-artifacts.ps1 # докачка больших AAR RN с resume в ~/.m2/repository
│   ├── gradle-local-repo.init.gradle # ставит ~/.m2 первым источником зависимостей
│   ├── make-assets.ps1        # генерация иконок
│   └── check-url.js           # проверка сборки URL
└── docs/api-samples/        # образцы реальных ответов API
```

---

## 3. КРИТИЧНО: подводные камни T-Invest API

Ниже — всё, на чём спотыкается разработка. Каждый пункт проверен на живом API.

### 3.1. Формат REST-пути (главная причина 404)

Adres метода:

```
{host}/rest/{пакет}.{Сервис}/{Метод}
```

**Пакет и имя сервиса разделяются ТОЧКОЙ, а слэш стоит только перед методом.**

| | Адрес | Результат |
|---|---|---|
| ✅ верно | `/rest/tinkoff.public.invest.api.contract.v1.UsersService/GetAccounts` | 200 |
| ❌ неверно | `/rest/tinkoff.public.invest.api.contract.v1/UsersService/GetAccounts` | 404 |

**Из-за этого нельзя использовать `baseURL` в axios** — он всегда вставляет `/`
между базой и относительным путём, а нужен слэш ПОСЛЕ точки. Решение: собирать
полный абсолютный адрес и передавать его в `api.post()`.

```ts
export const API_HOST = 'https://invest-public-api.tbank.ru';
export const API_PREFIX = '/rest';
export const API_PACKAGE = 'tinkoff.public.invest.api.contract.v1';

export const methodUrl = (service: string, method: string): string =>
  `${API_HOST}${API_PREFIX}/${API_PACKAGE}.${service}/${method}`;
```

Проверка: `node scripts/check-url.js`.

### 3.2. TLS-сертификат Минцифры (ложное «нет интернета»)

`invest-public-api.tbank.ru` отдаёт сертификат, подписанный **Russian Trusted Sub CA
(Минцифры)**. Корневого `Russian Trusted Root CA` нет в стандартном хранилище
Android → TLS-рукопожатие падает ДО отправки запроса. Android-библиотеки сообщают
это как `Network Error`, и приложение выглядит так, будто интернета нет.

Решение: встроить корневой и подчинённый сертификаты в приложение через
`network-security-config`:

```xml
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
            <certificates src="@raw/russian_trusted_ca" />
        </trust-anchors>
    </base-config>
</network-security-config>
```

В манифесте: `android:networkSecurityConfig="@xml/network_security_config"`.

Сертификат скачан с `https://gu-st.ru/content/Other/doc/russiantrustedca.pem`
(два PEM-блока: Sub CA и Root CA). Автоматизировано конфиг-плагином Expo в
`plugins/with-russian-trusted-ca.js` — он идемпотентен и переживает `prebuild`.

Проверка цепочки на ПК без `-SkipCertificateCheck` **не пройдёт** — это нормально,
аналогично на Windows. Android с встроенным сертификатом цепочку строит успешно.

### 3.3. Методы `...By` не работают

`InstrumentsService/ShareBy`, `BondBy`, `EtfBy`, `CurrencyBy`, `FutureBy`, `OptionBy`
на текущей версии API **бесполезны**:

- запрос по FIGI (`idType: INSTRUMENT_ID_TYPE_FIGI`) возвращает объект с пустыми
  `ticker`, `name`, `lot`, `currency`;
- запрос по UID без `idType` отвечает `400`, код `30006`: `Missing parameter: 'id_type'`.

**Решение:** брать данные из полных справочников — `Shares`, `Bonds`, `Etfs`,
`Currencies`. Они возвращают `ticker`, `name`, `lot`, `currency` в `instruments[]`.
Списки большие (1909 акций, 1652 облигации, 276 ETF, 14 валют), поэтому их нужно
кэшировать в памяти на время жизни приложения.

### 3.4. Тип инструмента приходит коротким

В `GetPortfolio` поле `positions[].instrumentType` — **строка**, и приходит в
короткой форме: `share`, `bond`, `currency`, `etf`, `futures`, `option`.
НЕ `INSTRUMENT_TYPE_SHARE`.

Полный enum `InstrumentType` (для сравнения):

| Короткое | Полное |
|---|---|
| `bond` | `INSTRUMENT_TYPE_BOND` |
| `share` | `INSTRUMENT_TYPE_SHARE` |
| `currency` | `INSTRUMENT_TYPE_CURRENCY` |
| `etf` | `INSTRUMENT_TYPE_ETF` |
| `futures` | `INSTRUMENT_TYPE_FUTURES` |
| `sp` | `INSTRUMENT_TYPE_SP` |
| `option` | `INSTRUMENT_TYPE_OPTION` |
| — | `INSTRUMENT_TYPE_CLEARING_CERTIFICATE` |
| — | `INSTRUMENT_TYPE_INDEX` |
| — | `INSTRUMENT_TYPE_COMMODITY` |
| — | `INSTRUMENT_TYPE_DFA` |

Парсер обязан поддерживать обе формы.

### 3.5. Валюты в нижнем регистре

В ответах `currency` приходит как `"rub"`, а не `"RUB"`. Нужно нормализовать
в верхний регистр, иначе не совпадёт со справочником и сломает форматирование.

### 3.6. Остаток рублей — отдельная позиция

Свободные рубли приходят как позиция с
`figi = RUB000UTSTOM`, `ticker = RUB000UTSTOM`, `instrumentType = "currency"`,
но **в справочнике `Currencies` его нет**. Нужен спецслучай: считать денежной
позицией, прибыль = 0, название «Рубли».

### 3.7. `name` в `GetPortfolio` часто пустой

Поле `name` в позициях обычно отсутствует или пустое. Названия брать только из
справочников (см. 3.3).

### 3.8. Суммы могут расходиться

`totalAmountPortfolio` может не включать заблокированные бумаги (поле `blocked`).
Безопасно: брать максимум из `totalAmountPortfolio` и суммы `quantity * currentPrice`.

### 3.9. HTTP-коды ошибок

Приходят в теле ответа, проверять `code`:

| Код | Смысл |
|---|---|
| 30006 | отсутствует обязательный параметр |
| 40002 | нет прав (нужен «только чтение» на портфель) |
| 40003 | токен неверный или истёк |
| 40004 | лимит запросов |
| 50001 | внутренняя ошибка сервера |
| 50004 | счёт не найден |
| 50005 | превышен лимит |

Пример ответа с неверным токеном — `docs/api-samples/06-error-401.json`.

### 3.10. Счёта доступа

`UsersService/GetAccounts` возвращает счета и их уровень доступа. Поле
`accessLevel` содержит `ACCOUNT_ACCESS_LEVEL_READ_ONLY` или
`ACCOUNT_ACCESS_LEVEL_FULL_ACCESS`. `status` — `ACCOUNT_STATUS_OPEN` у активных.
Выбор: открытый счёт с полным доступом → любой открытый → первый.

**Важно:** `GetPortfolio` работает и с read-only токеном, если у токена есть
право на просмотр портфеля.

---

## 4. Парсинг Quotation / MoneyValue

API отдаёт денежные величины как `{ units: "число-строкой", nano: число }`:

```json
{ "units": "2120", "nano": 500000000 }   // = 2120.5
```

Важные случаи:
- `units` может быть строкой **или** числом;
- `nano` может быть отрицательным при отрицательных величинах;
- валюта может прийти в `currency` в нижнем регистре или отсутствовать.

```ts
export const quotationToNumber = (q?: Quotation | MoneyValue | null): number => {
  if (!q) return 0;
  const rawUnits = q.units;
  let units = 0;
  if (typeof rawUnits === 'string') {
    const parsed = parseInt(rawUnits, 10);
    units = Number.isFinite(parsed) ? parsed : 0;
  } else if (typeof rawUnits === 'number') {
    units = Number.isFinite(rawUnits) ? rawUnits : 0;
  }
  const nano = typeof q.nano === 'number' && Number.isFinite(q.nano) ? q.nano : 0;
  return units + nano / 1e9;
};
```

---

## 5. Расчёты

| Показатель | Формула |
|---|---|
| Стоимость позиции | `quantity * currentPrice` |
| Прибыль | `expectedYield`, если есть; иначе `стоимость − quantity * averagePositionPriceFifo` |
| Вложено | `стоимость − прибыль` (так числа всегда сходятся) |
| Доходность позиции | `прибыль / вложено * 100` |
| Итог портфеля | `max(totalAmountPortfolio, сумма стоимостей позиций)` |
| Итоговая доходность | `сумма прибылей / сумма вложенного * 100` |

`averagePositionPriceFifo` точнее `averagePositionPrice` — учитывает партии покупки.

---

## 6. Настройка Android (Expo prebuild)

`app.json`:

```json
{
  "expo": {
    "name": "True Yieldi",
    "slug": "true-yieldi",
    "version": "1.0.2",
    "android": {
      "package": "com.vertyshka.trueyieldi",
      "versionCode": 3,
      "adaptiveIcon": { "foregroundImage": "./assets/adaptive-icon.png", "backgroundColor": "#0B0E11" }
    },
    "plugins": ["expo-secure-store", "./plugins/with-russian-trusted-ca.js"]
  }
}
```

Требуется `index.ts` с `registerRootComponent(App)` и запись `"main": "index.ts"` в
`package.json` — без этого APK соберётся, но упадёт при запуске.

Для `expo-secure-store` в сборке нужен `expo-crypto`, иначе `SecureStore` падает в
release.

---

## 7. Сборка

### Облако (GitHub Actions)

`.github/workflows/build-apk.yml`: Node 22, Java 17, `npm install --legacy-peer-deps`,
`npx expo prebuild --platform android --no-install`, `./gradlew assembleRelease`.
Артефакт: `android/app/build/outputs/apk/release/*.apk`.

### Локально

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1
```

Требуется JDK 17 и Android SDK. Скрипт делает три вещи:

1. `npx expo prebuild` — синхронизирует `android/` с `app.json` (versionCode и т.д.).
2. `scripts/fetch-rn-artifacts.ps1` — докачивает огромные AAR React Native
   (`react-android` ~170 МБ) в `~/.m2/repository` через `curl -C -` (resume):
   Gradle качает одним куском без докачки и на слабом канале падает с
   `Read timed out` на `:app:checkReleaseAarMetadata`.
3. `gradlew assembleRelease --init-script=scripts/gradle-local-repo.init.gradle` —
   init-скрипт ставит `mavenLocal()` первым источником, и Gradle берёт
   докачанные AAR оттуда.

**ВАЖНО: путь к проекту без пробелов.** Windows-пользователь `VIP KAZAX` даёт
путь `C:\Users\VIP KAZAX\...` — CMake/ninja ломается на пробеле и сборка падает:

```
ninja: error: manifest 'build.ninja' still dirty after 100 tries
Execution failed for task ':expo-modules-core:buildCMakeRelWithDebInfo[armeabi-v7a]'
```

Решение без переезда — junction (адрес без пробелов ведёт в тот же проект):

```powershell
New-Item -ItemType Junction -Path 'C:\yp-build' -Target '<полный путь к проекту>'
cd C:\yp-build\android
.\gradlew.bat assembleRelease --init-script=..\scripts\gradle-local-repo.init.gradle
```

`hermes-android` с RN 0.83 в Maven Central больше не публикуется — Hermes
собран внутри `react-android`. Скрипт докачки такие 404 пропускает.

### Переподпись

```powershell
zipalign -f -p 4 app-release.apk aligned.apk
apksigner sign --ks keystore.jks --ks-key-alias <alias> --out final.apk aligned.apk
```

---

## 8. Проверка этого пакета

```bash
node scripts/check-url.js   # адреса API собираются верно
npx tsc --noEmit            # типы, ожидается 0 ошибок
```

Проверить сертификат в готовом APK:

```powershell
aapt dump resources app.apk | Select-String "russian_trusted_ca"
aapt dump xmltree app.apk AndroidManifest.xml | Select-String "networkSecurityConfig"
```

---

## 9. Известные ограничения

- График на главном экране — **декоративная оценка** (функция `buildHistory`),
  а не реальная история котировок. Подписан в интерфейсе как «оценка».
- Токен хранится в `SecureStore` (Android Keystore). В код и репозиторий не попадает.
- Демо-режим при отсутствии токена показывает вымышленные данные.
- Живая проверка на устройстве не проводилась — тестировались сборка,
  подпись и логика против реального API.

---

## 10. Файлы в этом пакете

| Файл | Содержание |
|---|---|
| `01-accounts.json` | ответ `UsersService/GetAccounts` |
| `02-portfolio.json` | ответ `OperationsService/GetPortfolio` (реальный портфель) |
| `03-shares.json` | первые элементы `InstrumentsService/Shares` |
| `04-currencies.json` | все `InstrumentsService/Currencies` |
| `05-bonds.json` | первые элементы `InstrumentsService/Bonds` |
| `06-error-401.json` | ответ при неверном токене |

Токен в образцах не сохранён.
