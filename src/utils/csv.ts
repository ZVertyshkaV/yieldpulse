// Экспорт портфеля в понятный CSV.
// Раньше всё было в кавычках и с точкой в десятичных — таблица читалась плохо.
// Теперь: короткие заголовки по-русски, числа с запятой, шапка со сводкой.
import type { Portfolio } from '../types';
import { instrumentLabel } from '../utils/instruments';

// Число в русском формате: 1989.5 → "1989,50"
const num = (v: number, digits: number): string => {
  const x = Number.isFinite(v) ? v : 0;
  return x.toFixed(digits).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

// Экранируем только то, что действительно ломает ячейку
const q = (s: string): string => (/[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export const buildPortfolioCsv = (data: Portfolio, accountName?: string): string => {
  // Позиции без «кэша» (рублей) показываем как раньше, но колонки — по делу
  const lines: string[] = [];

  // Шапка-сводка
  if (accountName) lines.push(`Счёт: ${q(accountName)}`);
  lines.push(`Всего: ${num(data.totalValue, 2)} ₽`);
  lines.push(`Прибыль: ${num(data.totalYield, 2)} ₽ (${num(data.yieldPercent, 2)}%)`);
  lines.push(`Позиций: ${data.positions.length}`);
  lines.push('');

  lines.push(['Тикер', 'Название', 'Тип', 'Кол-во', 'Цена', 'Валюта', 'Стоимость, ₽', 'Вложено, ₽', 'Прибыль, ₽', 'Доходность, %'].join(';'));

  for (const p of data.positions) {
    lines.push(
      [
        q(p.ticker),
        q(p.name),
        q(instrumentLabel(p.type)),
        num(p.quantity, p.quantity % 1 === 0 ? 0 : 2),
        num(p.currentPrice, 2),
        q(p.currency),
        num(p.totalValue, 2),
        num(p.invested, 2),
        num(p.yieldProfit, 2),
        num(p.yieldPercent, 2),
      ].join(';'),
    );
  }

  return '\ufeff' + lines.join('\n');
};
