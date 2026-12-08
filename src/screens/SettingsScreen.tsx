
// Экран «Настройки»: токен, данные, внешний вид, порядок вкладок, документы
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PERIOD_LIST, periodLabel, type AccentKey, type ChartPeriod, type Prefs, type Tab, type TextSize, type ThemeMode } from '../types';
import { C, ACCENTS } from '../theme';
import { s } from '../styles';
import { dateTime } from '../utils/format';
import { Dialog, LegalModal, type DialogButton } from '../components/Dialog';
import { FeedbackCard } from '../components/Feedback';
import { PRIVACY_TEXT, PRIVACY_TITLE, SUPPORT_EMAIL, TERMS_TEXT, TERMS_TITLE } from '../legal';
import {
  APK_URL,
  checkForUpdate,
  currentVersion,
  updateApp,
  type LatestRelease,
} from '../api/updater';

const TAB_LABELS: Record<Tab, string> = {
  portfolio: 'Портфель',
  goal: 'Цель',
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
  onCheck: (token: string) => Promise<{ title: string; message: string }>;
  appVersion: string;
  prefs: Prefs;
  onPrefs: (patch: Partial<Prefs>) => void;
  onMoveTab: (index: number, dir: -1 | 1) => void;
  onClearCache: () => Promise<void>;
  onResetPrefs: () => void;
};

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

const PERIOD_OPTIONS: Array<{ v: ChartPeriod; label: string }> = PERIOD_LIST.map((p) => ({ v: p, label: periodLabel(p) }));

const REFRESH_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 30, label: '30 сек' },
  { v: 60, label: '1 мин' },
  { v: 120, label: '2 мин' },
];

const CRYPTO_CURRENCY_OPTIONS: Array<{ v: 'rub' | 'usd'; label: string }> = [
  { v: 'rub', label: '₽ Рубли' },
  { v: 'usd', label: '$ Доллары' },
];

const SOON_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 7, label: '7 дн' },
  { v: 14, label: '14 дн' },
  { v: 30, label: '30 дн' },
];

const TAX_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 13, label: '13%' },
  { v: 15, label: '15%' },
];

const TAB_START_OPTIONS: Array<{ v: Tab; label: string }> = (Object.keys(TAB_LABELS) as Tab[]).map((k) => ({
  v: k,
  label: TAB_LABELS[k],
}));

const CRYPTO_DAYS_OPTIONS: Array<{ v: Prefs['cryptoDays']; label: string }> = [
  { v: 7, label: '7 д' },
  { v: 30, label: '30 д' },
  { v: 90, label: '90 д' },
  { v: 180, label: '6 мес' },
  { v: 365, label: '1 год' },
];

const ANALYTICS_VIEW_OPTIONS: Array<{ v: 'positions' | 'sectors' | 'income' | 'calendar'; label: string }> = [
  { v: 'positions', label: 'Позиции' },
  { v: 'sectors', label: 'Отрасли' },
  { v: 'income', label: 'Доход' },
  { v: 'calendar', label: 'Календарь' },
];

const CUSTOM = -1;
const HIDE_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 0, label: 'выкл' },
  { v: 500, label: '500 ₽' },
  { v: 1000, label: '1 000 ₽' },
  { v: 5000, label: '5 000 ₽' },
  { v: CUSTOM, label: 'Своя' },
];

const THEME_OPTIONS: Array<{ v: ThemeMode; label: string }> = [
  { v: 'dark', label: 'Тёмная' },
  { v: 'light', label: 'Светлая' },
  { v: 'system', label: 'Системная' },
  { v: 'glass', label: 'Стекло' },
];

const ACCENT_OPTIONS: Array<{ v: AccentKey; label: string }> = [
  { v: 'gold', label: 'Золотой' },
  { v: 'green', label: 'Зелёный' },
  { v: 'blue', label: 'Синий' },
  { v: 'purple', label: 'Фиолетовый' },
  { v: 'red', label: 'Красный' },
  { v: 'orange', label: 'Оранжевый' },
  { v: 'teal', label: 'Бирюзовый' },
  { v: 'pink', label: 'Розовый' },
];

const TEXT_OPTIONS: Array<{ v: TextSize; label: string }> = [
  { v: 'small', label: 'Мелкий' },
  { v: 'normal', label: 'Обычный' },
  { v: 'large', label: 'Крупный' },
];

