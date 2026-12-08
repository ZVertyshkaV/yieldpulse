
// Определения типов инструментов T-Invest API.
// Поле positions[].instrumentType в ответе GetPortfolio — строка с именем enum
// (INSTRUMENT_TYPE_SHARE и т.д.), поэтому маппим по полному имени.
const INSTRUMENT_LABELS: Record<string, string> = {
  INSTRUMENT_TYPE_BOND: 'Облигация',
  INSTRUMENT_TYPE_SHARE: 'Акция',
  INSTRUMENT_TYPE_CURRENCY: 'Валюта',
  INSTRUMENT_TYPE_ETF: 'Фонд',
  INSTRUMENT_TYPE_FUTURES: 'Фьючерс',
  INSTRUMENT_TYPE_SP: 'Структурная нота',
  INSTRUMENT_TYPE_OPTION: 'Опцион',
  INSTRUMENT_TYPE_CLEARING_CERTIFICATE: 'Клиринговый сертификат',
  INSTRUMENT_TYPE_INDEX: 'Индекс',
  INSTRUMENT_TYPE_COMMODITY: 'Товар',
  INSTRUMENT_TYPE_DFA: 'Цифровой актив',
  INSTRUMENT_TYPE_UNSPECIFIED: 'Инструмент',
  // На случай коротких имён (share, bond) — старые версии контрактов
  share: 'Акция',
  bond: 'Облигация',
  etf: 'Фонд',
  currency: 'Валюта',
  futures: 'Фьючерс',
  sp: 'Структурная нота',
  option: 'Опцион',
  index: 'Индекс',
  commodity: 'Товар',
  dfa: 'Цифровой актив',
};

export const instrumentLabel = (type?: string): string => {
  if (!type) return 'Инструмент';
  return INSTRUMENT_LABELS[type] ?? INSTRUMENT_LABELS[`INSTRUMENT_TYPE_${instrumentKind(type)}`] ?? 'Инструмент';
};

// Короткие иконки для компактного списка
const INSTRUMENT_ICONS: Record<string, string> = {
  SHARE: '📈',
  BOND: '📜',
  CURRENCY: '💵',
  ETF: '📦',
  FUTURES: '⏳',
  OPTION: '🎲',
  SP: '🧩',
  INDEX: '📊',
  COMMODITY: '🛢',
  DFA: '₿',
};

/** Эмодзи-иконка типа бумаги — для компактного режима списка */
export const instrumentIcon = (type?: string): string => {
  const key = (type || '').toUpperCase().replace('INSTRUMENT_TYPE_', '');
  return INSTRUMENT_ICONS[key] ?? '•';
};

/** Нормализованный ключ типа без префикса enum */
export const instrumentKind = (type?: string): string =>
  (type || '').toUpperCase().replace('INSTRUMENT_TYPE_', '');

/** Это акция? */
export const isShare = (type?: string): boolean => instrumentKind(type) === 'SHARE';

/** Это облигация? */
export const isBond = (type?: string): boolean => instrumentKind(type) === 'BOND';

/** Это фонд? */
export const isEtf = (type?: string): boolean => instrumentKind(type) === 'ETF';

/** Это фьючерс или опцион? */
export const isDerivative = (type?: string): boolean => {
  const k = instrumentKind(type);
  return k === 'FUTURES' || k === 'OPTION';
};

// Признак денежной позиции, которой нет в справочниках валют.
// Пример из реального портфеля: figi=RUB000UTSTOM, ticker=RUB000UTSTOM — остаток рублей.
// Похоже ли строка на технический код (ISIN, FIGI, RUB000…), а не на название для человека
export const looksLikeCode = (x: string): boolean => /^[A-Z0-9_]{8,}$/.test(x) && /\d/.test(x);

type NamedInstrument = { name?: string; ticker?: string; type?: string; figi?: string };

// Понятное название для показа: компания/фонд/облигация, а не RUB000UTSTOM или RU000A10GDN2
export const displayName = (p: NamedInstrument): string => {
  if (isCashPosition(p.figi, p.ticker, p.name)) return 'Рубли';
  const name = (p.name ?? '').trim();
  if (name && name !== p.ticker && !looksLikeCode(name)) return name;
  const ticker = (p.ticker ?? '').trim();
  if (ticker && !looksLikeCode(ticker)) return ticker;
  return instrumentLabel(p.type ?? '');
};

// Короткая метка в квадрате слева: тикер, если он читаемый, иначе первые буквы названия
export const badgeText = (p: NamedInstrument): string => {
  if (isCashPosition(p.figi, p.ticker, p.name)) return '₽';
  const t = (p.ticker ?? '').trim();
  if (t && !looksLikeCode(t)) return t.slice(0, 4);
  return displayName(p).slice(0, 2).toUpperCase();
};

export const isCashPosition = (figi?: string, ticker?: string, name?: string): boolean => {
  const f = (figi || '').toUpperCase();
  const t = (ticker || '').toUpperCase();
  const n = (name || '').toLowerCase();
  if (f === 'RUB000UTSTOM' || t === 'RUB000UTSTOM') return true;
  // Только остаток рублей: «руб.» в названиях облигаций кэшем не считаем
  return n === 'рубли' || n === 'рубль' || n === 'российский рубль';
};

// Цвет сектора для кольцевой диаграммы
const SECTOR_COLORS: Record<string, string> = {
  SHARE: '#E8B44C',
  BOND: '#4C9BE8',
  ETF: '#6BCB77',
  CURRENCY: '#A8B4C0',
  FUTURES: '#C77DFF',
  OPTION: '#FF8C42',
  SP: '#4ECDC4',
  DFA: '#F7931A',
};

export const instrumentColor = (type?: string, fallback = '#8B95A5'): string =>
  SECTOR_COLORS[instrumentKind(type)] ?? fallback;

// ============================================================================

// ==============================================================================

// ==============================================================================
