// Экран «Цель»: когда портфель начнёт приносить нужный пассивный доход.
// Своя логика: считаем не «накопления», а именно доход, который приносит портфель.
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import type { Portfolio, Prefs } from '../types';
import type { IncomeSummary } from '../api/client';
import { buildGoalPlan, passiveIncomeFrom, incomeAssetsShare } from '../api/goal';
import { C } from '../theme';
import { fmt, money, moneyShort, pct, signedPct } from '../utils/format';
import { s } from '../styles';

const HORIZON = 12;

// ---------- Кольцо прогресса ----------
const ProgressRing: React.FC<{ progress: number; size?: number }> = ({ progress, size = 132 }) => {
  const stroke = 11;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const shown = Math.max(0, Math.min(progress, 1));
  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.card2} strokeWidth={stroke} fill="none" />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={C.accent}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${c * shown} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <SvgText
        x={size / 2}
        y={size / 2 + 7}
        fill={C.text}
        fontSize={size * 0.22}
        fontWeight="800"
        textAnchor="middle"
      >
        {fmt(shown * 100, shown < 0.1 && shown > 0 ? 1 : 0)}%
      </SvgText>
    </Svg>
  );
};

// ---------- График прогноза ----------
const ForecastChart: React.FC<{
  width: number;
  base: Array<{ year: number; income: number }>;
  safe: Array<{ year: number; income: number }>;
  target: number;
  targetYear: number;
}> = ({ width, base, safe, target, targetYear }) => {
  const h = 190;
  const padL = 44;
  const padR = 12;
  const padT = 16;
  const padB = 26;
  const w = Math.max(width - padL - padR, 60);

  const all = [...base, ...safe].map((p) => p.income);
  const maxY = Math.max(target * 1.15, ...all, 1);
  const years = base.map((p) => p.year);
  const minYear = years[0] ?? new Date().getFullYear();
  const maxYear = years[years.length - 1] ?? minYear + 1;
  const spanYear = Math.max(maxYear - minYear, 1);

  const x = (year: number) => padL + ((year - minYear) / spanYear) * w;
  const y = (v: number) => padT + (1 - v / maxY) * (h - padT - padB);

  const path = (pts: Array<{ year: number; income: number }>): string => {
    if (pts.length < 2) return '';
    let d = `M ${x(pts[0].year)} ${y(pts[0].income)}`;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const cx = (x(p0.year) + x(p1.year)) / 2;
      d += ` C ${cx} ${y(p0.income)}, ${cx} ${y(p1.income)}, ${x(p1.year)} ${y(p1.income)}`;
    }
    return d;
  };

  // Подписи по оси Y: 4 уровня
  const yTicks = [0, maxY / 3, (maxY * 2) / 3, maxY];

  return (
    <Svg width={width} height={h}>
      {yTicks.map((v, i) => (
        <React.Fragment key={i}>
          <Line x1={padL} y1={y(v)} x2={padL + w} y2={y(v)} stroke={C.line} strokeWidth={1} />
          <SvgText x={padL - 6} y={y(v) + 4} fill={C.dim} fontSize={9} textAnchor="end">
            {moneyShort(v)}
          </SvgText>
        </React.Fragment>
      ))}

      {/* Горизонт цели */}
      <Line
        x1={padL}
        y1={y(target)}
        x2={padL + w}
        y2={y(target)}
        stroke={C.green}
        strokeWidth={1.2}
        strokeDasharray="4 4"
      />

      {/* Год цели */}
      {targetYear >= minYear && targetYear <= maxYear && (
        <Line
          x1={x(targetYear)}
          y1={padT}
          x2={x(targetYear)}
          y2={h - padB}
          stroke={C.accent}
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />
      )}

      <Path d={path(safe)} stroke={'#A78BFA'} strokeWidth={2} fill="none" />
      <Path d={path(base)} stroke={C.accent} strokeWidth={2.4} fill="none" />

      {years
        .filter((_, i) => i % Math.ceil(years.length / 5) === 0)
        .map((yr) => (
          <SvgText key={yr} x={x(yr)} y={h - 8} fill={C.dim} fontSize={9} textAnchor="middle">
            {yr}
          </SvgText>
        ))}
    </Svg>
  );
};

// ---------- Метрика ----------
const Metric: React.FC<{ label: string; value: string; hint?: string; color: string }> = ({
  label,
  value,
  hint,
  color,
}) => (
  <View style={[s.card, { flex: 1, minWidth: 150 }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color, marginRight: 6 }} />
      <Text style={s.statLabel}>{label}</Text>
    </View>
    <Text style={[s.statValue, { fontSize: 16 }]}>{value}</Text>
    {hint ? <Text style={s.updateFootnote}>{hint}</Text> : null}
  </View>
);

