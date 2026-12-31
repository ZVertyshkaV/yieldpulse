
// Экран «Настройки»: токен, данные, внешний вид, порядок вкладок, документы
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MotionPressable } from '../components/Motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiquidGlass } from '../components/glass/LiquidGlass';
import { Switch as NativeSwitch } from 'react-native-platform-components';

import { PERIOD_LIST, periodLabel, type AccentKey, type ChartPeriod, type Prefs, type Tab, type TextSize, type ThemeMode } from '../types';
import { ACCENTS, C } from '../theme';
import { s } from '../styles';
import { dateTime } from '../utils/format';
import { Dialog, LegalModal, type DialogButton } from '../components/Dialog';
import { WALLPAPERS } from '../components/Wallpaper';
import { PRIVACY_TEXT, PRIVACY_TITLE, SUPPORT_EMAIL, TERMS_TEXT, TERMS_TITLE } from '../legal';
import { openInRuStore } from '../native/rustore';
import { normalizeToken } from '../api/client';
import {
  APK_URL,
  checkForUpdate,
  currentVersion,
  openUpdatePage,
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
  onExportCsv: () => Promise<void> | void;
  onEnablePin: (pin: string) => Promise<void>;
  onDisablePin: () => Promise<void>;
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
        <MotionPressable
          key={String(o.v)}
          onPress={() => onChange(o.v)}
          style={[s.periodBtn, on && s.periodBtnActive]}
          accessibilityRole="button"
        >
          <Text style={[s.periodText, on && s.periodTextActive]}>{o.label}</Text>
        </MotionPressable>
      );
    })}
  </View>
);

const SwitchRow: React.FC<{ label: string; value: boolean; onChange: (v: boolean) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <View style={{ paddingVertical: 4 }}>
    <NativeSwitch value={value} onValueChange={onChange} label={label} color={C.accent} style={{ width: '100%' }} />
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

const SMOOTHING_OPTIONS: Array<{ v: number; label: string }> = [
  { v: 0, label: 'Выкл' },
  { v: 5, label: 'Лёгкое' },
  { v: 10, label: 'Сильное' },
];

const CHART_HEIGHT_OPTIONS: Array<{ v: Prefs['chartHeight']; label: string }> = [
  { v: 'compact', label: 'Компактные' },
  { v: 'normal', label: 'Обычные' },
  { v: 'big', label: 'Крупные' },
];


// Official T-Invest site, opened from "Help"
export const INVEST_URL = 'https://www.tbank.ru/invest/';

// Developer's public profile in the T-Investments social feed
export const INVEST_PROFILE_URL = 'https://2w.ru/social-profile/Vertyshka1000/profile';

// How to issue a read-only token, shown in a dialog (no account access needed)
const TOKEN_HELP = [
  '1. Открой Т-Инвестиции: сайт tbank.ru → Инвестиции, войди в аккаунт.',
  '2. Профиль → Настройки → раздел «Токены для API».',
  '3. Выбери счёт и отметь права: только чтение — портфель, операции, рыночные данные.',
  '4. Нажми «Выпустить токен» и скопируй строку вида t.xxxx…',
  '5. Вставь её в поле «Read-only токен» выше и нажми «Сохранить и загрузить».',
  '',
  'Токен даёт только право читать: продать или купить что-то через него нельзя.',
  'Срок действия выбирай «без ограничений», иначе приложение перестанет обновляться.',
].join('\n');

// Donation: transfer by card number, shared via the system sheet for easy copying
const DONATE_CARD = '2200 1545 2317 8159';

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
  { v: 'amber', label: 'Янтарный' },
  { v: 'copper', label: 'Медный' },
  { v: 'green', label: 'Зелёный' },
  { v: 'blue', label: 'Синий' },
  { v: 'purple', label: 'Фиолетовый' },
  { v: 'red', label: 'Красный' },
  { v: 'orange', label: 'Оранжевый' },
  { v: 'teal', label: 'Бирюзовый' },
  { v: 'pink', label: 'Розовый' },
  { v: 'lime', label: 'Лаймовый' },
  { v: 'indigo', label: 'Индиго' },
  { v: 'cyan', label: 'Голубой' },
  { v: 'magenta', label: 'Пурпурный' },
  { v: 'brown', label: 'Коричневый' },
  { v: 'steel', label: 'Стальной' },
];

