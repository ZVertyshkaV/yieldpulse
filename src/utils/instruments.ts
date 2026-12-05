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
  return INSTRUMENT_LABELS[type] ?? INSTRUMENT_LABELS[type.toUpperCase()] ?? 'Инструмент';
};

// К какой секции диаграммы отнести инструмент
export const isCash = (type?: string): boolean => {
  const t = (type || '').toUpperCase();
  return t === 'INSTRUMENT_TYPE_CURRENCY' || t === 'CURRENCY' || t === 'INSTRUMENT_TYPE_BOND' || t === 'BOND';
};