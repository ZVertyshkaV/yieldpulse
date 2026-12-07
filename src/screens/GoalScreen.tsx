// Вкладка «Цель»: сколько пассивного дохода (нетто, ₽/год) и когда он будет достигнут
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IncomeSummary } from '../api/client';
import { buildGoalPlan, HORIZON_YEARS, type GoalPlan, type PlannedIncome } from '../api/goal';
import type { Portfolio, Prefs } from '../types';
import { C } from '../theme';
import { s } from '../styles';
import { fmt, money, moneyShort, plural } from '../utils/format';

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
  { v: null, label: 'выкл' },
  { v: 4, label: '4%' },
  { v: 6, label: '6%' },
  { v: 8, label: '8%' },
];

const years = (n: number) => `${n} ${plural(n, ['год', 'года', 'лет'])}`;

// Кольцо прогресса (0..1). Процент — вниз, чтобы 99,6% не превращалось в «100%».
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
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        )}
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>{percent}%</Text>
        <Text style={{ color: C.dim, fontSize: 11 }}>от цели</Text>
      </View>
    </View>
  );
};

// Доход в год по годам. Линия цели — только если цель задана. Подписи: первый, последний и промежуточные годы.
const ForecastChart: React.FC<{ plan: GoalPlan; target: number; width: number; height: number }> = ({
  plan,
  target,
  width,
  height,
}) => {
  const pts = plan.points;
  if (width <= 0 || height <= 0 || pts.length < 2) return null;

  const pad = { l: 44, r: 8, t: 10, b: 22 };
  const w = Math.max(width - pad.l - pad.r, 1);
  const h = Math.max(height - pad.t - pad.b, 1);
  const hasTarget = target > 0;
  const maxY = Math.max(hasTarget ? target * 1.15 : 0, ...pts.map((p) => p.income), 1);
  const xOf = (i: number) => pad.l + (i / (pts.length - 1)) * w;
  const yOf = (v: number) => pad.t + h - (v / maxY) * h;

  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)} ${yOf(p.income).toFixed(1)}`).join(' ');
  const targetY = yOf(target).toFixed(1);

  const step = Math.max(1, Math.round((pts.length - 1) / 4));
  const labelIdx: number[] = [];
  for (let i = 0; i < pts.length - 1; i += step) labelIdx.push(i);
  labelIdx.push(pts.length - 1);

  return (
    <Svg width={width} height={height}>
      {hasTarget && (
        <>
          <Line x1={pad.l} x2={width - pad.r} y1={targetY} y2={targetY} stroke={C.green} strokeDasharray="4 4" strokeWidth={1} />
          <SvgText x={width - pad.r} y={Number(targetY) - 4} fill={C.green} fontSize={10} textAnchor="end">
            цель
          </SvgText>
        </>
      )}
      <Path d={path} stroke={C.accent} strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      {labelIdx.map((i) => (
        <SvgText
          key={i}
          x={xOf(i)}
          y={height - 6}
          fill={C.dim}
          fontSize={10}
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
  useEffect(() => setTargetDraft(String(prefs.goalIncome)), [prefs.goalIncome]);
  useEffect(() => setAddDraft(prefs.goalMonthlyAdd ? String(prefs.goalMonthlyAdd) : ''), [prefs.goalMonthlyAdd]);

  const yearOptions = useMemo(() => {
    const base = [currentYear + 3, currentYear + 5, currentYear + 7, currentYear + 10];
    if (!base.includes(prefs.goalYear)) base.push(prefs.goalYear);
    return base.sort((a, b) => a - b);
  }, [currentYear, prefs.goalYear]);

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
      }),
    [data.totalValue, income, planned, loading, prefs.goalIncome, currentYear, prefs.goalYear, prefs.goalMonthlyAdd, prefs.goalInflation],
  );

  const cur = data.currency || 'RUB';
  const chartWidth = Math.max(width - 64, 0);
  const tenYear = plan.points[Math.min(10, HORIZON_YEARS)];
  const skipped = income?.skippedFx ?? 0;

  const basisText =
    plan.basis === 'fact'
      ? `Основа: фактические выплаты за последние 12 месяцев (${money(plan.factNet ?? 0, 0, cur)} нетто)`
      : plan.basis === 'plan'
        ? `Основа: объявленные выплаты на 12 месяцев вперёд (${money(plan.plannedNet ?? 0, 0, cur)} нетто). Факта за год нет`
        : 'Основа: выплат не найдено, условная доходность 6% годовых до налога — это оценка, не факт';

  let banner: { text: string; color: string };
  if (demo) {
    banner = { text: 'Демо-режим: прогноз построен на вымышленных данных', color: C.dim };
  } else if (loading) {
    banner = { text: 'Загружаем доходы и план выплат…', color: C.dim };
  } else if (prefs.goalIncome <= 0) {
    banner = { text: 'Укажите желаемый доход в год', color: C.dim };
  } else if (plan.reachIndex === null) {
    banner = { text: `В горизонте ${years(HORIZON_YEARS)} цель не достигается при текущих условиях`, color: C.red };
  } else if (plan.reachIndex === 0) {
    banner = { text: 'Цель уже достигнута: доход по основе прогноза не меньше желаемого', color: C.green };
  } else if (plan.goalYearPast) {
    banner = { text: `Год цели уже прошёл. Цель достижима через ${years(plan.reachIndex)}`, color: C.dim };
  } else if ((plan.shiftYears ?? 0) >= 0) {
    banner = { text: `Цель достигается к ${plan.reachYear}: на ${years(plan.shiftYears ?? 0)} раньше ${prefs.goalYear}`, color: C.green };
  } else {
    banner = { text: `Цель достигается к ${plan.reachYear}: на ${years(-(plan.shiftYears ?? 0))} позже ${prefs.goalYear}`, color: C.red };
  }

  const commitTarget = () => {
    const n = Number(targetDraft.replace(/\s/g, '').replace(',', '.'));
    if (Number.isFinite(n) && n > 0) onPrefs({ goalIncome: Math.round(n) });
    else setTargetDraft(String(prefs.goalIncome));
  };
  const commitAdd = () => {
    const n = Number(addDraft.replace(/\s/g, '').replace(',', '.'));
    onPrefs({ goalMonthlyAdd: Number.isFinite(n) && n >= 0 ? Math.round(n) : 0 });
  };

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      {demo && (
        <View style={s.demoBanner}>
          <Text style={s.demoText}>Демо-режим: прогноз построен на вымышленных данных</Text>
        </View>
      )}

      <Text style={s.sectionTitle}>Желаемый доход</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Нетто, ₽ в год</Text>
        <TextInput
          style={s.input}
          keyboardType="number-pad"
          value={targetDraft}
          onChangeText={setTargetDraft}
          onEndEditing={commitTarget}
          onSubmitEditing={commitTarget}
          placeholder="например, 150000"
          placeholderTextColor="#5A6472"
        />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Год цели</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
          {yearOptions.map((y) => {
            const on = prefs.goalYear === y;
            return (
              <Pressable key={y} onPress={() => onPrefs({ goalYear: y })} style={[s.periodBtn, on && s.periodBtnActive]} accessibilityRole="button">
                <Text style={[s.periodText, on && s.periodTextActive]}>{y}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Пополнение, ₽ в месяц</Text>
        <TextInput
          style={s.input}
          keyboardType="number-pad"
          value={addDraft}
          onChangeText={setAddDraft}
          onEndEditing={commitAdd}
          onSubmitEditing={commitAdd}
          placeholder="0"
          placeholderTextColor="#5A6472"
        />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Рост пополнений с инфляцией, в год</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
          {INFLATION_OPTIONS.map((o) => {
            const on = prefs.goalInflation === o.v;
            return (
              <Pressable key={o.label} onPress={() => onPrefs({ goalInflation: o.v })} style={[s.periodBtn, on && s.periodBtnActive]} accessibilityRole="button">
                <Text style={[s.periodText, on && s.periodTextActive]}>{o.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[s.card, { alignItems: 'center', marginTop: 12 }]}>
        <ProgressRing progress={plan.progress} size={160} />
        <Text style={{ color: banner.color, fontSize: 14, fontWeight: '700', textAlign: 'center', marginTop: 12 }}>
          {banner.text}
        </Text>
        {!loading && !demo && <Text style={[s.hint, { textAlign: 'center', marginTop: 6 }]}>{basisText}</Text>}
        {skipped > 0 && (
          <Text style={[s.hint, { textAlign: 'center', marginTop: 6, color: C.red }]}>
            Не учтено выплат в валюте без курса: {skipped}. Доход может быть занижен.
          </Text>
        )}
      </View>

      <Text style={s.sectionTitle}>Доход</Text>
      <View style={s.card}>
        <Row k="По плану на 12 месяцев, нетто" v={loading ? '…' : plan.plannedNet !== null ? money(plan.plannedNet, 0, cur) : 'нет выплат в плане'} />
        <Row k="Факт за 12 месяцев, нетто" v={loading ? '…' : plan.factNet !== null ? money(plan.factNet, 0, cur) : 'операций нет'} />
        <Row k="Доходность нетто, основа" v={`${fmt(plan.netYield * 100, 2)}%`} />
        <Row k="Стоимость портфеля" v={money(data.totalValue, 0, cur)} />
      </View>

      <Text style={s.sectionTitle}>Что нужно</Text>
      <View style={s.card}>
        <Row
          k="Капитал, чтобы доход = цели (при текущей доходности)"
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

      <View style={s.chartCard}>
        <ForecastChart plan={plan} target={prefs.goalIncome} width={chartWidth} height={170} />
        <Text style={s.axisText}>
          Доход в год по годам. Доход реинвестируется, цены активов не растут — осторожная оценка. Пополнения растут с инфляцией, если она задана.
        </Text>
      </View>

      <Text style={s.footer}>
        Расчёт ориентировочный и не является инвестиционной рекомендацией. Налог 13% учтён один раз — в доходе. Плановые выплаты могут измениться.
      </Text>
    </ScrollView>
  );
};
