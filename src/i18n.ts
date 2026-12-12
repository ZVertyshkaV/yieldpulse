// Два языка интерфейса: русский и английский.
//
// Переводится не только онбординг, а весь интерфейс: вкладки, кнопки, подписи.
// Ключ — короткое имя без вложенности, чтобы проще было искать и не ломать типы.
// Если ключа нет в словаре языка — берётся русский, поэтому приложение не упадёт
// от забытой строки.

export type Lang = 'ru' | 'en';

export const LANGS: Array<{ id: Lang; label: string; native: string }> = [
  { id: 'ru', label: 'Русский', native: 'Русский' },
  { id: 'en', label: 'English', native: 'English' },
];

export const LANG_NAMES: Record<Lang, string> = {
  ru: 'Русский',
  en: 'English',
};

const RU = {
  // Вкладки
  tabPortfolio: 'Позиции',
  tabGoal: 'Цель',
  tabAnalytics: 'Аналитика',
  tabSettings: 'Настройки',

  // Общее
  appName: 'True Yieldi',
  continue: 'Продолжить',
  back: 'Назад',
  done: 'Готово',
  cancel: 'Отмена',
  save: 'Сохранить',
  skip: 'Пропустить',
  retry: 'Повторить',

  // Онбординг: приветствие
  welcomeTitle: 'Ваш портфель\nпод контролем',
  welcomeText:
    'True Yieldi показывает состав портфеля Т-Инвестиций, дивиденды, купоны и прогноз пассивного дохода. '
    + 'Данные читаются с вашего счёта, приложение ничего не покупает и не продаёт.',
  welcomePoint1: 'Стоимость, прибыль и доходность по каждой бумаге',
  welcomePoint2: 'Календарь дивидендов и купонов',
  welcomePoint3: 'Цель по пассивному доходу с прогнозом на годы',

  // Онбординг: язык
  langTitle: 'Выберите язык',
  langText: 'Интерфейс приложения будет на этом языке. Поменять можно в любой момент в настройках.',

  // Онбординг: соглашение
  legalTitle: 'Соглашение и политика',
  legalText:
    'Чтобы продолжить, прочитайте документы и подтвердите, что принимаете их условия. '
    + 'Приложение носит справочный характер, не является инвестиционной рекомендацией и не связано с Т-Банком.',
  legalTerms: 'Пользовательское соглашение',
  legalPrivacy: 'Политика конфиденциальности',
  legalRead: 'Прочитал(а) и принимаю',
  legalMustAccept: 'Отметьте галочку, чтобы продолжить',

  // Онбординг: токен
  tokenTitle: 'Подключите портфель',
  tokenText:
    'Вставьте read-only токен Т-Инвестиций. Он даёт только право читать: купить или продать что-то через него '
    + 'нельзя. Токен хранится на устройстве в защищённом хранилище и никуда, кроме API Т-Инвестиций, не уходит.',
  tokenLabel: 'Read-only токен',
  tokenPlaceholder: 't.xxxxxxxxxxxxxxxxxxxxx',
  tokenHowTo: 'Как выпустить токен',
  tokenCheck: 'Проверить токен',
  tokenChecking: 'Проверяем…',
  tokenSave: 'Подключить',
  tokenEmpty: 'Вставьте токен',
  tokenDemo: 'Посмотреть демо-режим',
  tokenDemoHint: 'Без токена покажем пример портфеля — цифры вымышленные',

  // Токен: помощь
  tokenHelpTitle: 'Как выпустить токен',
  tokenHelpText:
    '1. Открой tbank.ru → Инвестиции и войди в аккаунт.\n'
    + '2. Профиль → Настройки → «Токены для API».\n'
    + '3. Выбери счёт и отметь права только на чтение: портфель, операции, рыночные данные.\n'
    + '4. Нажми «Выпустить токен» и скопируй строку вида t.xxxx…\n'
    + '5. Вставь её в поле выше.\n\n'
    + 'Срок действия выбирай «без ограничений», иначе приложение перестанет обновляться.',

  // Ошибки
  errNetwork: 'Нет связи с API Т-Инвестиций',
  errToken: 'Токен не подошёл',
  errNoAccounts: 'У токена нет доступных счетов',
  errUnknown: 'Что-то пошло не так',

  // Настройки
  setLanguage: 'Язык',
  setLanguageHint: 'Язык интерфейса приложения',

  // Дисклеймер
  disclaimerShort:
    'Справочные данные, не индивидуальная инвестиционная рекомендация. Инвестиции связаны с риском потери капитала, '
    + 'прошлая доходность не гарантирует будущей. Приложение не оказывает брокерские услуги и не связано с Т-Банком (АО).',
};

