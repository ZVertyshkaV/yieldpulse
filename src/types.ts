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

export type Tab = 'portfolio' | 'analytics' | 'settings';

export type ChartPeriod = 7 | 30 | 90;