// Готовые палитры-наборы (пресеты) убраны: тема и акцент выбираются отдельно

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
  onExportCsv,
  onEnablePin,
  onDisablePin,
}) => {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(token);
  const [visible, setVisible] = useState(false);
  const [checking, setChecking] = useState(false);
  const [dlg, setDlg] = useState<DialogState>(null);
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null);
  const [pinSetupOpen, setPinSetupOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinRepeat, setPinRepeat] = useState('');
  const [securityBusy, setSecurityBusy] = useState(false);
  const [securityError, setSecurityError] = useState('');

  const openExternal = useCallback((url: string, title = 'Не удалось открыть ссылку') => {
    void Linking.openURL(url).catch((error: unknown) => {
      setDlg({
        title,
        message: error instanceof Error ? error.message : 'На устройстве нет подходящего приложения для этой ссылки.',
        buttons: [{ text: 'Закрыть' }],
      });
    });
  }, []);

  // Состояние обновления через GitHub Releases
  const [latest, setLatest] = useState<LatestRelease | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const runCheck = useCallback(async () => {
    if (mountedRef.current) {
      setCheckingUpdate(true);
      setUpdateError(null);
    }
    try {
      const rel = await checkForUpdate();
      if (mountedRef.current) setLatest(rel);
    } catch (e) {
      if (mountedRef.current) {
        setUpdateError(e instanceof Error ? e.message : 'не удалось проверить обновление');
      }
    } finally {
      if (mountedRef.current) setCheckingUpdate(false);
    }
  }, []);

  // Проверяем при открытии экрана — один раз
  useEffect(() => {
    void runCheck();
  }, [runCheck]);

  // RuStore: приложение больше не скачивает и не устанавливает APK само.
  // Открываем браузер — установку выполняет система или магазин.
  const onUpdatePress = useCallback(() => {
    if (!latest) {
      void runCheck();
      return;
    }
    setDlg({
      title: `Обновить до ${latest.version}?`,
      message: `Откроется браузер. Скачайте APK (${latest.sizeMb} МБ) и откройте его — Android подтвердит установку. Токен и настройки сохранятся.`,
      buttons: [
        { text: 'Отмена' },
        {
          text: 'Открыть страницу',
          onPress: () => {
            void openUpdatePage(latest ?? undefined).catch((e: unknown) => {
              setDlg({
                title: 'Не удалось открыть браузер',
                message: e instanceof Error ? e.message : 'Попробуйте позже',
                buttons: [{ text: 'Закрыть' }, { text: 'Открыть ссылку', onPress: () => openExternal(APK_URL, 'Не удалось открыть страницу APK') }],
              });
            });
          },
        },
      ],
    });
  }, [latest, runCheck, openExternal]);

  // RuStore: карточка приложения в магазине — там обновление ставит магазин
  const onRuStorePress = useCallback(() => {
    void openInRuStore().then((ok) => {
      if (ok) return;
      setDlg({
        title: 'RuStore не открылся',
        message: 'Скорее всего магазин не установлен. Скачайте его с rustore.ru и попробуйте снова.',
        buttons: [
          { text: 'Закрыть' },
          { text: 'Сайт RuStore', onPress: () => openExternal('https://www.rustore.ru/', 'Не удалось открыть RuStore') },
        ],
      });
    });
  }, [openExternal]);

  useEffect(() => setDraft(token), [token]);

  const trimmed = normalizeToken(draft);
  const canSave = trimmed.length >= 20 && !busy;

  const presetHide = HIDE_OPTIONS.some((o) => o.v === prefs.hideBelow && o.v !== CUSTOM);
  // Режим «Своя» хранится отдельно: иначе поле исчезало бы, как только введённое число совпало с пресетом
  const [customHide, setCustomHide] = useState(!presetHide);
  const [hideDraft, setHideDraft] = useState(() => (presetHide ? '' : String(prefs.hideBelow || '')));
  const hideValue = customHide ? CUSTOM : prefs.hideBelow;

  const handleSave = () =>
    setDlg({
      title: 'Сохранить токен?',
      message:
        'Токен хранится только на этом устройстве в зашифрованном виде и никуда не отправляется, кроме серверов Т-Инвестиций.',
      buttons: [{ text: 'Отмена' }, { text: 'Сохранить', onPress: () => onSave(trimmed) }],
    });

  const handleCheck = async () => {
    if (!trimmed || checking) return;
    setChecking(true);
    try {
      const r = await onCheck(trimmed);
      setDlg({ title: r.title, message: r.message, buttons: [{ text: 'Понятно' }] });
    } catch (error) {
      setDlg({
        title: 'Не удалось проверить токен',
        message: error instanceof Error ? error.message : 'Проверьте соединение и повторите попытку.',
        buttons: [{ text: 'Закрыть' }],
      });
    } finally {
      setChecking(false);
    }
  };

  const handleClear = () =>
    setDlg({
      title: 'Удалить токен?',
      message: 'Текущий портфель вернётся в демо-режим. Другие сохранённые портфели не удаляются.',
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


  const handleDonate = () =>
    setDlg({
      title: 'Поддержать разработчика',
      message:
        `Перевод по номеру карты:

${DONATE_CARD}

Донат ни на что не влияет — приложение и так полностью бесплатно.`,
      buttons: [
        { text: 'Закрыть' },
        { text: 'Поделиться', onPress: () => void Share.share({ message: DONATE_CARD }).catch((e: unknown) => setDlg({ title: 'Не удалось открыть меню отправки', message: e instanceof Error ? e.message : 'Попробуйте позже', buttons: [{ text: 'Закрыть' }] })) },
      ],
    });

  const handleExportCsv = () =>
    setDlg({
      title: 'Экспорт портфеля в CSV?',
      message: 'Список позиций откроется в системном меню «Поделиться» — можно отправить в таблицу или сохранить. Всё происходит на устройстве, без серверов.',
      buttons: [{ text: 'Отмена' }, { text: 'Экспорт', onPress: () => void onExportCsv() }],
    });

  return (
    <ScrollView
      contentContainerStyle={[s.page, { paddingBottom: 28 + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <LiquidGlass
        intensity={0.34}
        borderRadius={24}
        blurAmount={28}
        style={{ borderRadius: 24, borderWidth: 1, borderColor: C.line, padding: 18, marginTop: 8, marginBottom: 18 }}
      >
        <Text style={{ color: C.accent, fontSize: 10, fontWeight: '700', letterSpacing: 1.4 }}>TRUE YIELDI · УПРАВЛЕНИЕ</Text>
        <Text style={{ color: C.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.5, marginTop: 8 }}>Ваше финансовое пространство</Text>
        <Text style={{ color: C.dim, fontSize: 13, lineHeight: 19, marginTop: 6 }}>
          Подключение, безопасность, отображение и управление данными — в одном месте.
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14, gap: 8 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: demo ? C.accent : C.green }} />
          <Text style={{ color: C.dim, fontSize: 12 }}>{demo ? 'Демонстрационный режим' : 'Портфель подключён'}</Text>
          <View style={{ flex: 1 }} />
          <Text style={{ color: C.accent, fontSize: 12, fontWeight: '600' }}>v{appVersion}</Text>
        </View>
      </LiquidGlass>
      <Text style={s.sectionTitle}>Подключение</Text>
      <Text style={s.hint}>
        Нужен токен только для чтения. Т-Инвестиции → Настройки → Токены для API → выпустить
        токен с доступом «только чтение». Приложение читает портфель и ничего не покупает и не
        продаёт.
      </Text>

      <View style={s.card}>
        <View style={s.inputHead}>
          <Text style={s.inputLabel}>Read-only токен</Text>
          <MotionPressable onPress={() => setVisible((v) => !v)} hitSlop={12}>
            <Text style={s.eye}>{visible ? 'скрыть' : 'показать'}</Text>
          </MotionPressable>
        </View>

        <TextInput
          style={s.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="t.xxxxxxxxxxxxxxxxxxxxx"
          placeholderTextColor={C.grey}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          importantForAutofill="no"
          secureTextEntry={!visible}
          multiline={false}
        />

        <MotionPressable
          style={[s.btn, s.btnGhost, (!trimmed || checking) && s.btnDisabled]}
          disabled={!trimmed || checking}
          onPress={handleCheck}
        >
          {checking ? <ActivityIndicator color={C.text} /> : <Text style={s.btnGhostText}>Проверить токен</Text>}
        </MotionPressable>

        <MotionPressable style={[s.btn, s.btnPrimary, !canSave && s.btnDisabled]} disabled={!canSave} onPress={handleSave}>
          {busy ? <ActivityIndicator color={C.onAccent} /> : <Text style={s.btnPrimaryText}>Сохранить и загрузить</Text>}
        </MotionPressable>

        <MotionPressable style={[s.btn, s.btnGhost, !token && s.btnDisabled]} onPress={handleClear} disabled={!token}>
          <Text style={[s.btnGhostText, !token && { color: C.dim }]}>Удалить токен</Text>
        </MotionPressable>

        <MotionPressable style={[s.btn, s.btnGhost, demo && s.btnDisabled]} onPress={onDemo} disabled={demo}>
          <Text style={[s.btnGhostText, demo && { color: C.dim }]}>
            {demo ? 'Демо-режим включён' : 'Включить демо-режим'}
          </Text>
        </MotionPressable>
      </View>

      {/* Защита. Языка нет — приложение только на русском.
          Биометрии нет: отпечаток сам по себе токен не открывает, только
          мешал. Код из 6 цифр — единственный вход. */}
      <View style={[s.card, { marginTop: 12 }]}>
        <Text style={s.sectionTitle}>Защита</Text>
        <SwitchRow
          label="Спрашивать код при запуске"
          value={prefs.lockEnabled}
          onChange={(v) => onPrefs({ lockEnabled: v })}
        />
        <Text style={{ color: C.dim, fontSize: 12, marginTop: 8, lineHeight: 17 }}>
          Токен лежит под ключом телефона, код из 6 цифр — это вход в приложение.
          Без кода портфель не открыть, даже если скопировать файл настроек.
        </Text>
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
        <Text style={s.inputLabel}>Сглаживание графика портфеля</Text>
        <Chips options={SMOOTHING_OPTIONS} value={prefs.chartSmoothing} onChange={(v) => onPrefs({ chartSmoothing: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Высота графиков</Text>
        <Chips options={CHART_HEIGHT_OPTIONS} value={prefs.chartHeight} onChange={(v) => onPrefs({ chartHeight: v })} />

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
              // Поле показывает текущую сумму, чтобы её можно было поправить, а не набрать заново
              if (presetHide) setHideDraft(String(prefs.hideBelow || 2000));
              if (presetHide) onPrefs({ hideBelow: prefs.hideBelow || 2000 });
            } else {
              setCustomHide(false);
              setHideDraft('');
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
              value={hideDraft}
              onChangeText={(t) => {
                const digits = t.replace(/\D/g, '');
                // Поле показывает ровно то, что набрал пользователь: иначе
                // «0» и промежуточные нули схлопывались бы в пустую строку
                setHideDraft(digits);
                onPrefs({ hideBelow: Number(digits) || 0 });
              }}
              placeholder="например, 3000"
              placeholderTextColor={C.grey}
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

        <View style={{ height: 8 }} />
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={handleExportCsv} accessibilityRole="button">
          <Text style={s.btnGhostText}>Экспорт портфеля в CSV</Text>
        </MotionPressable>
      </View>

      <Text style={s.sectionTitle}>Внешний вид</Text>
      <View style={s.card}>
        <Text style={s.inputLabel}>Тема</Text>
        <Chips options={THEME_OPTIONS} value={prefs.themeMode} onChange={(v) => onPrefs({ themeMode: v })} />

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Акцентный цвет</Text>
        <View style={s.swatchRow}>
          {ACCENT_OPTIONS.map((a) => {
            const active = prefs.accent === a.v;
            return (
              <MotionPressable
                key={a.v}
                onPress={() => onPrefs({ accent: a.v })}
                accessibilityLabel={a.label}
                style={[s.swatchWrap, active && { borderColor: ACCENTS[a.v] }]}
              >
                <View style={[s.swatch, { backgroundColor: ACCENTS[a.v] }]} />
              </MotionPressable>
            );
          })}
        </View>

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Фон приложения</Text>
        <View style={s.swatchRow}>
          {WALLPAPERS.map((w) => {
            const active = prefs.wallpaper === w.id;
            return (
              <MotionPressable
                key={w.id}
                onPress={() => onPrefs({ wallpaper: w.id })}
                accessibilityLabel={w.label}
                style={[s.wallpaperTile, active && { borderColor: C.accent }]}
              >
                <Text style={[s.wallpaperTileText, active && { color: C.accent }]} numberOfLines={1}>
                  {w.label}
                </Text>
              </MotionPressable>
            );
          })}
        </View>
        {prefs.wallpaper !== 'none' && (
          <Text style={s.hint}>
            Фон виден в тёмной и светлой теме. В теме «Стекло» вместо него — размытая подложка.
          </Text>
        )}

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Уведомления</Text>
        <SwitchRow
          label="Напоминать за 3 дня до выплаты"
          value={prefs.payoutNotify}
          onChange={(v) => onPrefs({ payoutNotify: v })}
        />
        <Text style={s.hint}>Дивиденды и купоны. Разрешение на уведомления спросит система.</Text>

        <View style={{ height: 12 }} />
        <Text style={s.inputLabel}>Размер текста</Text>
        <Chips options={TEXT_OPTIONS} value={prefs.textSize} onChange={(v) => onPrefs({ textSize: v })} />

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
              <MotionPressable
                onPress={() => onMoveTab(i, -1)}
                disabled={i === 0}
                style={[s.periodBtn, i === 0 && s.btnDisabled]}
                accessibilityLabel={`Поднять ${TAB_LABELS[key]}`}
              >
                <Text style={s.periodText}>↑</Text>
              </MotionPressable>
              <MotionPressable
                onPress={() => onMoveTab(i, 1)}
                disabled={i === prefs.tabOrder.length - 1}
                style={[s.periodBtn, i === prefs.tabOrder.length - 1 && s.btnDisabled]}
                accessibilityLabel={`Опустить ${TAB_LABELS[key]}`}
              >
                <Text style={s.periodText}>↓</Text>
              </MotionPressable>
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
            Новее на {latest.sizeMb} МБ. Откроется браузер со страницей релиза — APK скачивает
            система, приложение не просит право установки.
          </Text>
        )}

        {!latest && !checkingUpdate && updateError && (
          <Text style={s.description}>{updateError}</Text>
        )}

        {/* Одна кнопка на всё: проверить или открыть страницу релиза в браузере */}
        <MotionPressable
          style={[s.btn, s.btnPrimary, checkingUpdate && s.btnDisabled]}
          disabled={checkingUpdate}
          onPress={onUpdatePress}
        >
          {checkingUpdate ? (
            <ActivityIndicator color={C.onAccent} />
          ) : (
            <Text style={s.btnPrimaryText}>
              {latest ? `Обновить до ${latest.version}` : 'Проверить обновление'}
            </Text>
          )}
        </MotionPressable>

        <Text style={s.updateFootnote}>
          {latest
            ? 'Токен и настройки сохранятся. В RuStore новая версия приходит через магазин.'
            : 'Проверка выполняется автоматически при открытии настроек.'}
        </Text>

        {/* Карточка в RuStore: там обновление ставит сам магазин, без APK вручную */}
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={onRuStorePress}>
          <Text style={s.btnGhostText}>Открыть в RuStore</Text>
        </MotionPressable>
      </View>

      <Text style={s.sectionTitle}>Безопасность</Text>
      <View style={s.card}>
        {prefs.lockEnabled ? (
          <>
            <Text style={s.inputLabel}>Код доступа включён</Text>
            <Text style={s.hint}>При запуске приложение просит шестизначный PIN. Токен отдельно хранится в защищённом хранилище Android.</Text>
            <MotionPressable
              style={[s.btn, s.btnGhost]}
              onPress={() => setDlg({
                title: 'Отключить код доступа?',
                message: 'Вы уже вошли в приложение. Дополнительная PIN-блокировка будет удалена; токен и брокерский счёт останутся сохранены.',
                buttons: [
                  { text: 'Оставить код' },
                  {
                    text: 'Отключить',
                    destructive: true,
                    onPress: () => {
                      void onDisablePin().then(() => {
                        setDlg({ title: 'Код доступа отключён', message: 'При следующем запуске приложение откроется без PIN.', buttons: [{ text: 'Понятно' }] });
                      }).catch((error: unknown) => {
                        setDlg({ title: 'Не удалось отключить код', message: error instanceof Error ? error.message : 'Повторите попытку.', buttons: [{ text: 'Закрыть' }] });
                      });
                    },
                  },
                ],
              })}
              accessibilityRole="button"
            >
              <Text style={[s.btnGhostText, { color: C.red }]}>Отключить код доступа</Text>
            </MotionPressable>
          </>
        ) : (
          <>
            <Text style={s.inputLabel}>Код доступа не используется</Text>
            <Text style={s.hint}>PIN необязателен. Можно пользоваться приложением без дополнительной блокировки. При подключённом портфеле его можно добавить здесь в любой момент.</Text>
            {!demo && Boolean(token) && (
              <>
                {!pinSetupOpen ? (
                  <MotionPressable style={[s.btn, s.btnGhost]} onPress={() => { setPinSetupOpen(true); setSecurityError(''); }} accessibilityRole="button">
                    <Text style={s.btnGhostText}>Установить код доступа</Text>
                  </MotionPressable>
                ) : (
                  <>
                    <Text style={[s.inputLabel, { marginTop: 10 }]}>Новый PIN · 6 цифр</Text>
                    <TextInput
                      value={pinDraft}
                      onChangeText={(value) => { setPinDraft(value.replace(/\D/g, '').slice(0, 6)); setSecurityError(''); }}
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={6}
                      placeholder="••••••"
                      placeholderTextColor={C.dim}
                      style={[s.input, { marginTop: 8, letterSpacing: 8, textAlign: 'center' }]}
                      accessibilityLabel="Новый PIN"
                    />
                    <Text style={[s.inputLabel, { marginTop: 10 }]}>Повторите PIN</Text>
                    <TextInput
                      value={pinRepeat}
                      onChangeText={(value) => { setPinRepeat(value.replace(/\D/g, '').slice(0, 6)); setSecurityError(''); }}
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={6}
                      placeholder="••••••"
                      placeholderTextColor={C.dim}
                      style={[s.input, { marginTop: 8, letterSpacing: 8, textAlign: 'center' }]}
                      accessibilityLabel="Повтор PIN"
                    />
                    {securityError !== '' && <Text accessibilityRole="alert" style={s.description}>{securityError}</Text>}
                    <MotionPressable
                      style={[s.btn, s.btnPrimary, (securityBusy || pinDraft.length !== 6 || pinRepeat.length !== 6 || pinDraft !== pinRepeat) && s.btnDisabled]}
                      disabled={securityBusy || pinDraft.length !== 6 || pinRepeat.length !== 6 || pinDraft !== pinRepeat}
                      onPress={() => {
                        if (securityBusy) return;
                        setSecurityBusy(true);
                        setSecurityError('');
                        void onEnablePin(pinDraft).then(() => {
                          setPinDraft('');
                          setPinRepeat('');
                          setPinSetupOpen(false);
                          setDlg({ title: 'Код доступа включён', message: 'При следующем запуске потребуется PIN.', buttons: [{ text: 'Понятно' }] });
                        }).catch((error: unknown) => {
                          setSecurityError(error instanceof Error ? error.message : 'Не удалось включить PIN.');
                        }).finally(() => setSecurityBusy(false));
                      }}
                      accessibilityRole="button"
                    >
                      {securityBusy ? <ActivityIndicator color={C.onAccent} /> : <Text style={s.btnPrimaryText}>Сохранить PIN</Text>}
                    </MotionPressable>
                    <MotionPressable style={[s.btn, s.btnGhost]} onPress={() => { setPinSetupOpen(false); setPinDraft(''); setPinRepeat(''); setSecurityError(''); }}>
                      <Text style={s.btnGhostText}>Отмена</Text>
                    </MotionPressable>
                  </>
                )}
              </>
            )}
          </>
        )}
      </View>

      {/* Помощь: инструкция по токену, ссылка на брокера и донат */}
      <Text style={s.sectionTitle}>Помощь</Text>
      <View style={s.card}>
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={() => setDlg({ title: 'Как выпустить токен', message: TOKEN_HELP, buttons: [{ text: 'Понятно' }] })}>
          <Text style={s.btnGhostText}>Как выпустить токен Т-Инвестиций</Text>
        </MotionPressable>
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={() => openExternal(INVEST_URL, 'Не удалось открыть Т-Инвестиции')}>
          <Text style={s.btnGhostText}>Открыть Т-Инвестиции</Text>
        </MotionPressable>
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={() => openExternal(INVEST_PROFILE_URL, 'Не удалось открыть профиль разработчика')}>
          <Text style={s.btnGhostText}>Профиль разработчика в Т-Инвестициях</Text>
        </MotionPressable>
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={handleDonate}>
          <Text style={s.btnGhostText}>Поддержать разработчика</Text>
        </MotionPressable>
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

        <MotionPressable style={[s.btn, s.btnGhost]} onPress={handleClearCache}>
          <Text style={s.btnGhostText}>Очистить кэш</Text>
        </MotionPressable>
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={handleReset}>
          <Text style={s.btnGhostText}>Сбросить настройки</Text>
        </MotionPressable>
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={() => setLegal('privacy')}>
          <Text style={s.btnGhostText}>{PRIVACY_TITLE}</Text>
        </MotionPressable>
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={() => setLegal('terms')}>
          <Text style={s.btnGhostText}>{TERMS_TITLE}</Text>
        </MotionPressable>
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={() => openExternal(`mailto:${SUPPORT_EMAIL}`, 'Не удалось открыть почту')}>
          <Text style={s.btnGhostText}>Связаться с разработчиком</Text>
        </MotionPressable>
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