// Английский — полный набор тех же ключей. Тип Record<keyof typeof RU, string>
// заставляет компилятор ругаться, если какой-то ключ забыли.
const EN: Record<keyof typeof RU, string> = {
  tabPortfolio: 'Positions',
  tabGoal: 'Goal',
  tabAnalytics: 'Analytics',
  tabSettings: 'Settings',

  appName: 'True Yieldi',
  continue: 'Continue',
  back: 'Back',
  done: 'Done',
  cancel: 'Cancel',
  save: 'Save',
  skip: 'Skip',
  retry: 'Retry',

  welcomeTitle: 'Your portfolio,\nunder control',
  welcomeText:
    'True Yieldi shows your T-Invest portfolio, dividends, coupons and a passive income forecast. '
    + 'Data is read from your account — the app never buys or sells anything.',
  welcomePoint1: 'Value, profit and yield for every security',
  welcomePoint2: 'Dividend and coupon calendar',
  welcomePoint3: 'Passive income goal with a multi-year forecast',

  langTitle: 'Choose your language',
  langText: 'The app interface will use this language. You can change it later in Settings.',

  legalTitle: 'Terms and privacy',
  legalText:
    'To continue, please read the documents and confirm that you accept them. '
    + 'The app is informational only, is not investment advice, and is not affiliated with T-Bank.',
  legalTerms: 'Terms of Use',
  legalPrivacy: 'Privacy Policy',
  legalRead: 'I have read and accept',
  legalMustAccept: 'Tick the box to continue',

  tokenTitle: 'Connect your portfolio',
  tokenText:
    'Paste a read-only T-Invest token. It only grants read access: it cannot buy or sell anything. '
    + 'The token is stored on your device in secure storage and is sent nowhere except the T-Invest API.',
  tokenLabel: 'Read-only token',
  tokenPlaceholder: 't.xxxxxxxxxxxxxxxxxxxxx',
  tokenHowTo: 'How to issue a token',
  tokenCheck: 'Check token',
  tokenChecking: 'Checking…',
  tokenSave: 'Connect',
  tokenEmpty: 'Paste your token',
  tokenDemo: 'Try the demo',
  tokenDemoHint: 'Without a token we show a sample portfolio — the numbers are fictional',

  tokenHelpTitle: 'How to issue a token',
  tokenHelpText:
    '1. Open tbank.ru → Investments and sign in.\n'
    + '2. Profile → Settings → "API tokens".\n'
    + '3. Pick the account and tick read-only scopes: portfolio, operations, market data.\n'
    + '4. Press "Issue token" and copy the t.xxxx… string.\n'
    + '5. Paste it into the field above.\n\n'
    + 'Set the expiry to "unlimited", otherwise the app will stop updating.',

  errNetwork: 'No connection to the T-Invest API',
  errToken: 'That token did not work',
  errNoAccounts: 'The token has no available accounts',
  errUnknown: 'Something went wrong',

  setLanguage: 'Language',
  setLanguageHint: 'Application interface language',

  disclaimerShort:
    'Informational data only, not individual investment advice. Investing carries the risk of capital loss; '
    + 'past performance does not guarantee future results. This app does not provide brokerage services and is '
    + 'not affiliated with T-Bank (JSC).',
};

export type Dict = typeof RU;

const DICTS: Record<Lang, Dict> = { ru: RU, en: EN };

/** Словарь для языка. Неизвестный язык — русский. */
export const dict = (lang: Lang): Dict => DICTS[lang] ?? RU;

/** Короткий хелпер: t('ru', 'continue') */
export const t = <K extends keyof Dict>(lang: Lang, key: K): string => dict(lang)[key] ?? RU[key];
