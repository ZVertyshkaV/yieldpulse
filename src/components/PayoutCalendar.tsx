// Календарь выплат: сколько придёт за год, по месяцам и по дням.
// Данные берутся из того же источника, что и список выплат в аналитике:
// объявленные из API и прогноз по истории. Ничего не выдумываем.
import React, { useMemo, useState } from 'react';
import {
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { MotionPressable } from './Motion';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';

import type { IncomeSummary } from '../api/client';
import { C } from '../theme';
import { s } from '../styles';
import { daysPhrase, fmt, money, moneyShort, pct } from '../utils/format';
import { displayName } from '../utils/instruments';

/** Одна строка календаря — та же, что собирает аналитика */
export type CalendarRow = {
  key: string;
  t: number;
  ticker: string;
  name: string;
  total: number;
  perShare: number;
  currency: string;
  quantity: number;
  isForecast: boolean;
  /** 'dividend' — акция, 'coupon' — облигация: подписи и разбивка зависят от типа */
  kind?: 'dividend' | 'coupon';
};

export type PayoutCalendarProps = {
  rows: CalendarRow[] | null;
  /** Месяцы фактических выплат за 24 месяца — для доходности и графика */
  months: IncomeSummary['months'] | null;
  /** Сколько сейчас в портфеле — база для процента доходности */
  portfolioValue: number;
  currency?: string;
  hidden?: boolean;
  /** Скрывать ли купоны (настройка пользователя) */
  showCoupons: boolean;
  onToggleCoupons?: () => void;
  /** Порог «скоро», дней */
  soonDays: number;
};

const MONTHS_SHORT = ['янв', 'февр', 'март', 'апр', 'май', 'июнь', 'июль', 'авг', 'сент', 'окт', 'нояб', 'дек'];
const MONTHS_FULL = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
];
const DAY_MS = 24 * 60 * 60 * 1000;

const monthKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

type Bar = {
  month: string; // YYYY-MM
  label: string;
  announced: number;
  pending: number;
  forecast: number;
  total: number;
};

