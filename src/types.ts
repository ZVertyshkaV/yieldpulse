
// Общие типы данных приложения
export interface Quotation {
  units?: string | number;
  nano?: number;
}

export interface MoneyValue extends Quotation {
  currency?: string;
}

// Позиция в ответе OperationsService/GetPortfolio
export interface RawPosition {
  figi?: string;
  instrumentUid?: string;
  instrumentType?: string;
  quantity?: Quotation;
  averagePositionPrice?: MoneyValue;
  averagePositionPriceFifo?: MoneyValue;
  currentPrice?: MoneyValue;
  expectedYield?: Quotation;
  currentNkd?: MoneyValue;
  blocked?: boolean;
  instrumentKind?: string;
  ticker?: string;
  classCode?: string;
  name?: string;
}

export interface PortfolioResponse {
  totalAmountShares?: MoneyValue;
  totalAmountBonds?: MoneyValue;
  totalAmountEtf?: MoneyValue;
  totalAmountCurrencies?: MoneyValue;
  totalAmountFutures?: MoneyValue;
  totalAmountOptions?: MoneyValue;
  totalAmountSp?: MoneyValue;
  totalAmountPortfolio?: MoneyValue;
  expectedYield?: Quotation;
  positions?: RawPosition[];
}

export interface Account {
  id: string;
  type?: string;
  name?: string;
  status?: string;
  openedDate?: string;
  accessLevel?: string;
}

// Идентификационные данные инструмента из InstrumentsService
export interface InstrumentInfo {
  ticker?: string;
  name?: string;
  figi?: string;
  uid?: string;
  instrumentType?: string;
  lot?: number;
  currency?: string;
  sector?: string;
}

// Готовая позиция для отображения
export interface Position {
  figi: string;
  ticker: string;
  name: string;
  quantity: number;
  lot: number;
  currentPrice: number;
  totalValue: number;
  invested: number;
  yieldProfit: number;
  yieldPercent: number;
  type: string;
  currency: string;
  blocked: boolean;
  sector: string;
  fxMissing?: boolean; // курс валюты неизвестен: суммы в рублях не посчитаны
}

export interface Portfolio {
  totalValue: number;
  totalYield: number;
  yieldPercent: number;
  currency: string;
  positions: Position[];
  accountId: string;
  accountName: string;
}

export interface Slice {
  label: string;
  value: number;
  color: string;
}

export type Tab = 'portfolio' | 'goal' | 'analytics' | 'settings';

// Период графика в днях; 'all' — максимум, который запрашиваем у API (5 лет)
export type ChartPeriod = 7 | 30 | 90 | 180 | 365 | 'all';
export const PERIOD_LIST: readonly ChartPeriod[] = [7, 30, 90, 180, 365, 'all'];
export const periodDays = (p: ChartPeriod): number => (p === 'all' ? 1825 : p);
export const periodLabel = (p: ChartPeriod): string => {
  if (p === 'all') return 'всё время';
  if (p === 180) return '6 мес';
  if (p === 365) return '1 год';
  return `${p} д`;
};

// Точка истории стоимости: value — портфель (бумаги + рубли), invested — вложено без прибыли
export interface HistoryPoint {
  t: number;
  value: number;
  invested: number;
}

export interface HistoryResult {
  points: HistoryPoint[];
  // Сколько бумаг не удалось оценить (нет свечей) — честно показываем на графике
  missing: number;
}

export type ThemeMode = 'dark' | 'light' | 'system' | 'glass';
export type AccentKey =
  | 'gold'
  | 'amber'
  | 'copper'
  | 'green'
  | 'blue'
  | 'purple'
  | 'red'
  | 'orange'
  | 'teal'
  | 'pink'
  | 'lime'
  | 'indigo'
  | 'cyan'
  | 'magenta'
  | 'brown'
  | 'steel';
export type TextSize = 'small' | 'normal' | 'large';

// Фоновый рисунок приложения (см. src/components/Wallpaper.tsx)
export type WallpaperId =
  | 'none'
  | 'live'
  | 'circles'
  | 'stripes'
  | 'triangles'
  | 'grid'
  | 'waves'
  | 'orbit'
  | 'rhombus'
  | 'chaos'
  | 'mosaic';

// Сортировка списка позиций
export type SortBy = 'value' | 'yield' | 'name' | 'type';

