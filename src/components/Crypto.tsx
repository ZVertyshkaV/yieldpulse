
// Блок «Криптовалюты» на экране «Аналитика»: BTC и ETH в ₽ и $, график 7/30/90 дней
import React, { useEffect, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import {
  type Cached,
  type CoinChartPoint,
  type CoinId,
  type CoinQuote,
  fetchCoinChart,
  fetchCoinQuotes,
} from '../api/crypto';
import { C } from '../theme';
import { s } from '../styles';
import { money, signedPct } from '../utils/format';
import { Pill, Sparkline } from './ui';

const DAY_MS = 24 * 60 * 60 * 1000;
const NAMES: Record<CoinId, string> = { bitcoin: 'Bitcoin · BTC', ethereum: 'Ethereum · ETH' };
const DAY_OPTIONS: Array<7 | 30 | 90> = [7, 30, 90];

// Изменение цены за последние ms миллисекунд по точкам графика
const changeSince = (pts: CoinChartPoint[], ms: number): number | null => {
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const cutoff = last.t - ms;
  const base = pts.find((p) => p.t >= cutoff);
  if (!base) return null;
  // Если график заметно короче выбранного периода, не выдаём изменение за меньший срок
  if (base.t - cutoff > Math.max(DAY_MS, ms * 0.1)) return null;
  return base.price > 0 ? (last.price / base.price - 1) * 100 : null;
};

export const CryptoSection: React.FC = () => {
  const { width } = useWindowDimensions();
  const [quotes, setQuotes] = useState<Cached<CoinQuote[]> | null>(null);
  const [quotesError, setQuotesError] = useState(false);
  const [coin, setCoin] = useState<CoinId>('bitcoin');
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [chart, setChart] = useState<Cached<CoinChartPoint[]> | null>(null);
  const [chartError, setChartError] = useState(false);

  // Котировки: сразу и затем каждые 60 секунд (кэш в fetchCoinQuotes тоже на 60 секунд)
  useEffect(() => {
    let cancelled = false;
    const run = () => {
      fetchCoinQuotes()
        .then((r) => {
          if (cancelled) return;
          setQuotes(r);
          setQuotesError(false);
        })
        .catch(() => {
          if (!cancelled) setQuotesError(true);
        });
    };
    run();
    const id = setInterval(run, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  // График выбранной монеты и периода
  useEffect(() => {
    let cancelled = false;
    setChart(null);
    setChartError(false);
    fetchCoinChart(coin, days)
      .then((r) => {
        if (!cancelled) setChart(r);
      })
      .catch(() => {
        if (!cancelled) setChartError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [coin, days]);

  const change7 = chart ? changeSince(chart.data, days * DAY_MS) : null;

  return (
    <>
      <Text style={s.sectionTitle}>Криптовалюты</Text>
      <Text style={s.hint}>
        Курсы справочные, источник CoinGecko. Криптовалюты — высокорискованный актив, возможна полная потеря вложенных средств. Это не инвестиционная рекомендация.
      </Text>

      {!quotes && !quotesError && <Text style={s.hint}>Загружаем котировки…</Text>}
      {!quotes && quotesError && (
        <Text style={s.hint}>Не удалось загрузить котировки CoinGecko</Text>
      )}

      {quotes && (
        <>
          {quotes.stale && (
            <Text style={s.hint}>Данные устарели: последнее обновление не удалось</Text>
          )}
          <View style={s.statRow}>
            {quotes.data.map((q) => {
              const on = q.id === coin;
              return (
                <Pressable
                  key={q.id}
                  onPress={() => setCoin(q.id)}
                  style={[s.card, s.statCard, on && { borderColor: C.accent }]}
                  accessibilityRole="button"
                >
                  <Text style={s.statLabel}>{NAMES[q.id]}</Text>
                  <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>
                    {money(q.rub, 0, 'RUB')}
                  </Text>
                  <Text style={[s.statHint, { marginTop: 4 }]}>{money(q.usd, 2, 'USD')}</Text>
                  <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
                    <Pill value={q.change24h} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      <View style={s.chartCard}>
        {chartError && !chart ? (
          <Text style={s.emptyHint}>График не загрузился</Text>
        ) : !chart ? (
          <Text style={s.emptyHint}>Загружаем график…</Text>
        ) : chart.data.length > 1 ? (
          <Sparkline
            data={chart.data.map((p) => p.price)}
            width={Math.max(width - 64, 100)}
            height={130}
          />
        ) : (
          <Text style={s.emptyHint}>Нет данных за период</Text>
        )}

        <View style={s.chartAxis}>
          <Text style={s.axisText}>
            {NAMES[coin]} · {days} дней
            {chart?.stale ? ' · данные устарели' : ''}
          </Text>
          <Text style={[s.axisText, { color: change7 === null ? C.dim : change7 >= 0 ? C.green : C.red }]}>
            {change7 === null ? 'нет данных за период' : `за ${days} дней: ${signedPct(change7)}`}
          </Text>
        </View>

        <View style={s.periodRow}>
          {DAY_OPTIONS.map((d) => (
            <Pressable
              key={d}
              onPress={() => setDays(d)}
              style={[s.periodBtn, days === d && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, days === d && s.periodTextActive]}>{d} д</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </>
  );
};

// ============================================================================

// ==============================================================================