export const PayoutCalendar: React.FC<PayoutCalendarProps> = ({
  rows,
  months,
  portfolioValue,
  currency = 'RUB',
  hidden = false,
  showCoupons,
  onToggleCoupons,
  soonDays,
}) => {
  const { width } = useWindowDimensions();
  // «Сейчас» фиксируем на монтировании: иначе каждое перерисовывание давало
  // новое значение, useMemo ниже никогда не кэшировались, а на границе суток
  // строки переезжали из «ожидает» в «объявлено» прямо во время просмотра.
  const [now] = useState(() => Date.now());
  const currentYear = new Date(now).getFullYear();

  // Период: «На год вперёд» — 12 месяцев от сегодня, либо календарный год
  const [period, setPeriod] = useState<'next' | number>('next');

  const periodLabel = period === 'next' ? 'На год вперёд' : String(period);

  // Границы выбранного периода
  const bounds = useMemo(() => {
    if (period === 'next') return { from: now, to: now + 365 * DAY_MS };
    return {
      from: new Date(period, 0, 1).getTime(),
      to: new Date(period, 11, 31, 23, 59, 59, 999).getTime(),
    };
  }, [period, now]);

  // Годы для кнопок: текущий и три следующих
  const years = useMemo(() => [currentYear, currentYear + 1, currentYear + 2, currentYear + 3], [currentYear]);

  // Выплаты внутри периода
  const inPeriod = useMemo(
    () => (rows ?? []).filter((r) => r.t >= bounds.from && r.t <= bounds.to),
    [rows, bounds],
  );

  // Разбивка по месяцам — столбики графика
  const bars = useMemo<Bar[]>(() => {
    const map = new Map<string, Bar>();
    // Заполняем все месяцы периода нулями, чтобы ось была ровной
    const start = new Date(bounds.from);
    const end = new Date(bounds.to);
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor.getTime() <= end.getTime()) {
      const k = monthKey(cursor);
      map.set(k, {
        month: k,
        label: MONTHS_SHORT[cursor.getMonth()],
        announced: 0,
        pending: 0,
        forecast: 0,
        total: 0,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    for (const r of inPeriod) {
      const k = monthKey(new Date(r.t));
      const bar = map.get(k);
      if (!bar) continue;
      // Прошедшее объявленное — «объявлено», будущее объявленное — «ожидает», прогноз — «прогноз»
      if (r.isForecast) bar.forecast += r.total;
      else if (r.t < now) bar.announced += r.total;
      else bar.pending += r.total;
      bar.total += r.total;
    }
    return [...map.values()];
  }, [inPeriod, bounds, now]);

  // Сводка
  const totalYear = inPeriod.reduce((a, r) => a + r.total, 0);
  const announced = inPeriod.filter((r) => !r.isForecast && r.t < now).reduce((a, r) => a + r.total, 0);
  const pending = inPeriod.filter((r) => !r.isForecast && r.t >= now).reduce((a, r) => a + r.total, 0);
  const forecastSum = inPeriod.filter((r) => r.isForecast).reduce((a, r) => a + r.total, 0);

  const monthCount = Math.max(bars.length, 1);
  const perMonth = totalYear / monthCount;
  const perDay = totalYear / 365;

  // Доходность: выплаты за 12 месяцев к текущей стоимости портфеля.
  // Показываем два числа: факт (что реально пришло) и с прогнозом (куда идём).
  const yieldInfo = useMemo(() => {
    if (!months || portfolioValue <= 0) return null;
    const last12 = months.slice(-12);
    if (last12.length === 0) return null;
    const factSum = last12.reduce((a, m) => a + m.dividends + m.coupons, 0);
    const recent = last12.slice(-3);
    const recentAvg = recent.length ? recent.reduce((a, m) => a + m.dividends + m.coupons, 0) / recent.length : 0;
    // Будущие объявленные выплаты за период (в 12-месячное окно не входят)
    const futureAnnounced = (rows ?? [])
      .filter((r) => !r.isForecast && r.t >= now && r.t <= now + 365 * DAY_MS)
      .reduce((a, r) => a + r.total, 0);
    if (factSum <= 0 && recentAvg <= 0 && futureAnnounced <= 0) return null;
    const fact = factSum > 0 ? (factSum / portfolioValue) * 100 : null;
    // «С прогнозом» = факт за 12 мес + объявленные выплаты вперёд (или оценка по 3 мес)
    const expected = factSum > 0 || futureAnnounced > 0 ? factSum + futureAnnounced : recentAvg * 12;
    const withForecast = (expected / portfolioValue) * 100;
    return { fact, withForecast, factSum: expected };
  }, [months, portfolioValue, rows, now]);

  // Ближайшие поступления — только реальные (объявленные) даты, без «примерных»
  // прогнозов: прогноз живёт на графике и в итогах по месяцам.
  const upcomingRows = useMemo(
    // в окно года вперёд — все, в календарный год — только с сегодняшнего дня
    () =>
      inPeriod
        .filter((r) => !r.isForecast && (period === 'next' || r.t >= now))
        .sort((a, b) => a.t - b.t),
    [inPeriod, now, period],
  );

  // Группировка ближайших по месяцу, а внутри — по бумагам.
  // В карточке месяца показываем, сколько всего придёт и из чего складывается:
  // «Сбербанк — 40 000 ₽ · 5 шт × 12 ₽ + …». Без дат по дням — они не нужны,
  // точную дату всё равно выставляет эмитент.
  const upcomingByMonth = useMemo(() => {
    const out: { month: string; label: string; total: number; items: CalendarRow[] }[] = [];
    for (const r of upcomingRows) {
      const d = new Date(r.t);
      const k = monthKey(d);
      const last = out[out.length - 1];
      if (last && last.month === k) {
        last.items.push(r);
        last.total += r.total;
      } else {
        out.push({
          month: k,
          label: `${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}`,
          total: r.total,
          items: [r],
        });
      }
    }
    return out;
  }, [upcomingRows]);

  // График: ширина, столбики, ось
  const chartW = Math.max(width - 88, 200);
  const chartH = 150;
  const padB = 22;
  const barSlot = chartW / monthCount;
  const barW = Math.max(Math.min(barSlot * 0.62, 22), 4);
  const rawMax = Math.max(...bars.map((b) => b.total), 1);
  // Один очень высокий столбец не должен сплющивать остальные: если разрыв
  // между максимумом и вторым значением больше трёх раз, ограничиваем высоту
  // такого столбца и помечаем его «↑». Иначе все остальные превращаются в полоску.
  const sorted = bars.map((b) => b.total).sort((a, b) => b - a);
  const second = sorted[1] ?? 0;
  const capOn = second > 0 && rawMax > second * 3;
  const maxVal = capOn ? second * 3 : rawMax;

  const legendItem = (color: string, label: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12, marginTop: 6 }}>
      <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: color, marginRight: 5 }} />
      <Text style={{ color: C.dim, fontSize: 11.5 }}>{label}</Text>
    </View>
  );

  const isLoading = rows === null;

  return (
    <View>
      {/* Период */}
      <View style={s.periodRowWrap}>
        <MotionPressable
          onPress={() => setPeriod(currentYear)}
          style={[s.periodBtn, period === currentYear && s.periodBtnActive]}
          accessibilityRole="button"
        >
          <Text style={[s.periodText, period === currentYear && s.periodTextActive]}>{currentYear}</Text>
        </MotionPressable>
        <MotionPressable
          onPress={() => setPeriod('next')}
          style={[s.periodBtn, period === 'next' && s.periodBtnActive]}
          accessibilityRole="button"
        >
          <Text style={[s.periodText, period === 'next' && s.periodTextActive]}>На год вперёд</Text>
        </MotionPressable>
        {years.slice(1).map((y) => (
          <MotionPressable
            key={y}
            onPress={() => setPeriod(y)}
            style={[s.periodBtn, period === y && s.periodBtnActive]}
            accessibilityRole="button"
          >
            <Text style={[s.periodText, period === y && s.periodTextActive]}>{y}</Text>
          </MotionPressable>
        ))}
      </View>

      {isLoading ? (
        <View style={[s.card, { marginTop: 12 }]}>
          <Text style={s.emptyHint}>Считаем календарь выплат…</Text>
        </View>
      ) : inPeriod.length === 0 ? (
        <View style={[s.card, { marginTop: 12 }]}>
          <Text style={s.emptyHint}>
            За {periodLabel.toLowerCase()} выплат не найдено. Если бумаги только купили — объявления появятся
            после решения эмитента.
          </Text>
        </View>
      ) : (
        <>
          {/* Всего за период */}
          <View style={[s.card, { marginTop: 12 }]}>
            <Text style={s.statLabel}>{period === 'next' ? 'Всего за год вперёд' : `Всего за ${periodLabel}`}</Text>
            <Text style={{ color: C.text, fontSize: 30, fontWeight: '600', marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>
              {hidden ? '•••••' : money(totalYear, 2, currency)}
            </Text>

            <View style={{ marginTop: 14 }}>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>В месяц</Text>
                <Text style={s.infoVal}>{hidden ? '•••••' : money(perMonth, 2, currency)}</Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>В день</Text>
                <Text style={s.infoVal}>{hidden ? '•••••' : money(perDay, 2, currency)}</Text>
              </View>
              {pending > 0 && (
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>Ожидает получения</Text>
                  <Text style={[s.infoVal, { color: C.accent }]}>
                    {hidden ? '•••••' : money(pending, 2, currency)}
                  </Text>
                </View>
              )}
              {forecastSum > 0 && (
                <View style={s.infoRow}>
                  <Text style={s.infoKey}>Прогноз (не объявлено)</Text>
                  <Text style={[s.infoVal, { color: C.dim }]}>
                    {hidden ? '•••••' : money(forecastSum, 2, currency)}
                  </Text>
                </View>
              )}
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Доходность (факт)</Text>
                <Text style={s.infoVal}>
                  {hidden
                    ? '•••••'
                    : yieldInfo === null || yieldInfo.fact === null
                      ? '—'
                      : pct(yieldInfo.fact, 2)}
                </Text>
              </View>
              <View style={s.infoRow}>
                <Text style={s.infoKey}>Доходность с прогнозом</Text>
                <Text style={s.infoVal}>
                  {hidden ? '•••••' : yieldInfo === null ? '—' : pct(yieldInfo.withForecast, 2)}
                </Text>
              </View>
            </View>
            <Text style={{ color: C.dim, fontSize: 11, lineHeight: 16, marginTop: 8 }}>
              «Факт» — что реально пришло за последние 12 месяцев. «С прогнозом» — те же выплаты плюс
              ожидаемые в ближайшие 12 месяцев, по текущей стоимости портфеля. Это не обещание повторения:
              размер и факт выплаты решает эмитент.
            </Text>
          </View>

          {/* График по месяцам */}
          <View style={[s.card, { marginTop: 12 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ color: C.text, fontSize: 14, fontWeight: '600' }}>По месяцам</Text>
              {announced > 0 && (
                <Text style={{ color: C.dim, fontSize: 12 }}>
                  получено {hidden ? '•••' : moneyShort(announced, currency)}
                </Text>
              )}
            </View>

            <Svg width={chartW} height={chartH + padB} style={{ marginTop: 10 }}>
              {/* Сетка: три линии для ориентира */}
              {[0.25, 0.5, 1].map((f) => (
                <Line
                  key={f}
                  x1={0}
                  x2={chartW}
                  y1={chartH - chartH * f}
                  y2={chartH - chartH * f}
                  stroke={C.line}
                  strokeWidth={1}
                  strokeDasharray="3 4"
                />
              ))}
              {bars.map((b, i) => {
                const x = i * barSlot + (barSlot - barW) / 2;
                // Срезанный столбец: не выше chartH, остальные пересчитаны от second*3
                const capped = b.total > maxVal;
                const scale = chartH / maxVal;
                const hTotal = capped ? chartH : b.total * scale;
                // Слои снизу вверх: получено → ожидает → прогноз
                const hAnn = Math.min(b.announced * scale, chartH);
                const hPend = Math.min(b.pending * scale, Math.max(chartH - hAnn, 0));
                const hFc = Math.min(b.forecast * scale, Math.max(chartH - hAnn - hPend, 0));
                let y = chartH;
                const parts: { h: number; fill: string }[] = [
                  { h: hAnn, fill: C.green },
                  { h: hPend, fill: C.accent },
                  { h: hFc, fill: C.dim },
                ];
                return (
                  <React.Fragment key={b.month}>
                    {parts.map((p, pi) => {
                      if (p.h <= 0) return null;
                      y -= p.h;
                      return (
                        <Rect
                          key={pi}
                          x={x}
                          y={y}
                          width={barW}
                          height={Math.max(p.h, 0.5)}
                          rx={2}
                          fill={p.fill}
                          opacity={p.fill === C.dim ? 0.45 : 1}
                        />
                      );
                    })}
                    {/* Знак «↑» у срезанного столбца — сумма больше, чем влезает в шкалу */}
                    {capped && (
                      <SvgText x={x + barW / 2} y={Math.max(y - 4, 9)} fill={C.dim} fontSize={10} textAnchor="middle">
                        {'↑'}
                      </SvgText>
                    )}
                    {/* Сумма над высоким столбиком, чтобы не мельчить подписи под всеми */}
                    {hTotal > chartH * 0.35 && !hidden && !capped && (
                      <SvgText
                        x={x + barW / 2}
                        y={y - 4}
                        fill={C.dim}
                        fontSize={9}
                        textAnchor="middle"
                      >
                        {moneyShort(b.total, currency)}
                      </SvgText>
                    )}
                    <SvgText
                      x={x + barW / 2}
                      y={chartH + 14}
                      fill={C.dim}
                      fontSize={9.5}
                      textAnchor="middle"
                    >
                      {b.label}
                    </SvgText>
                  </React.Fragment>
                );
              })}
            </Svg>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
              {announced > 0 && legendItem(C.green, 'Получено')}
              {pending > 0 && legendItem(C.accent, 'Ожидает')}
              {forecastSum > 0 && legendItem(C.dim, 'Прогноз')}
            </View>
          </View>

          {/* Ближайшие поступления: месяц → бумаги, без разбивки по дням */}
          {upcomingByMonth.length > 0 && (
            <View style={{ marginTop: 16 }}>
              <Text style={s.sectionTitle}>Ближайшие поступления</Text>
              {upcomingByMonth.map((m) => (
                <View key={m.month} style={{ marginTop: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: C.text, fontSize: 14, fontWeight: '600' }}>{m.label}</Text>
                    <Text style={{ color: C.green, fontSize: 14, fontWeight: '600' }}>
                      +{hidden ? '•••••' : money(m.total, 2, currency)}
                    </Text>
                  </View>
                  <View style={[s.card, { marginTop: 8 }]}>
                    {m.items.map((r, i) => {
                      const days = Math.max(0, Math.round((r.t - now) / DAY_MS));
                      const isCoupon = r.kind === 'coupon';
                      return (
                        <View
                          key={r.key}
                          style={[s.infoRow, i === 0 && { paddingTop: 0 }, i === m.items.length - 1 && { paddingBottom: 0, borderBottomWidth: 0 }]}
                        >
                          <View style={{ flex: 1, flexShrink: 1 }}>
                            <Text style={{ color: C.text, fontSize: 13.5, fontWeight: '500' }} numberOfLines={1}>
                              {displayName({ name: r.name, ticker: r.ticker })}
                            </Text>
                            <Text style={{ color: C.dim, fontSize: 11, marginTop: 1 }}>
                              {isCoupon ? 'купон' : 'дивиденд'} · {fmt(r.quantity, 0)} шт × {money(r.perShare, 2, r.currency)}
                              {days <= soonDays ? ' · скоро' : ` · ${daysPhrase(days)}`}
                            </Text>
                          </View>
                          <Text style={[s.infoVal, { color: C.green }]}>
                            +{hidden ? '•••••' : money(r.total, 2, currency)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          )}
        </>
      )}

      {onToggleCoupons && (
        <MotionPressable
          onPress={onToggleCoupons}
          style={[s.periodBtn, { marginTop: 12, alignSelf: 'flex-start' }]}
          accessibilityRole="switch"
          accessibilityState={{ checked: showCoupons }}
        >
          <Text style={[s.periodText, showCoupons && s.periodTextActive]}>
            {showCoupons ? '✓ Купоны учтены' : 'Купоны не учтены'}
          </Text>
        </MotionPressable>
      )}

      <Text style={s.footer}>
        Выплаты — по данным API Т-Инвестиций. Это не обещание выплаты: размер и дату решает эмитент.
        Суммы и проценты здесь — до налога.
      </Text>
    </View>
  );
};
