
// "Goal" screen: how much passive income (net, RUB per year) the portfolio brings and when
// it reaches the wanted amount. Large controls, clear blocks and honest captions.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IncomeSummary } from '../api/client';
import { buildGoalPlan, HORIZON_YEARS, type GoalPlan, type PlannedIncome } from '../api/goal';
import type { Portfolio, Prefs } from '../types';
import { C } from '../theme';
import { s } from '../styles';
import { fmt, money, moneyShort, plural } from '../utils/format';
import { DISCLAIMER_SHORT } from '../legal';

type Props = {
  data: Portfolio;
  income: IncomeSummary | null;
  incomeLoading?: boolean;
  planned: PlannedIncome | null; // null — выплаты ещё грузятся
  prefs: Prefs;
  onPrefs: (patch: Partial<Prefs>) => void;
  demo: boolean;
};

const INFLATION_OPTIONS: Array<{ v: number | null; label: string }> = [
  { v: null, label: 'Выкл' },
  { v: 4, label: '4%' },
  { v: 6, label: '6%' },
  { v: 8, label: '8%' },
];

const years = (n: number) => `${n} ${plural(n, ['год', 'года', 'лет'])}`;
// Years ahead offered as preset chips
const YEAR_STEPS = [1, 2, 3, 5, 7, 10, 15, 20];

// ---------- Progress ring ----------
const ProgressRing: React.FC<{ progress: number; size: number }> = ({ progress, size }) => {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const percent = Math.floor(clamped * 100);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.line} strokeWidth={stroke} fill="none" />
        {clamped > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={clamped >= 1 ? C.green : C.accent}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circ * clamped} ${circ}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        <Text style={{ color: C.text, fontSize: 26, fontWeight: '800' }}>{percent}%</Text>
        <Text style={{ color: C.dim, fontSize: 12 }}>от цели</Text>
      </View>
    </View>
  );
};

// ---------- Forecast chart ----------
// Красивые деления оси Y: 2,5k, 5k, 7,5k, 10k, 12,5k … от меньшего к большему
export const niceTicks = (max: number, count = 5): number[] => {
  if (!(max > 0)) return [1000];
  const raw = max / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((x) => x >= raw) ?? 10 * mag;
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = step; v <= top + step * 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
};

// Подпись деления: 10k, 12.25k, 500 (точку оставляем, только если она есть)
export const fmtAxis = (v: number): string => {
  if (v >= 1000) {
    const k = v / 1000;
    const t = k >= 100 ? k.toFixed(0) : k.toFixed(2);
    return `${t.includes('.') ? t.replace(/\.?0+$/, '') : t}k`;
  }
  return String(Math.round(v));
};

const ForecastChart: React.FC<{ plan: GoalPlan; target: number; width: number; height: number }> = ({
  plan,
  target,
  width,
  height,
}) => {
  const pts = plan.points;
  if (width <= 0 || height <= 0 || pts.length < 2) return null;

  // Left padding leaves room for the money labels on the Y axis
  const pad = { l: 66, r: 10, t: 12, b: 24 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);
  const hasTarget = target > 0;
  const yTicks = niceTicks(Math.max(hasTarget ? target * 1.15 : 0, ...pts.map((p) => p.income), 1));
  const maxY = yTicks[yTicks.length - 1];

  const xOf = (i: number) => pad.l + (i / (pts.length - 1)) * w;
  const yOf = (v: number) => pad.t + h - (v / maxY) * h;
  const path = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)} ${yOf(p.income).toFixed(1)}`)
    .join(' ');

  const step = Math.max(1, Math.round((pts.length - 1) / 4));
  const labelIdx: number[] = [];
  for (let i = 0; i < pts.length - 1; i += step) labelIdx.push(i);
  labelIdx.push(pts.length - 1);

  // Money labels of the Y axis: top, middle, bottom and the target line
  const yLabels = yTicks.map((v) => ({ v, y: yOf(v) + 4 }));

  // Градиент под линией
  const gid = 'forecastFill';

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={C.accent} stopOpacity={0.25} />
          <Stop offset="1" stopColor={C.accent} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {yLabels.map((l) => (
        <SvgText key={l.y} x={pad.l - 6} y={l.y} fill={C.dim} fontSize={10} textAnchor="end">
          {fmtAxis(l.v)}
        </SvgText>
      ))}
      {yTicks.map((v) => (
        <Line key={v} x1={pad.l} x2={width - pad.r} y1={yOf(v)} y2={yOf(v)} stroke={C.line} strokeWidth={1} />
      ))}
      {hasTarget && (
        <>
          <Line
            x1={pad.l}
            x2={width - pad.r}
            y1={yOf(target)}
            y2={yOf(target)}
            stroke={C.green}
            strokeDasharray="4 4"
            strokeWidth={1.5}
          />
          <SvgText x={width - pad.r} y={yOf(target) - 5} fill={C.green} fontSize={11} textAnchor="end">
            цель
          </SvgText>
        </>
      )}
      <Path d={`${path} L${width - pad.r} ${pad.t + h} L${pad.l} ${pad.t + h} Z`} fill={`url(#${gid})`} />
      <Path d={path} stroke={C.accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
      {plan.reachIndex !== null && (
        <Circle cx={xOf(plan.reachIndex)} cy={yOf(pts[plan.reachIndex].income)} r={4.5} fill={C.green} />
      )}
      {labelIdx.map((i) => (
        <SvgText
          key={i}
          x={xOf(i)}
          y={height - 6}
          fill={C.dim}
          fontSize={11}
          textAnchor={i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}
        >
          {String(pts[i].year)}
        </SvgText>
      ))}
    </Svg>
  );
};

