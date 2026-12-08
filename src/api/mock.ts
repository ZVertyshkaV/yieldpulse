
// Демо-данные для показа приложения без токена
import type { Portfolio, Position } from '../types';

const mockPosition = (
  figi: string,
  ticker: string,
  name: string,
  quantity: number,
  currentPrice: number,
  yieldProfit: number,
  type = 'INSTRUMENT_TYPE_SHARE',
  lot = 1,
): Position => {
  const totalValue = quantity * currentPrice;
  const invested = Math.max(totalValue - yieldProfit, 0);
  return {
    figi,
    ticker,
    name,
    quantity,
    lot,
    currentPrice,
    totalValue,
    invested,
    yieldProfit,
    yieldPercent: invested > 0 ? (yieldProfit / invested) * 100 : 0,
    type,
    currency: 'RUB',
    blocked: false,
    sector: '',
  };
};

// Цифры подобраны так, чтобы сумма позиций совпадала с итогом портфеля
export const getMockPortfolio = (): Portfolio => {
  const positions: Position[] = [
    mockPosition('BBG004730N88', 'SBER', 'Сбербанк', 1500, 312.4, 64200),
    mockPosition('BBG004730RP1', 'GAZP', 'Газпром', 1200, 124.5, -12300),
    mockPosition('BBG006L8G4H1', 'YNDX', 'Яндекс', 85, 4120, 72400),
    mockPosition('BBG00475KHX6', 'LKOH', 'ЛУКОЙЛ', 38, 7428, 18000.5),
    mockPosition('BBG004130T75', 'OFZ26244', 'ОФЗ 26244', 200, 92.13, 3250, 'INSTRUMENT_TYPE_BOND'),
    mockPosition('BBG0013HGFT4', 'USD000UTSTOM', 'Доллар США', 300, 91.4, 1200, 'INSTRUMENT_TYPE_CURRENCY'),
  ];

  const totalValue = positions.reduce((acc, p) => acc + p.totalValue, 0);
  const totalYield = positions.reduce((acc, p) => acc + p.yieldProfit, 0);
  const invested = positions.reduce((acc, p) => acc + p.invested, 0);

  return {
    totalValue: +totalValue.toFixed(2),
    totalYield: +totalYield.toFixed(2),
    yieldPercent: invested > 0 ? +((totalYield / invested) * 100).toFixed(2) : 0,
    currency: 'RUB',
    positions,
    accountId: 'DEMO',
    accountName: 'Демо-счёт',
  };
};

// ============================================================================

// ==============================================================================

// ==============================================================================