// Настройки приложения, хранятся в AsyncStorage
export interface Prefs {
  defaultPeriod: ChartPeriod;
  showBlocked: boolean;
  // Прятать позиции дешевле этой суммы в ₽; 0 — не прятать
  hideBelow: number;
  refreshOnOpen: boolean;
  autoRefresh: boolean;
  themeMode: ThemeMode;
  accent: AccentKey;
  // Фоновый рисунок: 'none' — однотонный фон, 'live' — живые обои
  wallpaper: WallpaperId;
  // Напоминания о выплатах (купоны/дивиденды) за 3 дня до даты
  payoutNotify: boolean;
  // Брать акцент и оттенки стекла из системных цветов Material You (Android 12+).
  // На старых версиях автоматически используется accent.
  materialYou: boolean;
  textSize: TextSize;
  tabOrder: Tab[];
  // Сортировка и фильтры списка позиций (новые в 1.6)
  sortBy: SortBy;
  // 'all' — все позиции, 'profit' — только в плюсе, 'loss' — только в минусе
  profitFilter: 'all' | 'profit' | 'loss';
  // Поиск по тикеру или названию (в экране хранится локально, в настройках не сохраняется)
  search: string;
  // Показывать блок криптовалют на экране позиций
  cryptoEnabled: boolean;
  // Интервал автообновления, секунды: 30 / 60 / 120
  refreshIntervalSec: number;
  // Скрывать денежные суммы («глазик»)
  hideBalances: boolean;
  // Валюта крипто-котировок CoinGecko
  cryptoCurrency: 'rub' | 'usd';
  // Выбранные монеты сверх базовых двух: id, имя и тикер из поиска CoinGecko
  cryptoCoins: Array<{ id: string; name: string; symbol: string }>;
  // Скрытые базовые монеты (bitcoin, ethereum) — «Убрать все» прячет их сюда
  cryptoHiddenBase: string[];
  // Порог пометки «скоро» в календаре выплат, дней
  calendarSoonDays: number;
  // Analytics tab opened by default
  defaultAnalyticsView: 'positions' | 'sectors' | 'income' | 'calendar';
  // Tab opened at app start
  defaultTab: Tab;
  // Show bond coupons in the payout calendar (in addition to dividends)
  calendarShowCoupons: boolean;
  // Default range of the crypto chart (days=max убран: бесплатный API отдаёт 401)
  cryptoDays: 7 | 30 | 90 | 180 | 365;
  // Moving-average window of the portfolio chart, days: 0 = raw line
  chartSmoothing: number;
  // Chart height preset
  chartHeight: 'compact' | 'normal' | 'big';
  // Ставка НДФЛ для расчёта «нетто» в цели и прогнозе, %
  taxRate: 13 | 15;
  // Показывать прогноз дивидендов (по истории выплат) в календаре
  forecastEnabled: boolean;
  // Цель пассивного дохода, ₽/год
  goalIncome: number;
  // Целевой год достижения
  goalYear: number;
  // Своя дата цели, ISO YYYY-MM-DD. null — пользователь выбрал только год.
  // Показывается отдельным бейджем и не теряется среди второстепенного текста.
  goalDate: string | null;
  // Регулярное пополнение в месяц, ₽
  goalMonthlyAdd: number;
  // Поправка на инфляцию в процентах; null — выключена
  goalInflation: number | null;
  // Своя доходность портфеля для прогноза цели, % годовых нетто.
  // null — считать по факту (фактические выплаты за 12 месяцев).
  goalYield: number | null;

  // --- Первый запуск и защита ---
  /** Онбординг пройден: иначе показываем приветствие, язык, соглашение и токен */
  onboarded: boolean;
  /** Язык интерфейса */
  lang: 'ru' | 'en';
  /** Блокировка приложения кодом при запуске */
  lockEnabled: boolean;
  /** Разрешить быстрый вход по отпечатку/лицу (дополнительно к коду) */
  biometricEnabled: boolean;
}

// Дни до выплаты (купон/дивиденд/погашение)
export interface PaymentEvent {
  figi: string;
  ticker: string;
  name: string;
  // Дата события, мс
  date: number;
  // Сумма выплаты на одну бумагу, если известна
  amountPerUnit?: number;
  // Всего к получению на текущее количество, если известно
  totalAmount?: number;
  currency: string;
  kind: 'coupon' | 'dividend' | 'amortization' | 'maturity';
}

// ============================================================================

// ==============================================================================

// ==============================================================================