const Row: React.FC<{ k: string; v: string; color?: string }> = ({ k, v, color }) => (
  <View style={s.infoRow}>
    <Text style={s.infoKey}>{k}</Text>
    <Text style={[s.infoVal, color ? { color } : null]}>{v}</Text>
  </View>
);

export const GoalScreen: React.FC<Props> = ({ data, income, incomeLoading = false, planned, prefs, onPrefs, demo }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const currentYear = new Date().getFullYear();

  const [targetDraft, setTargetDraft] = useState(String(prefs.goalIncome));
  const [addDraft, setAddDraft] = useState(prefs.goalMonthlyAdd ? String(prefs.goalMonthlyAdd) : '');

  const [yearDraft, setYearDraft] = useState('');
  const [customYear, setCustomYear] = useState(false);

  useEffect(() => setTargetDraft(String(prefs.goalIncome)), [prefs.goalIncome]);
  useEffect(() => setAddDraft(prefs.goalMonthlyAdd ? String(prefs.goalMonthlyAdd) : ''), [prefs.goalMonthlyAdd]);

  // Preset years in advance from today; the saved year is always among the chips
  const yearOptions = useMemo(() => {
    const base = YEAR_STEPS.map((n) => currentYear + n);
    if (!base.includes(prefs.goalYear)) base.push(prefs.goalYear);
    return base.sort((a, b) => a - b);
  }, [currentYear, prefs.goalYear]);
  const isPresetYear = YEAR_STEPS.includes(prefs.goalYear - currentYear);

  // "Custom" keeps its own input: a typed year equal to a preset must not hide the field
  useEffect(() => {
    if (isPresetYear) setCustomYear(false);
  }, [isPresetYear]);

  const commitYear = () => {
    const y = Number(yearDraft.replace(/\D/g, ''));
    if (y >= currentYear && y <= currentYear + 50) onPrefs({ goalYear: y });
    setYearDraft('');
  };

  const loading = incomeLoading || planned === null;
  const plan = useMemo(
    () =>
      buildGoalPlan({
        value: data.totalValue,
        income: loading ? null : income,
        planned: loading ? null : planned,
        target: prefs.goalIncome,
        currentYear,
        goalYear: prefs.goalYear,
        monthlyAdd: prefs.goalMonthlyAdd,
        inflationPct: prefs.goalInflation,
        taxRate: prefs.taxRate,
      }),
    [data.totalValue, income, planned, loading, prefs.goalIncome, currentYear, prefs.goalYear, prefs.goalMonthlyAdd, prefs.goalInflation, prefs.taxRate],
  );

  const cur = data.currency || 'RUB';
  const chartWidth = Math.max(width - 64, 0);
  const tenYear = plan.points[Math.min(10, HORIZON_YEARS)];
  const skipped = income?.skippedFx ?? 0;

  const basisText =
    plan.basis === 'fact'
      ? `Основа: фактические выплаты за 12 месяцев (${money(plan.factNet ?? 0, 0, cur)} нетто)`
      : plan.basis === 'plan'
        ? `Основа: объявленные выплаты на 12 месяцев (${money(plan.plannedNet ?? 0, 0, cur)} нетто). Факта за год нет`
        : 'Основа: выплат не найдено, оценка по условной доходности 6% годовых до налога';

  let banner: { text: string; color: string };
  if (demo) {
    banner = { text: 'Демо-режим: прогноз на вымышленных данных', color: C.dim };
  } else if (loading) {
    banner = { text: 'Загружаем доходы и план выплат…', color: C.dim };
  } else if (prefs.goalIncome <= 0) {
    banner = { text: 'Укажите желаемый доход в год', color: C.dim };
  } else if (plan.reachIndex === null) {
    banner = { text: `В горизонте ${years(HORIZON_YEARS)} цель не достигается`, color: C.red };
  } else if (plan.reachIndex === 0) {
    banner = { text: 'Цель уже достигнута', color: C.green };
  } else if (plan.goalYearPast) {
    banner = { text: `Год цели прошёл, цель достижима через ${years(plan.reachIndex)}`, color: C.dim };
  } else if ((plan.shiftYears ?? 0) >= 0) {
    banner = {
      text: `Цель к ${plan.reachYear} — на ${years(plan.shiftYears ?? 0)} раньше ${prefs.goalYear}`,
      color: C.green,
    };
  } else {
    banner = {
      text: `Цель к ${plan.reachYear} — на ${years(-(plan.shiftYears ?? 0))} позже ${prefs.goalYear}`,
      color: C.red,
    };
  }

  const commitParams = () => {
    const patch: Partial<Prefs> = {};
    const t = Number(targetDraft.replace(/\s/g, '').replace(',', '.'));
    if (Number.isFinite(t) && t > 0) patch.goalIncome = Math.round(t);
    else setTargetDraft(String(prefs.goalIncome));
    const a = Number(addDraft.replace(/\s/g, '').replace(',', '.') || 0);
    patch.goalMonthlyAdd = Number.isFinite(a) && a >= 0 ? Math.round(a) : 0;
    if (Object.keys(patch).length > 0) onPrefs(patch);
  };

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      {demo && (
        <View style={s.demoBanner}>
          <Text style={s.demoText}>Демо-режим · данные вымышленные</Text>
        </View>
      )}

      {/* Main block: goal and progress */}
      <View style={[s.card, { alignItems: 'center', paddingVertical: 24 }]}>
        <ProgressRing progress={plan.progress} size={168} />
        <Text style={[s.statLabel, { marginTop: 16 }]}>Пассивный доход сейчас, нетто</Text>
        <Text style={[s.bigValue, { fontSize: 28 }]} numberOfLines={1} adjustsFontSizeToFit>
          {money(plan.currentNet, 0, cur)}
        </Text>
        <Text style={[s.label, { marginTop: 4 }]}>Цель: {money(prefs.goalIncome, 0, cur)} в год</Text>
        <Text style={[s.updateFootnote, { color: banner.color }]}>{banner.text}</Text>
        {!loading && !demo && <Text style={s.updateFootnote}>{basisText}</Text>}
        {skipped > 0 && (
          <Text style={[s.hint, { color: C.red, textAlign: 'center' }]}>
            Не учтено выплат в валюте без курса: {skipped}. Доход может быть занижен.
          </Text>
        )}
      </View>

      {/* Parameters */}
      <Text style={s.sectionTitle}>Параметры цели</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Желаемый доход, ₽ в год (после налога)</Text>
        <TextInput
          style={s.input}
          keyboardType="number-pad"
          value={targetDraft}
          onChangeText={setTargetDraft}
          onSubmitEditing={commitParams}
          placeholder="например, 150000"
          placeholderTextColor={C.dim}
        />

        <Text style={s.inputLabel}>Пополнение, ₽ в месяц</Text>
        <TextInput
          style={s.input}
          keyboardType="number-pad"
          value={addDraft}
          onChangeText={setAddDraft}
          onSubmitEditing={commitParams}
          placeholder="0"
          placeholderTextColor={C.dim}
        />

        <Pressable style={[s.btn, s.btnPrimary]} onPress={commitParams} accessibilityRole="button">
          <Text style={s.btnPrimaryText}>Применить параметры</Text>
        </Pressable>

        <Text style={[s.inputLabel, { marginTop: 14 }]}>Год достижения</Text>
        <View style={s.periodRowWrap}>
          {yearOptions.map((y) => (
            <Pressable
              key={y}
              onPress={() => onPrefs({ goalYear: y })}
              style={[s.periodThird, prefs.goalYear === y && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, prefs.goalYear === y && s.periodTextActive]} numberOfLines={1} adjustsFontSizeToFit>
                {y}
                <Text style={{ color: C.dim, fontSize: 11 }}> · {years(y - currentYear)}</Text>
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setCustomYear((v) => !v)}
            style={[s.periodThird, customYear && s.periodBtnActive]}
            accessibilityRole="button"
          >
            <Text style={[s.periodText, customYear && s.periodTextActive]}>Своя</Text>
          </Pressable>
        </View>
        {customYear && (
          <View style={{ marginTop: 10 }}>
            <Text style={s.inputLabel}>Свой год ({currentYear}–{currentYear + 50})</Text>
            <TextInput
              style={s.input}
              keyboardType="number-pad"
              value={yearDraft}
              onChangeText={setYearDraft}
              onSubmitEditing={commitYear}
              placeholder={String(currentYear + 4)}
              placeholderTextColor={C.dim}
            />
          </View>
        )}

        <Text style={[s.inputLabel, { marginTop: 14 }]}>Рост пополнений с инфляцией</Text>
        <View style={s.periodRowEq}>
          {INFLATION_OPTIONS.map((o) => (
            <Pressable
              key={o.label}
              onPress={() => onPrefs({ goalInflation: o.v })}
              style={[s.periodEq, prefs.goalInflation === o.v && s.periodBtnActive]}
              accessibilityRole="button"
            >
              <Text style={[s.periodText, prefs.goalInflation === o.v && s.periodTextActive]}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* What we have and what is needed */}
      <Text style={s.sectionTitle}>Доход</Text>
      <View style={s.card}>
        <Row k="По плану на 12 месяцев, нетто" v={loading ? '…' : plan.plannedNet !== null ? money(plan.plannedNet, 0, cur) : 'нет выплат в плане'} />
        <Row k="Факт за 12 месяцев, нетто" v={loading ? '…' : plan.factNet !== null ? money(plan.factNet, 0, cur) : 'операций нет'} />
        <Row k="Доходность нетто" v={`${fmt(plan.netYield * 100, 2)}%`} />
        <Row k="Стоимость портфеля" v={money(data.totalValue, 0, cur)} />
      </View>

      <Text style={s.sectionTitle}>Что нужно</Text>
      <View style={s.card}>
        <Row
          k={`Капитал для цели при текущей доходности`}
          v={plan.requiredCapital !== null ? money(plan.requiredCapital, 0, cur) : '—'}
        />
        <Row
          k={`Пополнение в месяц, чтобы успеть к ${prefs.goalYear}`}
          v={
            plan.requiredMonthly === null
              ? plan.goalYearPast
                ? 'год цели прошёл'
                : '—'
              : plan.requiredMonthly === 0
                ? 'не нужно'
                : money(plan.requiredMonthly, 0, cur)
          }
        />
        <Row k="Портфель через 10 лет" v={tenYear ? moneyShort(tenYear.portfolio, cur) : '—'} />
        <Row k="Доход через 10 лет, в год" v={tenYear ? money(tenYear.income, 0, cur) : '—'} />
      </View>

      {/* Forecast */}
      <Text style={s.sectionTitle}>Прогноз дохода по годам</Text>
      <View style={s.chartCard}>
        <ForecastChart plan={plan} target={prefs.goalIncome} width={chartWidth} height={190} />
        <Text style={s.axisText}>
          Доход реинвестируется, цены активов не растут — осторожная оценка. Пополнения растут с инфляцией, если она задана.
        </Text>
      </View>

      <Text style={s.footer}>{DISCLAIMER_SHORT}</Text>
      <Text style={s.footer}>
        Налог 13% учтён один раз — в доходе. Плановые выплаты могут измениться. Расчёт ориентировочный и не является инвестиционной рекомендацией.
      </Text>
    </ScrollView>
  );
};