type DialogState = { title: string; message?: string; buttons: DialogButton[] } | null;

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
  onClearCache,
  onResetPrefs,
}) => {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(token);
  const [visible, setVisible] = useState(false);
  const [checking, setChecking] = useState(false);
  const [dlg, setDlg] = useState<DialogState>(null);
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null);

  // Состояние обновления через GitHub Releases
  const [latest, setLatest] = useState<LatestRelease | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadPhase, setDownloadPhase] = useState<number | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    setCheckingUpdate(true);
    setUpdateError(null);
    try {
      const rel = await checkForUpdate();
      setLatest(rel);
    } catch (e) {
      setUpdateError(e instanceof Error ? e.message : 'не удалось проверить обновление');
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  // Проверяем при открытии экрана — один раз
  useEffect(() => {
    void runCheck();
  }, [runCheck]);

  const beginDownload = useCallback(async () => {
    setDownloading(true);
    setDownloadPhase(0);
    setUpdateError(null);
    try {
      await updateApp((v) => setDownloadPhase(v));
      // Скачалось и установщик запущен — остальное делает Android
      setUpdateError(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'не удалось скачать обновление';
      setUpdateError(msg);
      setDlg({
        title: 'Обновление не удалось',
        message: `${msg}\n\nЕсли установка запрещена, разрешите приложению установку в настройках Android.`,
        buttons: [{ text: 'Закрыть' }, { text: 'Открыть ссылку', onPress: () => void Linking.openURL(APK_URL) }],
      });
    } finally {
      setDownloading(false);
      setDownloadPhase(null);
    }
  }, []);

  const onUpdatePress = useCallback(() => {
    if (!latest) {
      void runCheck();
      return;
    }
    setDlg({
      title: `Обновить до ${latest.version}?`,
      message: `Скачается ${latest.sizeMb} МБ. После загрузки Android попросит подтвердить установку. Токен и настройки сохранятся.`,
      buttons: [{ text: 'Отмена' }, { text: 'Скачать', onPress: () => void beginDownload() }],
    });
  }, [latest, beginDownload, runCheck]);

  useEffect(() => setDraft(token), [token]);

  const trimmed = draft.trim();
  const canSave = trimmed.length >= 20 && !busy;

  const presetHide = HIDE_OPTIONS.some((o) => o.v === prefs.hideBelow && o.v !== CUSTOM);
  // Режим «Своя» хранится отдельно: иначе поле исчезало бы, как только введённое число совпало с пресетом
  const [customHide, setCustomHide] = useState(!presetHide);
  const hideValue = customHide ? CUSTOM : prefs.hideBelow;

  const handleSave = () =>
    setDlg({
      title: 'Сохранить токен?',
      message:
        'Токен хранится только на этом устройстве в зашифрованном виде и никуда не отправляется, кроме серверов Т-Инвестиций.',
      buttons: [{ text: 'Отмена' }, { text: 'Сохранить', onPress: () => onSave(trimmed) }],
    });

  const handleCheck = async () => {
    if (!trimmed) return;
    setChecking(true);
    try {
      const r = await onCheck(trimmed);
      setDlg({ title: r.title, message: r.message, buttons: [{ text: 'Понятно' }] });
    } finally {
      setChecking(false);
    }
  };

  const handleClear = () =>
    setDlg({
      title: 'Удалить токен?',
      message: 'Приложение вернётся в демо-режим.',
      buttons: [{ text: 'Отмена' }, { text: 'Удалить', destructive: true, onPress: onClear }],
    });

  const handleClearCache = () =>
    setDlg({
      title: 'Очистить кэш?',
      message: 'Справочники инструментов загрузятся заново при следующем обновлении.',
      buttons: [
        { text: 'Отмена' },
        {
          text: 'Очистить',
          onPress: () => {
            void onClearCache();
          },
        },
      ],
    });

  const handleReset = () =>
    setDlg({
      title: 'Сбросить настройки?',
      message: 'Все настройки вернутся к значениям по умолчанию. Токен не удаляется.',
      buttons: [{ text: 'Отмена' }, { text: 'Сбросить', destructive: true, onPress: onResetPrefs }],
    });

  return (
    <ScrollView
      contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={s.sectionTitle}>Подключение</Text>
      <Text style={s.hint}>
        Нужен токен только для чтения. Т-Инвестиции → Настройки → Токены для API → выпустить
        токен с доступом «только чтение». Приложение читает портфель и ничего не покупает и не
        продаёт.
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
          {checking ? <ActivityIndicator color={C.text} /> : <Text style={s.btnGhostText}>Проверить токен</Text>}
        </Pressable>

        <Pressable style={[s.btn, s.btnPrimary, !canSave && s.btnDisabled]} disabled={!canSave} onPress={handleSave}>
          {busy ? <ActivityIndicator color="#0B0E11" /> : <Text style={s.btnPrimaryText}>Сохранить и загрузить</Text>}
        </Pressable>

        <Pressable style={[s.btn, s.btnGhost, !token && s.btnDisabled]} onPress={handleClear} disabled={!token}>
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
        <Text style={s.inputLabel}>Стартовая вкладка при открытии</Text>
        <Chips options={TAB_START_OPTIONS} value={prefs.defaultTab} onChange={(v) => onPrefs({ defaultTab: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Стартовый вид аналитики</Text>
        <Chips
          options={ANALYTICS_VIEW_OPTIONS}
          value={prefs.defaultAnalyticsView}
          onChange={(v) => onPrefs({ defaultAnalyticsView: v })}
        />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Интервал автообновления</Text>
        <Chips
          options={REFRESH_OPTIONS}
          value={prefs.refreshIntervalSec}
          onChange={(v) => onPrefs({ refreshIntervalSec: v })}
        />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Порог «скоро» в календаре выплат</Text>
        <Chips options={SOON_OPTIONS} value={prefs.calendarSoonDays} onChange={(v) => onPrefs({ calendarSoonDays: v })} />
        <SwitchRow label="Прогноз дивидендов в календаре" value={prefs.forecastEnabled} onChange={(v) => onPrefs({ forecastEnabled: v })} />
        <View style={{ height: 8 }} />
        <Text style={s.inputLabel}>Ставка НДФЛ для расчёта «нетто»</Text>
        <Chips options={TAX_OPTIONS} value={prefs.taxRate} onChange={(v) => onPrefs({ taxRate: v === 15 ? 15 : 13 })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Скрывать позиции дешевле</Text>
        <Chips
          options={HIDE_OPTIONS}
          value={hideValue}
          onChange={(v) => {
            if (v === CUSTOM) {
              setCustomHide(true);
              if (presetHide) onPrefs({ hideBelow: 2000 });
            } else {
              setCustomHide(false);
              onPrefs({ hideBelow: v });
            }
          }}
        />
        {customHide && (
          <View style={{ marginTop: 10 }}>
            <Text style={s.inputLabel}>Сумма в ₽</Text>
            <TextInput
              style={s.input}
              keyboardType="number-pad"
              value={prefs.hideBelow ? String(prefs.hideBelow) : ''}
              onChangeText={(t) => onPrefs({ hideBelow: Number(t.replace(/\D/g, '')) || 0 })}
              placeholder="например, 3000"
              placeholderTextColor="#5A6472"
            />
          </View>
        )}

        <View style={{ height: 8 }} />
        <SwitchRow label="Показывать заблокированные" value={prefs.showBlocked} onChange={(v) => onPrefs({ showBlocked: v })} />
        <SwitchRow label="Обновлять при открытии" value={prefs.refreshOnOpen} onChange={(v) => onPrefs({ refreshOnOpen: v })} />
        <SwitchRow label="Автообновление" value={prefs.autoRefresh} onChange={(v) => onPrefs({ autoRefresh: v })} />
        <SwitchRow label="Показывать криптовалюты" value={prefs.cryptoEnabled} onChange={(v) => onPrefs({ cryptoEnabled: v })} />
        <SwitchRow label="Скрывать суммы (глазик)" value={prefs.hideBalances} onChange={(v) => onPrefs({ hideBalances: v })} />
        <SwitchRow
          label="Купоны в календаре выплат"
          value={prefs.calendarShowCoupons}
          onChange={(v) => onPrefs({ calendarShowCoupons: v })}
        />

        {prefs.cryptoEnabled && (
          <>
            <View style={{ height: 12 }} />
            <Text style={s.inputLabel}>Валюта котировок крипты</Text>
            <Chips
              options={CRYPTO_CURRENCY_OPTIONS}
              value={prefs.cryptoCurrency}
              onChange={(v) => onPrefs({ cryptoCurrency: v })}
            />

            <View style={{ height: 12 }} />
            <Text style={s.inputLabel}>Период графика крипты по умолчанию</Text>
            <Chips options={CRYPTO_DAYS_OPTIONS} value={prefs.cryptoDays} onChange={(v) => onPrefs({ cryptoDays: v })} />
          </>
        )}
      </View>

      <Text style={s.sectionTitle}>Внешний вид</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Тема</Text>
        <Chips options={THEME_OPTIONS} value={prefs.themeMode} onChange={(v) => onPrefs({ themeMode: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Акцентный цвет</Text>
        <Chips options={ACCENT_OPTIONS} value={prefs.accent} onChange={(v) => onPrefs({ accent: v })} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {Object.values(ACCENTS).map((c) => (
            <View key={c} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: c }} />
          ))}
        </View>

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Размер текста</Text>
        <Chips options={TEXT_OPTIONS} value={prefs.textSize} onChange={(v) => onPrefs({ textSize: v })} />

        <View style={{ height: 12 }} />
        <SwitchRow
          label="Компактный список позиций"
          value={prefs.compactMode}
          onChange={(v) => onPrefs({ compactMode: v })}
        />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Сортировка позиций</Text>
        <Chips
          options={[
            { v: 'value' as const, label: 'По стоимости' },
            { v: 'yield' as const, label: 'По доходности' },
            { v: 'name' as const, label: 'По названию' },
            { v: 'type' as const, label: 'По типу' },
          ]}
          value={prefs.sortBy}
          onChange={(v) => onPrefs({ sortBy: v })}
        />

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

      <Text style={s.sectionTitle}>Обновление</Text>
      <View style={s.card}>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Установлено</Text>
          <Text style={s.infoVal}>{currentVersion()}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Доступно</Text>
          <Text style={s.infoVal}>
            {checkingUpdate ? 'проверяю…' : latest ? latest.version : 'последняя'}
          </Text>
        </View>

        {latest && (
          <Text style={s.hint}>
            Новее на {latest.sizeMb} МБ. Нажмите кнопку — Android спросит разрешение на установку.
          </Text>
        )}

        {!latest && !checkingUpdate && updateError && (
          <Text style={s.description}>{updateError}</Text>
        )}

        {downloadPhase !== null && (
          <View style={s.progressTrack}>
            <View style={[s.progressFill, { width: `${Math.min(100, Math.max(0, Math.round(downloadPhase * 100)))}%` }]} />
          </View>
        )}

        {/* Одна кнопка на всё: проверить, скачать, обновить */}
        <Pressable
          style={[s.btn, s.btnPrimary, (checkingUpdate || downloading) && s.btnDisabled]}
          disabled={checkingUpdate || downloading}
          onPress={onUpdatePress}
        >
          {checkingUpdate || downloading ? (
            <ActivityIndicator color={C.bg} />
          ) : (
            <Text style={s.btnPrimaryText}>
              {latest ? `Обновить до ${latest.version}` : 'Проверить обновление'}
            </Text>
          )}
        </Pressable>

        <Text style={s.updateFootnote}>
          {downloading
            ? 'Скачиваем и передаём установщику Android…'
            : latest
              ? 'Токен и настройки сохранятся.'
              : 'Проверка выполняется автоматически при открытии настроек.'}
        </Text>
      </View>

      <Text style={s.sectionTitle}>Отзыв</Text>
      <FeedbackCard />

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

        <Pressable style={[s.btn, s.btnGhost]} onPress={handleClearCache}>
          <Text style={s.btnGhostText}>Очистить кэш</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={handleReset}>
          <Text style={s.btnGhostText}>Сбросить настройки</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={() => setLegal('privacy')}>
          <Text style={s.btnGhostText}>{PRIVACY_TITLE}</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={() => setLegal('terms')}>
          <Text style={s.btnGhostText}>{TERMS_TITLE}</Text>
        </Pressable>
        <Pressable style={[s.btn, s.btnGhost]} onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}>
          <Text style={s.btnGhostText}>Связаться с разработчиком</Text>
        </Pressable>
      </View>

      <Text style={s.footer}>
        Данные предоставляются Т-Инвестициями. Не является инвестиционной рекомендацией.
        Приложение не связано с Т-Банком и не является его официальным продуктом.
        Все данные хранятся только на устройстве. Токен отправляется только в API Т-Инвестиций.
        Запросы к CoinGecko не содержат персональных данных.
      </Text>

      <Dialog
        visible={dlg !== null}
        title={dlg?.title ?? ''}
        message={dlg?.message}
        buttons={dlg?.buttons ?? []}
        onClose={() => setDlg(null)}
      />
      <LegalModal
        visible={legal !== null}
        title={legal === 'privacy' ? PRIVACY_TITLE : TERMS_TITLE}
        paragraphs={legal === 'privacy' ? PRIVACY_TEXT : TERMS_TEXT}
        onClose={() => setLegal(null)}
      />
    </ScrollView>
  );
};

// ============================================================================

// ==============================================================================

// ==============================================================================
