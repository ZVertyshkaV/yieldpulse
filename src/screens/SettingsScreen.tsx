// Экран «Настройки»: токен, данные, внешний вид, порядок вкладок
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ChartPeriod, Prefs, Tab, ThemeMode, AccentKey, TextSize } from '../types';
import { C } from '../theme';
import { s } from '../styles';
import { dateTime, fmt } from '../utils/format';

const TAB_LABELS: Record<Tab, string> = {
  portfolio: 'Портфель',
  analytics: 'Аналитика',
  settings: 'Настройки',
};

type Props = {
  token: string;
  demo: boolean;
  busy: boolean;
  accountName?: string;
  updatedAt: number | null;
  onSave: (token: string) => void;
  onClear: () => void;
  onDemo: () => void;
  onCheck: (token: string) => Promise<boolean>;
  appVersion: string;
  prefs: Prefs;
  onPrefs: (patch: Partial<Prefs>) => void;
  onMoveTab: (index: number, dir: -1 | 1) => void;
};

// Ряд кнопок-выбора (как периоды на графике)
const Chips = <T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: Array<{ v: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) => (
  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
    {options.map((o) => {
      const on = value === o.v;
      return (
        <Pressable
          key={String(o.v)}
          onPress={() => onChange(o.v)}
          style={[s.periodBtn, on && s.periodBtnActive]}
          accessibilityRole="button"
        >
          <Text style={[s.periodText, on && s.periodTextActive]}>{o.label}</Text>
        </Pressable>
      );
    })}
  </View>
);

const SwitchRow: React.FC<{ label: string; value: boolean; onChange: (v: boolean) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <View style={[s.infoRow, { alignItems: 'center' }]}>
    <Text style={s.infoKey}>{label}</Text>
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ true: C.accent, false: C.line }}
      thumbColor="#FFFFFF"
    />
  </View>
);

const PERIOD_OPTIONS: Array<{ v: ChartPeriod; label: string }> = [
  { v: 7, label: '7 д' },
  { v: 30, label: '30 д' },
  { v: 90, label: '90 д' },
];

const HIDE_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 0, label: 'выкл' },
  { v: 1000, label: `${fmt(1000, 0)} ₽` },
  { v: 5000, label: `${fmt(5000, 0)} ₽` },
  { v: 10000, label: `${fmt(10000, 0)} ₽` },
];

const THEME_OPTIONS: Array<{ v: ThemeMode; label: string }> = [
  { v: 'dark', label: 'Тёмная' },
  { v: 'light', label: 'Светлая' },
  { v: 'system', label: 'Системная' },
];

const ACCENT_OPTIONS: Array<{ v: AccentKey; label: string }> = [
  { v: 'gold', label: 'Золотой' },
  { v: 'green', label: 'Зелёный' },
  { v: 'blue', label: 'Синий' },
  { v: 'purple', label: 'Фиолетовый' },
];

const TEXT_OPTIONS: Array<{ v: TextSize; label: string }> = [
  { v: 'normal', label: 'Обычный' },
  { v: 'large', label: 'Крупный' },
];

