
// Корневой файл приложения: состояние, загрузка, настройки, вкладки
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  Share,
  StatusBar,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';

import {
  ApiError,
  checkToken,
  clearDictionaries,
  describeError,
  fetchIncome,
  fetchPortfolio,
  fetchPortfolioHistory,
  fetchUpcomingDividends,
  fetchDividendForecast,
  type DividendForecast,
  type IncomeSummary,
  type UpcomingDividend,
} from './src/api/client';
import { getMockPortfolio } from './src/api/mock';
import { DEFAULT_PREFS, loadPrefs, loadSnapshot, loadToken, removeSnapshot, removeToken, savePrefs, saveSnapshot, saveToken } from './src/api/storage';
import { hasVault, lockSession, openToken, sealToken, verifyPin, wipeVault } from './src/api/vault';
import { OnboardingScreen, type OnboardingResult } from './src/screens/OnboardingScreen';
import { LockScreen } from './src/screens/LockScreen';
import { periodDays, type ChartPeriod, type HistoryResult, type Portfolio, type Position, type Prefs, type Tab } from './src/types';
import { buildPortfolioCsv } from './src/utils/csv';
import { ACCENTS, C } from './src/theme';
import { applyTheme, s } from './src/styles';
import { GlassBackdrop, GlassProvider } from './src/components/glass/GlassContext';
import { Wallpaper } from './src/components/Wallpaper';
import { cancelPayoutNotifications, schedulePayoutNotifications } from './src/native/notifications';
import { Icon, type IconName } from './src/components/Icon';
import { useMaterialYou } from './src/components/glass/useMaterialYou';
import { PortfolioScreen } from './src/screens/PortfolioScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { GoalScreen } from './src/screens/GoalScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { useBackHandler } from './src/components/useBackHandler';
import { currentVersion } from './src/api/updater';

const APP_VERSION = currentVersion();
const REFRESH_THROTTLE_MS = 10000;

// Иконки — из одного набора (Icon.tsx), а не глифы системного шрифта:
// ■ ◎ ◔ ⚙ рисуются разной толщиной и на разной высоте, из-за чего ряд «пляшет».
const TABS_DEF: Array<{ key: Tab; label: string; icon: IconName }> = [
  { key: 'portfolio', label: 'Портфель', icon: 'wallet' },
  { key: 'goal', label: 'Цель', icon: 'target' },
  { key: 'analytics', label: 'Аналитика', icon: 'chart' },
  { key: 'settings', label: 'Настройки', icon: 'settings' },
];

const EMPTY_PORTFOLIO: Portfolio = {
  totalValue: 0,
  totalYield: 0,
  yieldPercent: 0,
  currency: 'RUB',
  positions: [],
  accountId: '',
  accountName: '',
};

const TEXT_SCALE: Record<string, number> = { small: 0.88, normal: 1, large: 1.2 };

