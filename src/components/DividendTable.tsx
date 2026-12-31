// Таблица дивидендов и купонов: все будущие выплаты по бумагам портфеля.
//
// Календарь показывает, когда придёт деньги; эта таблица — сколько придёт
// по каждой бумаге и в какой день. Сортировка по дате, внизу итог.
import React, { useMemo, useState } from 'react';
import {
  Text,
  View,
} from 'react-native';
import { MotionPressable } from './Motion';

// Строка календаря: заявленная выплата или прогноз по истории
type Row = {
  key: string;
  t: number;
  ticker: string;
  name: string;
  total: number;
  perShare: number;
  currency: string;
  quantity: number;
  kind: 'dividend' | 'coupon';
  isForecast: boolean;
};
import { C } from '../theme';
import { s } from '../styles';
import { money } from '../utils/format';

type Props = {
  rows: Row[];
  hidden: boolean;
  showCoupons: boolean;
  currency?: string;
};

type SortKey = 'date' | 'total' | 'ticker';

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

const dayText = (t: number): string => {
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
};

export const DividendTable: React.FC<Props> = ({ rows, hidden, showCoupons, currency = 'RUB' }) => {
  const [sort, setSort] = useState<SortKey>('date');
  const [asc, setAsc] = useState(true);

  const visible = useMemo(() => {
    const list = rows.filter((r) => showCoupons || r.kind === 'dividend');
    const dir = asc ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sort === 'total') return (a.total - b.total) * dir;
      if (sort === 'ticker') return a.ticker.localeCompare(b.ticker) * dir;
      return (a.t - b.t) * dir;
    });
  }, [rows, showCoupons, sort, asc]);

  const sum = visible.reduce((acc, r) => acc + r.total, 0);
  const divSum = visible.filter((r) => r.kind === 'dividend').reduce((acc, r) => acc + r.total, 0);
  const coupSum = visible.filter((r) => r.kind === 'coupon').reduce((acc, r) => acc + r.total, 0);

  const head = (key: SortKey, label: string, flex: number, align: 'left' | 'right' = 'left') => {
    const active = sort === key;
    return (
      <MotionPressable
        style={{ flex }}
        onPress={() => {
          if (active) setAsc((v) => !v);
          else {
            setSort(key);
            setAsc(key === 'date');
          }
        }}
      >
        <Text style={[s.tableHeadCell, { textAlign: align }, active && { color: C.accent }]}>
          {label}
          {active ? (asc ? ' ↑' : ' ↓') : ''}
        </Text>
      </MotionPressable>
    );
  };

  if (visible.length === 0) {
    return (
      <View style={s.card}>
        <Text style={s.emptyHint}>
          {showCoupons
            ? 'Будущих выплат нет — API не отдал ни дивидендов, ни купонов по этим бумагам'
            : 'Будущих дивидендов нет. Купоны по облигациям включаются переключателем выше'}
        </Text>
      </View>
    );
  }

  return (
    <View style={s.card}>
      <View style={s.tableHead}>
        {head('date', 'Дата', 1.5)}
        {head('ticker', 'Бумага', 1.2)}
        <Text style={[s.tableHeadCell, { flex: 1.1, textAlign: 'right' }]}>На бумагу</Text>
        {head('total', 'Итого', 1.3, 'right')}
      </View>

      {visible.map((r, i) => (
        <View key={r.key || String(i)} style={s.tableRow}>
          <Text style={[s.tableCellDim, { flex: 1.5 }]}>{dayText(r.t)}</Text>
          <View style={{ flex: 1.2 }}>
            <Text style={s.tableCell} numberOfLines={1}>
              {r.ticker || r.name}
            </Text>
            <Text style={s.tableKind}>
              {r.kind === 'dividend' ? 'дивиденд' : 'купон'}
              {r.isForecast ? ' · прогноз' : ''}
            </Text>
          </View>
          <Text style={[s.tableCellDim, { flex: 1.1, textAlign: 'right' }]}>
            {hidden ? '•••' : money(r.perShare, 2, r.currency)}
          </Text>
          <Text
            style={[
              s.tableCell,
              { flex: 1.3, textAlign: 'right' },
              r.kind === 'dividend' ? { color: C.green } : { color: C.accent },
            ]}
          >
            {hidden ? '•••' : money(r.total, 0, currency)}
          </Text>
        </View>
      ))}

      <View style={[s.tableRow, { borderBottomWidth: 0, marginTop: 2 }]}>
        <Text style={[s.tableCell, { flex: 2.7 }]}>Всего ({visible.length})</Text>
        <Text style={[s.tableCell, { flex: 3.9, textAlign: 'right' }, { color: C.accent }]}>
          {hidden ? '•••' : money(sum, 0, currency)}
        </Text>
      </View>

      <Text style={s.axisText}>
        {showCoupons
          ? `Дивиденды ${money(divSum, 0, currency)} · купоны ${money(coupSum, 0, currency)}.`
          : `Только дивиденды: ${money(divSum, 0, currency)}.`}{' '}
        Нажмите на заголовок, чтобы отсортировать. Суммы — до налога, прогнозные
        выплаты помечены «прогноз».
      </Text>
    </View>
  );
};