export const SettingsScreen: React.FC<Props> = ({
  token,
  demo,
  busy,
  accountName,
  updatedAt,
  onSave,
  onClear,
  onDemo,
  onCheck,
  appVersion,
  prefs,
  onPrefs,
  onMoveTab,
}) => {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(token);
  const [visible, setVisible] = useState(false);
  const [checking, setChecking] = useState(false);

  // Если токен поменялся извне (загрузился из хранилища) — обновляем поле
  useEffect(() => setDraft(token), [token]);

  const trimmed = draft.trim();
  const canSave = trimmed.length >= 20 && !busy;

  const handleSave = () => {
    Alert.alert(
      'Сохранить токен?',
      'Токен хранится только на этом устройстве в зашифрованном виде и никуда не отправляется, кроме серверов Т-Инвестиций.',
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Сохранить', onPress: () => onSave(trimmed) },
      ],
    );
  };

  const handleCheck = async () => {
    if (!trimmed) return;
    setChecking(true);
    try {
      await onCheck(trimmed);
    } finally {
      setChecking(false);
    }
  };

  const handleClear = () => {
    Alert.alert('Удалить токен?', 'Приложение вернётся в демо-режим.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Удалить', style: 'destructive', onPress: onClear },
    ]);
  };

  return (
    <ScrollView
      contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={s.sectionTitle}>Подключение</Text>
      <Text style={s.hint}>
        Нужен токен только для чтения. Т-Инвестиции → Настройки → Токены для API → выпустить
        токен с доступом «только чтение». Приложение читает портфель и ничего не покупает и
        не продаёт.
      </Text>

      <View style={s.card}>
        <View style={s.inputHead}>
          <Text style={s.inputLabel}>Read-only токен</Text>
          <Pressable onPress={() => setVisible((v) => !v)} hitSlop={12}>
            <Text style={s.eye}>{visible ? 'скрыть' : 'показать'}</Text>
          </Pressable>
        </View>

        <TextInput
          style={s.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="t.xxxxxxxxxxxxxxxxxxxxx"
          placeholderTextColor="#5A6472"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          importantForAutofill="no"
          secureTextEntry={!visible}
          multiline={false}
        />

        <Pressable
          style={[s.btn, s.btnGhost, (!trimmed || checking) && s.btnDisabled]}
          disabled={!trimmed || checking}
          onPress={handleCheck}
        >
          {checking ? (
            <ActivityIndicator color={C.text} />
          ) : (
            <Text style={s.btnGhostText}>Проверить токен</Text>
          )}
        </Pressable>

        <Pressable
          style={[s.btn, s.btnPrimary, !canSave && s.btnDisabled]}
          disabled={!canSave}
          onPress={handleSave}
        >
          {busy ? (
            <ActivityIndicator color="#0B0E11" />
          ) : (
            <Text style={s.btnPrimaryText}>Сохранить и загрузить</Text>
          )}
        </Pressable>

        <Pressable
          style={[s.btn, s.btnGhost, !token && s.btnDisabled]}
          onPress={handleClear}
          disabled={!token}
        >
          <Text style={[s.btnGhostText, !token && { color: C.dim }]}>Удалить токен</Text>
        </Pressable>

        <Pressable style={[s.btn, s.btnGhost]} onPress={onDemo} disabled={demo}>
          <Text style={[s.btnGhostText, demo && { color: C.dim }]}>
            {demo ? 'Демо-режим включён' : 'Включить демо-режим'}
          </Text>
        </Pressable>
      </View>

      <Text style={s.sectionTitle}>Данные</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Период графика по умолчанию</Text>
        <Chips options={PERIOD_OPTIONS} value={prefs.defaultPeriod} onChange={(v) => onPrefs({ defaultPeriod: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Скрывать позиции дешевле</Text>
        <Chips options={HIDE_OPTIONS} value={prefs.hideBelow} onChange={(v) => onPrefs({ hideBelow: v })} />

        <View style={{ height: 8 }} />
        <SwitchRow label="Показывать заблокированные" value={prefs.showBlocked} onChange={(v) => onPrefs({ showBlocked: v })} />
        <SwitchRow label="Обновлять при открытии" value={prefs.refreshOnOpen} onChange={(v) => onPrefs({ refreshOnOpen: v })} />
        <SwitchRow label="Автообновление раз в минуту" value={prefs.autoRefresh} onChange={(v) => onPrefs({ autoRefresh: v })} />
      </View>

      <Text style={s.sectionTitle}>Внешний вид</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Тема</Text>
        <Chips options={THEME_OPTIONS} value={prefs.themeMode} onChange={(v) => onPrefs({ themeMode: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Акцентный цвет</Text>
        <Chips options={ACCENT_OPTIONS} value={prefs.accent} onChange={(v) => onPrefs({ accent: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Размер текста</Text>
        <Chips options={TEXT_OPTIONS} value={prefs.textSize} onChange={(v) => onPrefs({ textSize: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Порядок вкладок</Text>
        {prefs.tabOrder.map((key, i) => (
          <View key={key} style={[s.infoRow, { alignItems: 'center' }]}>
            <Text style={s.infoKey}>{TAB_LABELS[key]}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => onMoveTab(i, -1)}
                disabled={i === 0}
                style={[s.periodBtn, i === 0 && s.btnDisabled]}
                accessibilityLabel={`Поднять ${TAB_LABELS[key]}`}
              >
                <Text style={s.periodText}>↑</Text>
              </Pressable>
              <Pressable
                onPress={() => onMoveTab(i, 1)}
                disabled={i === prefs.tabOrder.length - 1}
                style={[s.periodBtn, i === prefs.tabOrder.length - 1 && s.btnDisabled]}
                accessibilityLabel={`Опустить ${TAB_LABELS[key]}`}
              >
                <Text style={s.periodText}>↓</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </View>

      <Text style={s.sectionTitle}>О приложении</Text>
      <View style={s.card}>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Версия</Text>
          <Text style={s.infoVal}>{appVersion}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Платформа</Text>
          <Text style={s.infoVal}>Expo SDK 58</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>API</Text>
          <Text style={s.infoVal}>T-Invest</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Токен</Text>
          <Text style={s.infoVal}>{token ? 'сохранён' : 'не задан'}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Счёт</Text>
          <Text style={s.infoVal} numberOfLines={1}>
            {demo || !accountName ? 'демо' : accountName}
          </Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Обновлено</Text>
          <Text style={s.infoVal}>{dateTime(updatedAt)}</Text>
        </View>
      </View>

      <Text style={s.footer}>
        Данные предоставляются Т-Инвестициями. Не является инвестиционной рекомендацией.
        Приложение не передаёт токен третьим лицам.
      </Text>
    </ScrollView>
  );
};

// ============================================================================