const Root: React.FC = () => {
  const scheme = useColorScheme();
  const [tab, setTab] = useState<Tab>(DEFAULT_PREFS.defaultTab);

  // «Назад» на Android: если открыта не главная вкладка — вернуться на «Портфель»;
  // когда вкладка уже первая, перехват выключен и система сворачивает приложение.
  useBackHandler(tab !== 'portfolio', () => setTab('portfolio'));
  // Бумага, которую надо открыть на вкладке «Портфель»: сюда приходит тап
  // по сегменту кольца в аналитике. App только передаёт заказ, экран сам
  // показывает карточку и просит сбросить.
  const [pendingPosition, setPendingPosition] = useState<Position | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [data, setData] = useState<Portfolio>(getMockPortfolio);
  const [demo, setDemo] = useState(true);
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [needsLoad, setNeedsLoad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [accountName, setAccountName] = useState('');
  const [fromCache, setFromCache] = useState(false);
  const [offline, setOffline] = useState(false);
  const [period, setPeriod] = useState<ChartPeriod>(DEFAULT_PREFS.defaultPeriod);
  const [history, setHistory] = useState<HistoryResult | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [income, setIncome] = useState<IncomeSummary | null>(null);
  const [upcoming, setUpcoming] = useState<UpcomingDividend[] | null>(null);
  const [forecast, setForecast] = useState<DividendForecast[] | null>(null);
  const [incomeLoading, setIncomeLoading] = useState(false);

  // --- Защита: онбординг и замок ---
  // locked — приложение закрыто экраном кода. Стартуем закрытыми, чтобы не
  // мелькнуть портфелем до первого кадра.
  const [locked, setLocked] = useState(false);
  const [lockAttempts, setLockAttempts] = useState(0);
  // Токен после расшифровки: держим в памяти, чтобы не пересчитывать PBKDF2
  const tokenRef = useRef('');

  // Тема: тёмная/светлая/системная/стекло, акцент, размер текста — до отрисовки экранов
  const glass = prefs.themeMode === 'glass';
  const dark =
    prefs.themeMode === 'dark' || glass || (prefs.themeMode === 'system' && scheme !== 'light');
  // Material You (Android 12+): акцент берём из системных цветов обоев.
  // Если модуля нет или система не поддерживает — остаётся выбранный вручную ACCENTS.
  const materialYou = useMaterialYou(prefs.materialYou);
  const effectiveAccent = materialYou?.accent ?? ACCENTS[prefs.accent] ?? ACCENTS.gold;
  // Подложка стекла: контейнерный цвет Material You или сам акцент.
  const glassTint = materialYou?.accentContainer ?? effectiveAccent;
  const glassTarget = useRef<ComponentRef<typeof View> | null>(null);
  useMemo(() => {
    applyTheme(dark, effectiveAccent, TEXT_SCALE[prefs.textSize] ?? 1, glass);
  }, [dark, glass, effectiveAccent, prefs.textSize]);

  const requestId = useRef(0);
  const alive = useRef(true);
  const lastFetch = useRef<{ token: string; at: number } | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async (current: string, opts: { silent?: boolean; force?: boolean } = {}) => {
    const last = lastFetch.current;
    if (!opts.force && current && last && last.token === current && Date.now() - last.at < REFRESH_THROTTLE_MS) {
      setFromCache(true);
      return;
    }

    const id = ++requestId.current;

    if (!current) {
      setData(getMockPortfolio());
      setDemo(true);
      setError(null);
      setUpdatedAt(null);
      setAccountName('');
      setFromCache(false);
      setOffline(false);
      return;
    }

    try {
      const portfolio = await fetchPortfolio(current);
      if (!alive.current || id !== requestId.current) return;
      setData(portfolio);
      setDemo(false);
      setNeedsLoad(false);
      setFromCache(false);
      setOffline(false);
      void saveSnapshot(portfolio);
      lastFetch.current = { token: current, at: Date.now() };
      setError(null);
      setUpdatedAt(Date.now());
      setAccountName(portfolio.accountName);
    } catch (e) {
      if (!alive.current || id !== requestId.current) return;
      const auth = e instanceof ApiError && e.isAuth;
      if (auth && !opts.silent) setTab('settings');

      // Сетевой сбой / лимиты: показываем последний удачно загруженный портфель.
      if (!auth) {
        const snap = await loadSnapshot();
        if (snap && alive.current && id === requestId.current) {
          setData(snap.portfolio);
          setDemo(false);
          setNeedsLoad(false);
          setUpdatedAt(snap.at);
          setFromCache(true);
          setOffline(true);
          setError(null);
          return;
        }
      }
      setOffline(false);
      setDemo(false);
      setNeedsLoad(true);
      setError(`Не удалось обновить портфель: ${describeError(e)}`);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [p, stored] = await Promise.all([loadPrefs(), loadToken()]);
      if (cancelled) return;
      setPrefs(p);
      setTab(p.defaultTab);
      setPeriod(p.defaultPeriod);
      // Токен теперь лежит в зашифрованном виде: пока не введён код,
      // расшифровать нечего, поэтому сразу ставим замок.
      const hasSealed = await hasVault();
      if (hasSealed && p.lockEnabled) {
        setLocked(true);
        setLoading(false);
        return;
      }
      setToken(stored);
      if (stored && !p.refreshOnOpen) {
        setDemo(false);
        setData(EMPTY_PORTFOLIO);
        setNeedsLoad(true);
      } else {
        await load(stored, { silent: true });
        // Ошибка загрузки обрабатывается в load(): там же поднимается офлайн-снимок.
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Автообновление с настраиваемым интервалом и при возвращении в приложение
  useEffect(() => {
    if (demo || !token || !prefs.autoRefresh) return;
    const id = setInterval(() => {
      if (AppState.currentState === 'active') void load(token, { silent: true });
    }, prefs.refreshIntervalSec * 1000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void load(token, { silent: true });
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [demo, token, prefs.autoRefresh, prefs.refreshIntervalSec, load]);

  const updates = Updates.useUpdates();
  useEffect(() => {
    if (!__DEV__ && updates.isUpdatePending) void Updates.reloadAsync();
  }, [updates.isUpdatePending]);

  // Состав портфеля и 10-минутное «ведро» времени: по ним решаем, пора ли пересчитать историю
  const positionsKey = data.positions.map((p) => `${p.figi}:${p.quantity}`).join(',');
  const historyBucket = updatedAt ? Math.floor(updatedAt / 600000) : 0;
  // Повтор после ошибки: через 30 секунд, а не через следующие 10 минут
  const [historyRetry, setHistoryRetry] = useState(0);

  // График по операциям: при смене состава портфеля, периода или токена, и раз в 10 минут
  useEffect(() => {
    if (demo || !token || !data.accountId || data.accountId === 'DEMO') {
      setHistory(null);
      return;
    }
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    setHistoryLoading(true);
    fetchPortfolioHistory(token, data.accountId, data.positions, periodDays(period))
      .then((res) => {
        if (!cancelled) setHistory(res);
      })
      .catch(() => {
        if (cancelled) return;
        setHistory(null);
        retryTimer = setTimeout(() => setHistoryRetry((n) => n + 1), 30000);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, token, data.accountId, positionsKey, historyBucket, period, historyRetry]);

  // Доход за год и календарь дивидендов по акциям.
  // Зависим от состава портфеля, а не от всего объекта data: иначе каждое автообновление (раз в минуту) дёргало бы API заново.
  useEffect(() => {
    if (demo || !token || !data.accountId || data.accountId === 'DEMO') {
      setIncome(null);
      setUpcoming(null);
      setForecast(null);
      setIncomeLoading(false);
      return;
    }
    let cancelled = false;
    setIncomeLoading(true);
    setUpcoming(null);
    setForecast(null);
    fetchIncome(token, data.accountId)
      .then((r) => {
        if (!cancelled) setIncome(r);
      })
      .catch(() => {
        if (!cancelled) setIncome(null);
      })
      .finally(() => {
        if (!cancelled) setIncomeLoading(false);
      });
    fetchUpcomingDividends(token, data.positions)
      .catch(() => [] as UpcomingDividend[])
      .then((r) => {
        if (cancelled) return undefined;
        setUpcoming(r);
        // Напоминания за 3 дня до выплаты — только когда список обновлён
        if (prefs.payoutNotify) void schedulePayoutNotifications(r);
        else void cancelPayoutNotifications();
        return fetchDividendForecast(token, data.positions, r).catch(() => [] as DividendForecast[]);
      })
      .then((f) => {
        if (!cancelled && f) setForecast(f);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, token, data.accountId, positionsKey]);

  useEffect(() => {
    setPeriod(prefs.defaultPeriod);
  }, [prefs.defaultPeriod]);

  // Переключатель напоминаний в настройках: выключили — снимаем запланированные
  useEffect(() => {
    if (!prefs.payoutNotify) void cancelPayoutNotifications();
  }, [prefs.payoutNotify]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load(token, { silent: true });
    } finally {
      setRefreshing(false);
    }
  }, [load, token]);

  const onSave = useCallback(
    async (value: string) => {
      const clean = value.trim();
      setBusy(true);
      try {
        // Сначала проверяем токен: неверный не сохраняем и не переключаем на «Позиции»
        await checkToken(clean);
        await saveToken(clean);
        setToken(clean);
        await load(clean, { force: true });
        setTab('portfolio');
      } catch (e) {
        setError(`Токен не сохранился: ${describeError(e)}`);
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  const onCheck = useCallback(async (value: string): Promise<{ title: string; message: string }> => {
    try {
      const res = await checkToken(value);
      if (!res.accounts) {
        return { title: 'Токен рабочий', message: 'Но на аккаунте нет брокерских счетов — показывать нечего.' };
      }
      return {
        title: 'Токен рабочий',
        message: `Найдено счетов: ${res.accounts}. Основной: ${res.account?.name || res.account?.id || '—'}`,
      };
    } catch (e) {
      return { title: 'Токен не работает', message: describeError(e) };
    }
  }, []);

  const onClear = useCallback(async () => {
    try {
      await removeToken();
    } catch {
      // хранилище может быть недоступно — состояние всё равно сбрасываем
    }
    // Шифрованная копия тоже уходит: иначе после сброса код всё ещё что-то открывает
    await wipeVault();
    void removeSnapshot();
    requestId.current++;
    lastFetch.current = null;
    setFromCache(false);
    setOffline(false);
    setNeedsLoad(false);
    setToken('');
    setData(getMockPortfolio());
    setDemo(true);
    setError(null);
    setUpdatedAt(null);
    setAccountName('');
  }, []);

  const onDemo = useCallback(() => {
    setData(getMockPortfolio());
    setDemo(true);
    setOffline(false);
    setNeedsLoad(false);
    setError(null);
    setUpdatedAt(null);
    setAccountName('');
  }, []);

  // --- Замок: разблокировка кодом ---
  // Код проверяется тегом на ключе устройства, токен достаётся из копии под тем
  // же ключом — мгновенно, без PBKDF2. Старая схема (код = ключ шифрования)
  // осталась запасной на случай, если копия не прочитается.
  const onUnlock = useCallback(
    async (pin: string): Promise<boolean> => {
      let plain: string | null = null;
      try {
        plain = await verifyPin(pin);
      } catch {
        plain = null;
      }
      if (plain === null) {
        try {
          plain = await openToken(pin);
        } catch {
          setLockAttempts((n) => n + 1);
          return false;
        }
      }
      tokenRef.current = plain;
      setToken(plain);
      setLocked(false);
      setLockAttempts(0);
      setDemo(false);
      // Загружаем портфель уже с расшифрованным токеном. Экран загрузки
      // включаем сами: без этого после кода висел старый пустой экран.
      setLoading(true);
      setError(null);
      try {
        await load(plain, { force: true });
      } finally {
        setLoading(false);
      }
      return true;
    },
    [load],
  );

  // Забыли код: стираем шифрованную копию и просим токен заново
  const onForgotPin = useCallback(async () => {
    await wipeVault();
    // Открытая копия в обычном хранилище тоже должна уйти, иначе код
    // не защищает токен: он читается из loadToken() при следующем запуске
    try {
      await removeToken();
    } catch {
      // хранилище недоступно — vault уже стёрт, этого достаточно
    }
    void removeSnapshot();
    lockSession();
    setLocked(false);
    setToken('');
    setData(getMockPortfolio());
    setDemo(true);
    setNeedsLoad(false);
    updatePrefsRef.current?.({ onboarded: false });
  }, []);

  // --- Онбординг: проверка токена и финиш ---
  const onCheckTokenForOnboarding = useCallback(async (value: string): Promise<boolean> => {
    const res = await checkToken(value);
    return res.accounts > 0;
  }, []);

  const onOnboardingDone = useCallback(
    async (r: OnboardingResult) => {
      // Код шифрует токен: без него данные на диске бесполезны
      if (r.token) {
        await sealToken(r.token, r.pin);
        tokenRef.current = r.token;
        await saveToken(r.token);
        setToken(r.token);
        setDemo(false);
      } else {
        // Демо: хранилища нет, замок не нужен
        await wipeVault();
        try {
          await removeToken();
        } catch {
          // нечего удалять — продолжаем
        }
        setDemo(true);
      }
      updatePrefsRef.current?.({
        onboarded: true,
        lang: r.lang,
        lockEnabled: r.token !== '',
      });
      setLocked(false);
      // Пока грузим портфель — экран загрузки, а не пустой экран
      setLoading(true);
      setError(null);
      try {
        if (r.token) await load(r.token, { force: true });
      } finally {
        setLoading(false);
      }
    },
    [load],
  );

  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void savePrefs(next);
      return next;
    });
  }, []);

  // Свежая ссылка на updatePrefs для обработчиков без зависимостей
  const updatePrefsRef = useRef<((p: Partial<Prefs>) => void) | null>(null);
  updatePrefsRef.current = updatePrefs;

  // Сброс настроек не должен выбрасывать в онбординг: пользователь уже настроил
  // приложение и токен на месте. Сохраняем статус прохождения и язык.
  const resetPrefs = useCallback(() => {
    setPrefs((prev) => {
      const next = { ...DEFAULT_PREFS, onboarded: prev.onboarded, lang: prev.lang };
      void savePrefs(next);
      return next;
    });
  }, []);

  // Portfolio export: CSV through the system share sheet, everything stays on the device
  const onExportCsv = useCallback(() => {
    const csv = buildPortfolioCsv(data, accountName || undefined);
    void Share.share({ message: csv, title: 'True Yieldi — портфель.csv' });
  }, [data, accountName]);

  const onClearCache = useCallback(async () => {
    await clearDictionaries();
    void removeSnapshot();
    setOffline(false);
    lastFetch.current = null;
  }, []);

  const onMoveTab = useCallback((index: number, dir: -1 | 1) => {
    setPrefs((prev) => {
      const order = [...prev.tabOrder];
      const j = index + dir;
      if (j < 0 || j >= order.length) return prev;
      [order[index], order[j]] = [order[j], order[index]];
      const next = { ...prev, tabOrder: order };
      void savePrefs(next);
      return next;
    });
  }, []);

  // План выплат на 12 месяцев (до налога) — основа прогноза цели. В демо-режиме плана нет.
  const planned = useMemo(() => {
    if (demo || !token || needsLoad || !data.accountId) return { gross: 0, count: 0 };
    if (upcoming === null) return null;
    // Цель считаем по ближайшим 12 месяцам, а не по всему календарю до 2035 года
    const horizon = Date.now() + 365 * 24 * 60 * 60 * 1000;
    const next = upcoming.filter((d) => d.t <= horizon);
    return { gross: next.reduce((acc, d) => acc + d.total, 0), count: next.length };
  }, [demo, token, needsLoad, data.accountId, upcoming]);

  const tabs = prefs.tabOrder
    .map((k) => TABS_DEF.find((t) => t.key === k))
    .filter((t): t is (typeof TABS_DEF)[number] => Boolean(t));

  // Первый запуск: приветствие, язык, соглашение, токен, код
  if (!prefs.onboarded) {
    return (
      <View style={s.root}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <OnboardingScreen onCheckToken={onCheckTokenForOnboarding} onDone={onOnboardingDone} />
      </View>
    );
  }

  // Замок: портфель закрыт, пока не введён код
  if (locked) {
    return (
      <View style={s.root}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <LockScreen
          onUnlock={onUnlock}
          biometricEnabled={prefs.biometricEnabled}
          attempts={lockAttempts}
          onForgot={onForgotPin}
        />
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[s.root, s.center]}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <ActivityIndicator size="large" color={C.accent} />
        <Text style={s.loadingText}>Загрузка портфеля…</Text>
      </View>
    );
  }

  return (
    <View style={s.root}>
      {glass && <GlassBackdrop target={glassTarget} accent={effectiveAccent} />}
      {!glass && prefs.wallpaper !== 'none' && <Wallpaper id={prefs.wallpaper} accent={effectiveAccent} />}
      <GlassProvider
        enabled={glass}
        target={glassTarget}
        tint={glassTint}
        highlight="#FFFFFF"
        accent={effectiveAccent}
      >
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />

      <SafeAreaView edges={['top']} style={s.topSafe}>
        <View style={s.header}>
          <View style={s.logoMark} />
          <Text style={s.logo}>True Yieldi</Text>
          <View style={{ flex: 1 }} />
          <Pressable
            onPress={() => updatePrefs({ hideBalances: !prefs.hideBalances })}
            hitSlop={10}
            style={{ marginRight: 14 }}
            accessibilityRole="button"
            accessibilityLabel={prefs.hideBalances ? 'Показать суммы' : 'Скрыть суммы'}
          >
            <Text style={[s.statusText, { color: prefs.hideBalances ? C.accent : C.dim }]}>
              {prefs.hideBalances ? 'показать' : 'скрыть'}
            </Text>
          </Pressable>
          <Pressable
            onPress={onRefresh}
            disabled={demo || refreshing}
            hitSlop={10}
            style={{ flexDirection: 'row', alignItems: 'center' }}
            accessibilityRole="button"
            accessibilityLabel="Обновить портфель"
          >
            <View style={[s.statusDot, { backgroundColor: demo ? C.accent : C.green }]} />
            <Text style={s.statusText}>
              {demo ? 'Демо' : refreshing ? 'Обновление…' : 'Данные актуальны'}
            </Text>
          </Pressable>
        </View>

        {error && (
          <Pressable onPress={() => setError(null)} style={s.errorBar} accessibilityLabel="Закрыть сообщение об ошибке">
            <Text style={s.errorText} numberOfLines={3}>
              {error}
            </Text>
          </Pressable>
        )}
      </SafeAreaView>

      <View style={{ flex: 1 }}>
        {tab === 'portfolio' && (
          <PortfolioScreen
            data={data}
            token={token}
            demo={demo}
            refreshing={refreshing}
            updatedAt={updatedAt}
            fromCache={fromCache}
            offline={offline}
            history={history}
            historyLoading={historyLoading}
            period={period}
            onPeriodChange={setPeriod}
            prefs={prefs}
            onPrefs={updatePrefs}
            needsLoad={needsLoad}
            onRefresh={onRefresh}
            onReconnect={() => setTab('settings')}
            openPosition={pendingPosition}
            onOpenPositionHandled={() => setPendingPosition(null)}
          />
        )}
        {tab === 'goal' && (
          <GoalScreen
            data={data}
            income={income}
            incomeLoading={incomeLoading}
            planned={planned}
            prefs={prefs}
            onPrefs={updatePrefs}
            demo={demo}
          />
        )}
        {tab === 'analytics' && (
          <AnalyticsScreen
            data={data}
            demo={demo}
            income={income}
            incomeLoading={incomeLoading}
            upcoming={upcoming}
            forecast={forecast}
            prefs={prefs}
            onPrefs={updatePrefs}
            onOpenPosition={(p) => {
              // Тап по бумаге в кольце аналитики: переключаем вкладку и открываем её карточку
              setPendingPosition(p);
              setTab('portfolio');
            }}
          />
        )}
        {tab === 'settings' && (
          <SettingsScreen
            token={token}
            demo={demo}
            busy={busy}
            accountName={accountName}
            updatedAt={updatedAt}
            onSave={onSave}
            onClear={onClear}
            onDemo={onDemo}
            onCheck={onCheck}
            appVersion={APP_VERSION}
            prefs={prefs}
            onPrefs={updatePrefs}
            onMoveTab={onMoveTab}
            onClearCache={onClearCache}
            onResetPrefs={resetPrefs}
            onExportCsv={onExportCsv}
          />
        )}
      </View>

      <SafeAreaView edges={['bottom']} style={s.tabSafe}>
        <View style={s.tabBar} accessibilityRole="tablist">
          {tabs.map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                style={s.tabItem}
                hitSlop={6}
                onPress={() => setTab(item.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={item.label}
              >
                <View style={s.tabIconBox}>
                  {/* Один размер и одна толщина обводки у всех четырёх иконок */}
                  <Icon name={item.icon} size={22} strokeWidth={1.8} color={active ? C.accent : C.dim} />
                </View>
                <Text
                  style={[s.tabLabel, active && { color: C.accent }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
      </GlassProvider>
    </View>
  );
};

export default function App(): React.ReactElement {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

// ============================================================================

// ==============================================================================

// ==============================================================================