type Props = {
  data: Portfolio | null;
  income: IncomeSummary | null;
  prefs: Prefs;
  onPrefs: (patch: Partial<Prefs>) => void;
  demo: boolean;
};

export const GoalScreen: React.FC<Props> = ({ data, income, prefs, onPrefs, demo }) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [openParams, setOpenParams] = useState(false);
  const [targetDraft, setTargetDraft] = useState(String(prefs.goalIncome));
  const [addDraft, setAddDraft] = useState(String(prefs.goalMonthlyAdd));

  const currentIncome = useMemo(
    () => passiveIncomeFrom(income, data?.positions ?? [], data?.totalValue ?? 0),
    [income, data],
  );

  const plan = useMemo(
    () =>
      buildGoalPlan(
        data,
        currentIncome,
        prefs.goalIncome,
        prefs.goalYear,
        prefs.goalMonthlyAdd,
        prefs.goalInflation,
        HORIZON,
      ),
    [data, currentIncome, prefs.goalIncome, prefs.goalYear, prefs.goalMonthlyAdd, prefs.goalInflation],
  );

  const assetsShare = useMemo(() => incomeAssetsShare(data?.positions ?? []), [data]);

  if (!plan || !data) {
    return (
      <View style={[s.center, { padding: 24 }]}>
        <Text style={s.emptyText}>Нет данных для расчёта цели</Text>
        <Text style={s.emptyHint}>Подключите токен Т-Инвестиций в настройках</Text>
      </View>
    );
  }

  const late = plan.shift !== null && plan.shift < 0;
  const early = plan.shift !== null && plan.shift > 0;

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}>
      {demo && (
        <View style={s.demoBanner}>
          <Text style={s.demoText}>Демо-режим · данные вымышленные</Text>
        </View>
      )}

      {/* Кольцо + доход */}
      <View style={[s.card, { alignItems: 'center', paddingVertical: 22 }]}>
        <ProgressRing progress={plan.progress} />
        <Text style={[s.label, { marginTop: 14 }]}>Пассивный доход</Text>
        <Text style={{ color: C.text, fontSize: 21, fontWeight: '800' }} numberOfLines={1}>
          {money(plan.currentIncome, 0)} / {money(plan.target, 0)} в год
        </Text>
        <Text style={[s.updateFootnote, { marginTop: 8 }]}>
          {plan.reachYear !== null
            ? late
              ? `⚠ Ориентировочно к ${plan.reachYear} году`
              : `✓ Достижимо к ${plan.reachYear} году`
            : 'В горизонте 12 лет цель не достигается'}
        </Text>
      </View>

      {/* График */}
      <View style={s.chartCard}>
        <ForecastChart
          width={width - 32}
          base={plan.base.years}
          safe={plan.safe.years}
          target={plan.target}
          targetYear={plan.targetYear}
        />
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 14, height: 3, backgroundColor: C.accent, borderRadius: 2 }} />
            <Text style={s.axisText}>Основной</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 14, height: 3, backgroundColor: '#A78BFA', borderRadius: 2 }} />
            <Text style={s.axisText}>Осторожный</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 14, height: 1.5, backgroundColor: C.green }} />
            <Text style={s.axisText}>Цель {moneyShort(plan.target)}</Text>
          </View>
        </View>
      </View>

      {/* Риск */}
      {(late || early) && (
        <View
          style={[
            s.card,
            {
              borderLeftWidth: 3,
              borderLeftColor: late ? '#E8A33D' : C.green,
              backgroundColor: late ? 'rgba(232,163,61,0.10)' : 'rgba(107,203,119,0.10)',
            },
          ]}
        >
          <Text style={{ color: late ? '#E8A33D' : C.green, fontSize: 12, fontWeight: '800', marginBottom: 6 }}>
            {late ? 'РИСК' : 'ЗАПАС'}
          </Text>
          <Text style={{ color: C.text, fontSize: 13.5, lineHeight: 20 }}>
            {late
              ? `При текущем темпе цель будет достигнута в ${plan.reachYear} году — на ${Math.abs(plan.shift!)} ${Math.abs(plan.shift!) === 1 ? 'год' : 'года'} позже, чем вы планировали (${plan.targetYear}).`
              : `Цель будет достигнута в ${plan.reachYear} году — на ${plan.shift} ${plan.shift === 1 ? 'год' : 'года'} раньше плана (${plan.targetYear}).`}
          </Text>
        </View>
      )}

      {/* Метрики */}
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <Metric
          label="Див. доходность"
          value={pct(plan.yieldPct, 2)}
          hint="на текущий портфель"
          color="#4C9BE8"
        />
        <Metric
          label="Доходные активы"
          value={pct(assetsShare * 100, 0)}
          hint="акции, облигации, фонды"
          color="#A78BFA"
        />
        <Metric
          label="Портфель"
          value={moneyShort(data.totalValue) + ' ₽'}
          hint={`через 10 лет: ${moneyShort(plan.base.years[9]?.portfolio ?? 0)} ₽`}
          color={C.green}
        />
        <Metric
          label="Осторожный сценарий"
          value={plan.safe.reachYear ? String(plan.safe.reachYear) : '—'}
          hint="пессимистичная оценка"
          color="#E8A33D"
        />
      </View>

      {/* Инфляция */}
      {plan.inflationTarget !== null ? (
        <View style={[s.card, { backgroundColor: 'rgba(167,139,250,0.10)', borderWidth: 1, borderColor: 'rgba(167,139,250,0.28)' }]}>
          <Text style={{ color: '#A78BFA', fontSize: 12, fontWeight: '800', marginBottom: 6 }}>
            ИНТЕРЕСНО ЗНАТЬ
          </Text>
          <Text style={{ color: C.text, fontSize: 13, lineHeight: 20 }}>
            С поправкой на инфляцию {prefs.goalInflation}% к {plan.targetYear} году ваша цель —
            это {money(plan.inflationTarget, 0)} в год. Поправку можно выключить в параметрах ниже.
          </Text>
        </View>
      ) : (
        <View style={s.card}>
          <Text style={{ color: C.dim, fontSize: 13, lineHeight: 20 }}>
            Включите поправку на инфляцию в параметрах ниже, чтобы увидеть реальную покупательную
            способность цели к {plan.targetYear} году.
          </Text>
        </View>
      )}

      {/* Параметры */}
      <Pressable
        style={[s.btn, s.btnGhost]}
        onPress={() => setOpenParams((v) => !v)}
        accessibilityRole="button"
      >
        <Text style={s.btnGhostText}>
          {openParams ? '− Свернуть параметры' : '+ Все параметры и сценарии'}
        </Text>
      </Pressable>

      {openParams && (
        <View style={s.card}>
          <Text style={s.inputLabel}>Цель: доход в год, ₽</Text>
          <TextInput
            style={s.searchInput}
            keyboardType="numeric"
            value={targetDraft}
            onChangeText={setTargetDraft}
            onEndEditing={() => {
              const n = parseInt(targetDraft.replace(/\D/g, ''), 10);
              if (Number.isFinite(n) && n > 0) onPrefs({ goalIncome: n });
              else setTargetDraft(String(prefs.goalIncome));
            }}
            placeholder="50000"
            placeholderTextColor={C.dim}
          />

          <Text style={s.inputLabel}>Пополнение в месяц, ₽</Text>
          <TextInput
            style={s.searchInput}
            keyboardType="numeric"
            value={addDraft}
            onChangeText={setAddDraft}
            onEndEditing={() => {
              const n = parseInt(addDraft.replace(/\D/g, ''), 10);
              onPrefs({ goalMonthlyAdd: Number.isFinite(n) && n >= 0 ? n : 0 });
              if (!Number.isFinite(n)) setAddDraft('0');
            }}
            placeholder="0"
            placeholderTextColor={C.dim}
          />

          <Text style={s.inputLabel}>Год достижения</Text>
          {[3, 5, 7, 10].map((offset) => {
            const year = new Date().getFullYear() + offset;
            const on = prefs.goalYear === year;
            return (
              <Pressable
                key={year}
                onPress={() => onPrefs({ goalYear: year })}
                style={[s.periodBtn, on && s.periodBtnActive, { marginRight: 8, marginBottom: 8 }]}
              >
                <Text style={[s.periodText, on && s.periodTextActive]}>{year}</Text>
              </Pressable>
            );
          })}

          <Text style={s.inputLabel}>Поправка на инфляцию</Text>
          {[
            { v: null, label: 'Выкл' },
            { v: 4, label: '4%' },
            { v: 6, label: '6%' },
            { v: 8, label: '8%' },
          ].map((o) => {
            const on = prefs.goalInflation === o.v;
            return (
              <Pressable
                key={String(o.v)}
                onPress={() => onPrefs({ goalInflation: o.v })}
                style={[s.periodBtn, on && s.periodBtnActive, { marginRight: 8, marginBottom: 8 }]}
              >
                <Text style={[s.periodText, on && s.periodTextActive]}>{o.label}</Text>
              </Pressable>
            );
          })}

          <Text style={[s.updateFootnote, { textAlign: 'left', marginTop: 12 }]}>
            Прогноз — арифметика на текущих данных, не инвестиционная рекомендация.
            Считаем, что выплаты реинвестируются, налог 13%, доходность сохраняется.
          </Text>
        </View>
      )}
    </ScrollView>
  );
};

// ============================================================================