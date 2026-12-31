
// Корневой файл приложения: состояние, загрузка, настройки, вкладки
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  AppState,
  Modal,
  ScrollView,
  Share,
  StatusBar,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { MotionPressable, MotionProvider, ScreenTransition } from './src/components/Motion';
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
  fetchRubRates,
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
import { LiquidGlass } from './src/components/glass/LiquidGlass';
import { Wallpaper } from './src/components/Wallpaper';
import { cancelPayoutNotifications, schedulePayoutNotifications } from './src/native/notifications';
import { Icon, type IconName } from './src/components/Icon';
import { useMaterialYou } from './src/components/glass/useMaterialYou';
import { PortfolioScreen } from './src/screens/PortfolioScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { GoalScreen } from './src/screens/GoalScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { loadProfiles, saveProfiles, loadActiveId, saveActiveId, saveProfileToken, loadProfileToken, removeProfileToken, type PortfolioProfile } from './src/api/profiles';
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
  const [profiles, setProfiles] = useState<PortfolioProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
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
  // Валюта просмотра — общая для «Позиций» и «Аналитики»: тап по сумме на
  // любом из экранов переключает ₽ → $ → € → ¥, и везде показываются одни цифры.
  const [viewCurrency, setViewCurrency] = useState<'RUB' | 'USD' | 'EUR' | 'CNY'>('RUB');
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [ratesTry, setRatesTry] = useState(0);
  // Calendar horizons are rolling. Rebuild today's payout window at UTC midnight
  // and immediately when the app returns from the background.
  const [calendarDay, setCalendarDay] = useState(() => new Date().toISOString().slice(0, 10));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const scheduleNextUtcDay = () => {
      stop();
      const now = new Date();
      const nextUtcDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 5);
      timer = setTimeout(() => {
        setCalendarDay(new Date().toISOString().slice(0, 10));
        scheduleNextUtcDay();
      }, Math.max(1000, nextUtcDay - Date.now()));
    };
    const refreshDay = () => {
      setCalendarDay(new Date().toISOString().slice(0, 10));
      scheduleNextUtcDay();
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshDay();
      else stop();
    });
    refreshDay();
    return () => {
      stop();
      sub.remove();
    };
  }, []);
  useEffect(() => {
    if (viewCurrency === 'RUB' || rates || !token || demo) return;
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | null = null;
    void fetchRubRates(token)
      .then((r) => {
        if (alive) setRates(r);
      })
      .catch(() => {
        // Курс не пришёл — повторим через минуту, иначе сумма останется рублёвой
        if (alive) retry = setTimeout(() => setRatesTry((n) => n + 1), 60_000);
      });
    return () => {
      alive = false;
      if (retry) clearTimeout(retry);
    };
  }, [viewCurrency, rates, token, demo, ratesTry]);

  // --- Защита: онбординг и замок ---
  // locked — приложение закрыто экраном кода. Стартуем закрытыми, чтобы не
  // мелькнуть портфелем до первого кадра.
  const [locked, setLocked] = useState(false);
  const [lockAttempts, setLockAttempts] = useState(0);
  // Токен после расшифровки: держим в памяти, чтобы не пересчитывать PBKDF2
  const tokenRef = useRef('');
  const profileSwitchRef = useRef(0);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Тема: тёмная/светлая/системная/стекло, акцент, размер текста — до отрисовки экранов
  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? null;

  // Persist the account selected by the broker when migrating older profiles
  // that predate per-profile account IDs.
  useEffect(() => {
    if (demo || !activeProfileId || !data.accountId) return;
    const current = profiles.find((profile) => profile.id === activeProfileId);
    if (!current || current.accountId === data.accountId) return;
    const next = profiles.map((profile) =>
      profile.id === activeProfileId ? { ...profile, accountId: data.accountId } : profile,
    );
    setProfiles(next);
    void saveProfiles(next).catch(() => {
      // Keep the selected account usable for this session if local storage is unavailable.
    });
  }, [demo, activeProfileId, data.accountId, profiles]);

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
  const [, setThemeRevision] = useState(0);
  // Theme application mutates the shared palette used by child screens.
  // Force one synchronous layout re-render so every screen reads the new palette
  // before paint, without remounting tabs or discarding their local state.
  useLayoutEffect(() => {
    applyTheme(dark, effectiveAccent, TEXT_SCALE[prefs.textSize] ?? 1, glass);
    setThemeRevision((revision) => revision + 1);
  }, [dark, glass, effectiveAccent, prefs.textSize]);

  const requestId = useRef(0);
  const alive = useRef(true);
  const lastFetch = useRef<{ token: string; accountId: string; at: number } | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async (
    current: string,
    opts: { silent?: boolean; force?: boolean; accountId?: string } = {},
  ) => {
    const last = lastFetch.current;
    if (
      !opts.force &&
      current &&
      last &&
      last.token === current &&
      (!opts.accountId || last.accountId === opts.accountId) &&
      Date.now() - last.at < REFRESH_THROTTLE_MS
    ) {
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
      // Без токена показываем демо-портфель — предыдущий реальный кэш сбрасываем
      void removeSnapshot();
      return;
    }

    try {
      const portfolio = await fetchPortfolio(current, opts.accountId);
      if (!alive.current || id !== requestId.current) return;
      setData(portfolio);
      setDemo(false);
      setNeedsLoad(false);
      setFromCache(false);
      setOffline(false);
      void saveSnapshot(portfolio);
      lastFetch.current = { token: current, accountId: portfolio.accountId, at: Date.now() };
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
      // Список портфелей: если он пуст, создаём один из текущего токена
      const [storedProfiles, storedActive] = await Promise.all([loadProfiles(), loadActiveId()]);
      const selectedId = storedProfiles.some((profile) => profile.id === storedActive)
        ? storedActive as string
        : storedProfiles[0]?.id ?? '';
      if (!cancelled) {
        setProfiles(storedProfiles);
        setActiveProfileId(selectedId);
      }
      // When profiles exist, their own secure token is the source of truth.
      // This prevents a stale global token from loading the previous account
      // after switching to a profile that has no token.
      const selectedProfile = storedProfiles.find((profile) => profile.id === selectedId);
      const profileToken = selectedId ? await loadProfileToken(selectedId) : '';
      const startupToken = storedProfiles.length > 0 ? profileToken : stored;
      const startupAccountId = selectedProfile?.accountId || undefined;
      if (storedProfiles.length > 0) {
        try {
          if (profileToken) await saveToken(profileToken);
          else await removeToken();
        } catch {
          // The profile remains usable in this session; SecureStore may be unavailable.
        }
      }
      if (cancelled) return;
      // Токен теперь лежит в зашифрованном виде: пока не введён код,
      // расшифровать нечего, поэтому сразу ставим замок.
      const hasSealed = await hasVault();
      if (hasSealed && p.lockEnabled && startupToken) {
        setLocked(true);
        setLoading(false);
        return;
      }
      setToken(startupToken);
      if (startupToken && !p.refreshOnOpen) {
        setDemo(false);
        setData(EMPTY_PORTFOLIO);
        setNeedsLoad(true);
      } else {
        await load(startupToken, { silent: true, accountId: startupAccountId });
        // Ошибка загрузки обрабатывается в load(): там же поднимается офлайн-снимок.
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Автообновление: таймер существует только пока приложение активно.
  // В фоне не тикаем каждую минуту и не будим JS ради пустой проверки AppState.
  useEffect(() => {
    if (demo || !token || !prefs.autoRefresh) return;
    const intervalMs = prefs.refreshIntervalSec * 1000;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const stop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const schedule = () => {
      stop();
      if (cancelled || AppState.currentState !== 'active') return;
      timer = setTimeout(() => {
        timer = null;
        if (cancelled || AppState.currentState !== 'active') return;
        // Schedule the next poll only after this request settles; slow mobile
        // connections must not cause overlapping portfolio refreshes.
        void load(token, { silent: true, accountId: activeProfile?.accountId || undefined }).finally(schedule);
      }, intervalMs);
    };
    const refreshNow = () => {
      stop();
      if (cancelled || AppState.currentState !== 'active') return;
      void load(token, { silent: true, accountId: activeProfile?.accountId || undefined }).finally(schedule);
    };

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshNow();
      else stop();
    });
    schedule();
    return () => {
      cancelled = true;
      stop();
      sub.remove();
    };
  }, [demo, token, activeProfile?.accountId, prefs.autoRefresh, prefs.refreshIntervalSec, load]);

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
      setHistoryLoading(false);
      return;
    }
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    // Старый график не должен мигать поверх нового портфеля при смене токена/счёта
    setHistory(null);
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

  // Фактический доход зависит от счёта и обновляется раз в UTC-день.
  // Не запрашиваем историю операций при каждом изменении состава портфеля.
  useEffect(() => {
    if (demo || !token || !data.accountId || data.accountId === 'DEMO') {
      setIncome(null);
      setIncomeLoading(false);
      return;
    }
    let cancelled = false;
    setIncome(null);
    setIncomeLoading(true);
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
    return () => {
      cancelled = true;
    };
  }, [demo, token, data.accountId, calendarDay]);

  // Календарь зависит от бумаг и налоговой ставки. Обновляется также раз в новый UTC-день,
  // чтобы прошедшие выплаты не оставались в «ближайших» и в прогнозе цели.
  useEffect(() => {
    if (demo || !token || !data.accountId || data.accountId === 'DEMO') {
      setUpcoming(null);
      setForecast(null);
      return;
    }
    let cancelled = false;
    setUpcoming(null);
    setForecast(null);
    fetchUpcomingDividends(token, data.positions, prefs.taxRate)
      .catch(() => [] as UpcomingDividend[])
      .then((r) => {
        if (cancelled) return undefined;
        setUpcoming(r);
        return fetchDividendForecast(token, data.positions, r, prefs.taxRate).catch(() => [] as DividendForecast[]);
      })
      .then((f) => {
        if (!cancelled && f) setForecast(f);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, token, data.accountId, positionsKey, prefs.taxRate, calendarDay]);

  useEffect(() => {
    setPeriod(prefs.defaultPeriod);
  }, [prefs.defaultPeriod]);

  // Список выплат и флаг уведомлений должны работать вместе:
  // включение после загрузки календаря тоже пересоздаёт напоминания.
  useEffect(() => {
    if (!prefs.payoutNotify || upcoming === null) {
      void cancelPayoutNotifications();
      return;
    }
    void schedulePayoutNotifications(upcoming);
  }, [prefs.payoutNotify, upcoming]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load(token, { silent: true, accountId: activeProfile?.accountId || undefined });
    } finally {
      setRefreshing(false);
    }
  }, [load, token, activeProfile?.accountId]);

  const onSave = useCallback(
    async (value: string) => {
      const clean = value.trim();
      setBusy(true);
      try {
        const check = await checkToken(clean);
        if (check.accounts === 0 || !check.account) {
          throw new ApiError('Токен принят, но не найден брокерский счёт для загрузки портфеля');
        }

        const profileId = activeProfileId || 'main';
        const [previousProfileToken, previousGlobalToken] = await Promise.all([
          loadProfileToken(profileId),
          loadToken(),
        ]);
        const list = profiles.some((p) => p.id === profileId)
          ? profiles.map((p) => (p.id === profileId ? { ...p, name: p.name || 'Основной', accountId: check.account!.id } : p))
          : [...profiles, { id: profileId, name: 'Основной', accountId: check.account.id }];

        try {
          await saveProfileToken(profileId, clean);
          await saveToken(clean);
          await saveProfiles(list);
          await saveActiveId(profileId);
        } catch (writeError) {
          const rollbackErrors: string[] = [];
          try {
            if (previousProfileToken) await saveProfileToken(profileId, previousProfileToken);
            else if (!(await removeProfileToken(profileId))) throw new Error('profile-token');
          } catch {
            rollbackErrors.push('токен портфеля');
          }
          try {
            if (previousGlobalToken) await saveToken(previousGlobalToken);
            else await removeToken();
          } catch {
            rollbackErrors.push('общий токен');
          }
          try {
            await saveProfiles(profiles);
            await saveActiveId(activeProfileId || '');
          } catch {
            rollbackErrors.push('список портфелей');
          }
          const detail = writeError instanceof Error ? writeError.message : String(writeError);
          if (rollbackErrors.length > 0) {
            throw new Error('Запись не удалась (' + detail + '). Не удалось восстановить: ' + rollbackErrors.join(', ') + '.');
          }
          throw writeError;
        }

        requestId.current++;
        lastFetch.current = null;
        await removeSnapshot();
        setHistory(null);
        setHistoryLoading(false);
        setIncome(null);
        setIncomeLoading(false);
        setUpcoming(null);
        setForecast(null);
        setUpdatedAt(null);
        setAccountName('');
        setFromCache(false);
        setOffline(false);
        setError(null);
        setData(EMPTY_PORTFOLIO);
        setNeedsLoad(true);
        setProfiles(list);
        setActiveProfileId(profileId);
        tokenRef.current = clean;
        setToken(clean);
        await load(clean, { force: true, accountId: check.account.id });
        setTab('portfolio');
      } catch (e) {
        setError('Токен не сохранился: ' + describeError(e));
      } finally {
        setBusy(false);
      }
    },
    [load, profiles, activeProfileId],
  );

  // Переключение портфеля: сначала убираем данные старого счёта,
  // затем поднимаем токен и загружаем новый. Старый снимок нельзя показывать
  // при ошибке нового профиля.
  const switchProfile = useCallback(
    async (id: string) => {
      if (!id || id === activeProfileId) {
        setProfileOpen(false);
        return;
      }
      const switchId = ++profileSwitchRef.current;
      requestId.current++;
      setProfileOpen(false);
      setData(EMPTY_PORTFOLIO);
      setDemo(false);
      tokenRef.current = '';
      setToken('');
      setNeedsLoad(true);
      setFromCache(false);
      setOffline(false);
      setUpdatedAt(null);
      setAccountName('');
      setError(null);
      setHistory(null);
      setHistoryLoading(false);
      setIncome(null);
      setIncomeLoading(false);
      setUpcoming(null);
      setForecast(null);
      lastFetch.current = null;

      try {
        await removeSnapshot();
        const selectedProfile = profiles.find((profile) => profile.id === id);
        const tok = await loadProfileToken(id);
        if (switchId !== profileSwitchRef.current) return;
        await saveActiveId(id);
        if (switchId !== profileSwitchRef.current) return;
        setActiveProfileId(id);

        if (tok) {
          tokenRef.current = tok;
          setToken(tok);
          let mirrorFailed = false;
          try {
            await saveToken(tok);
          } catch {
            // Profile token is authoritative; keep this profile usable even when the legacy mirror fails.
            mirrorFailed = true;
          }
          if (switchId === profileSwitchRef.current) {
            await load(tok, { force: true, accountId: selectedProfile?.accountId || undefined });
            if (mirrorFailed) {
              setError((current) => current ? current + ' Не удалось обновить резервную копию токена.' : 'Не удалось обновить резервную копию токена.');
            }
          }
        } else {
          tokenRef.current = '';
          setToken('');
          let globalRemoved = true;
          try {
            await removeToken();
          } catch {
            globalRemoved = false;
          }
          if (switchId !== profileSwitchRef.current) return;
          setDemo(true);
          setNeedsLoad(false);
          setData(getMockPortfolio());
          if (!globalRemoved) setError('Не удалось очистить резервную копию старого токена из SecureStore.');
        }
      } catch (e) {
        if (switchId !== profileSwitchRef.current) return;
        tokenRef.current = '';
        setToken('');
        setDemo(true);
        setNeedsLoad(false);
        setData(getMockPortfolio());
        setError('Не удалось переключить портфель: ' + describeError(e));
      }
    },
    [activeProfileId, profiles, load],
  );

  // Создание нового портфеля (пока пустого — токен вводится уже в настройках)
  const createProfile = useCallback(async () => {
    ++profileSwitchRef.current;
    requestId.current++;
    const id = `p${Date.now().toString(36)}`;
    const next = [...profiles, { id, name: `Портфель ${profiles.length + 1}`, accountId: '' }];
    try {
      await saveProfiles(next);
      await saveActiveId(id);
    } catch (e) {
      // Do not display a profile that was not durably created.
      await saveProfiles(profiles).catch(() => undefined);
      await saveActiveId(activeProfileId || '').catch(() => undefined);
      setError('Не удалось создать портфель: ' + describeError(e));
      return;
    }

    setProfiles(next);
    setActiveProfileId(id);
    setProfileOpen(false);
    setToken('');
    tokenRef.current = '';
    let storageWarning: string | null = null;
    try {
      await removeToken();
    } catch {
      storageWarning = 'Не удалось очистить токен предыдущего портфеля из защищённого хранилища.';
    }
    await removeSnapshot();
    lastFetch.current = null;
    setHistory(null);
    setHistoryLoading(false);
    setIncome(null);
    setIncomeLoading(false);
    setUpcoming(null);
    setForecast(null);
    setUpdatedAt(null);
    setAccountName('');
    setFromCache(false);
    setOffline(false);
    setError(storageWarning);
    setNeedsLoad(false);
    setDemo(true);
    setData(getMockPortfolio());
  }, [profiles, activeProfileId]);

  const renameProfile = useCallback(
    async (id: string, name: string) => {
      const trimmed = name.trim() || 'Портфель';
      const next = profiles.map((p) => (p.id === id ? { ...p, name: trimmed } : p));
      try {
        await saveProfiles(next);
        setProfiles(next);
      } catch (e) {
        setError('Не удалось переименовать портфель: ' + describeError(e));
      }
    },
    [profiles],
  );

  const deleteProfile = useCallback(
    async (id: string) => {
      const wasActive = id === activeProfileId;
      const switchId = wasActive ? ++profileSwitchRef.current : profileSwitchRef.current;
      const next = profiles.filter((p) => p.id !== id);

      // Persist the list before changing the visible portfolio. A storage error
      // must not leave the UI showing a deleted profile that still exists on disk.
      try {
        await saveProfiles(next);
      } catch (e) {
        setError('Не удалось удалить портфель: ' + describeError(e));
        return;
      }
      setProfiles(next);
      const tokenRemoved = await removeProfileToken(id);
      if (!tokenRemoved) {
        setError('Портфель удалён из списка, но его токен не удалось удалить из SecureStore.');
      }
      if (!wasActive) return;

      requestId.current++;
      setData(EMPTY_PORTFOLIO);
      setDemo(false);
      tokenRef.current = '';
      setToken('');
      setNeedsLoad(true);
      setFromCache(false);
      setOffline(false);
      setUpdatedAt(null);
      setAccountName('');
      setHistory(null);
      setHistoryLoading(false);
      setIncome(null);
      setIncomeLoading(false);
      setUpcoming(null);
      setForecast(null);
      lastFetch.current = null;
      await removeSnapshot();

      const first = next[0];
      try {
        await saveActiveId(first?.id || '');
      } catch {
        // With an empty/deleted active ID, startup will still select the first remaining profile.
        setError('Не удалось записать активный портфель; при следующем запуске будет выбран первый из списка.');
      }
      if (switchId !== profileSwitchRef.current) return;
      setActiveProfileId(first?.id || '');

      if (!first) {
        const [globalOk, vaultOk] = await Promise.all([
          removeToken().then(() => true).catch(() => false),
          wipeVault().then(() => true).catch(() => false),
        ]);
        tokenRef.current = '';
        setToken('');
        setDemo(true);
        setNeedsLoad(false);
        setData(getMockPortfolio());
        if (globalOk && vaultOk) {
          updatePrefsRef.current?.({ lockEnabled: false, biometricEnabled: false });
        } else {
          setError('Не удалось полностью очистить резервный токен или PIN-хранилище удалённого портфеля.');
        }
        return;
      }

      const tok = await loadProfileToken(first.id);
      if (switchId !== profileSwitchRef.current) return;
      if (tok) {
        tokenRef.current = tok;
        setToken(tok);
        setDemo(false);
        let mirrorFailed = false;
        try {
          await saveToken(tok);
        } catch {
          mirrorFailed = true;
        }
        await load(tok, { force: true, accountId: first.accountId || undefined });
        if (mirrorFailed) {
          setError((current) => current ? current + ' Не удалось обновить резервную копию токена.' : 'Не удалось обновить резервную копию токена.');
        }
      } else {
        tokenRef.current = '';
        setToken('');
        let globalRemoved = true;
        try {
          await removeToken();
        } catch {
          globalRemoved = false;
        }
        if (switchId !== profileSwitchRef.current) return;
        setDemo(true);
        setNeedsLoad(false);
        setData(getMockPortfolio());
        if (!globalRemoved) setError('Не удалось очистить резервную копию токена удалённого портфеля.');
      }
    },
    [profiles, activeProfileId, load],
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
    ++profileSwitchRef.current;
    requestId.current++;
    const profileId = activeProfileId || 'main';
    const hasOtherProfiles = profiles.some((profile) => profile.id !== profileId);
    const [globalOk, profileOk, vaultOk] = await Promise.all([
      removeToken().then(() => true).catch(() => false),
      removeProfileToken(profileId),
      hasOtherProfiles ? Promise.resolve(true) : wipeVault().then(() => true).catch(() => false),
    ]);
    await removeSnapshot();
    requestId.current++;
    lastFetch.current = null;
    setFromCache(false);
    setOffline(false);
    setNeedsLoad(false);
    tokenRef.current = '';
    setToken('');
    setData(getMockPortfolio());
    setDemo(true);
    if (!hasOtherProfiles && globalOk && profileOk && vaultOk) {
      updatePrefsRef.current?.({ lockEnabled: false, biometricEnabled: false });
    }
    setError(
      !globalOk || !profileOk || !vaultOk
        ? 'Не удалось удалить все копии токена или кода из защищённого хранилища. Проверьте устройство перед повторным подключением.'
        : null,
    );
    setUpdatedAt(null);
    setAccountName('');
    setHistory(null);
    setHistoryLoading(false);
    setIncome(null);
    setIncomeLoading(false);
    setUpcoming(null);
    setForecast(null);
  }, [activeProfileId, profiles]);

  const onDemo = useCallback(() => {
    // Invalidate any live-account request before switching the visible data set.
    requestId.current++;
    lastFetch.current = null;
    setData(getMockPortfolio());
    setDemo(true);
    setOffline(false);
    setNeedsLoad(false);
    setFromCache(false);
    setError(null);
    setUpdatedAt(null);
    setAccountName('');
    setHistory(null);
    setHistoryLoading(false);
    setIncome(null);
    setIncomeLoading(false);
    setUpcoming(null);
    setForecast(null);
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
      // PIN is shared by the app vault, but each portfolio has its own token.
      // verifyPin validates the PIN; use the selected profile's token rather than
      // the token that happened to be active when the PIN was first created.
      const hasActiveProfile = profiles.some((profile) => profile.id === activeProfileId);
      if (hasActiveProfile) {
        const profileToken = await loadProfileToken(activeProfileId);
        if (!profileToken) {
          setLockAttempts((n) => n + 1);
          return false;
        }
        plain = profileToken;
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
        const selectedAccountId = profiles.find((profile) => profile.id === activeProfileId)?.accountId;
        await load(plain, { force: true, accountId: selectedAccountId || undefined });
      } finally {
        setLoading(false);
      }
      return true;
    },
    [load, profiles, activeProfileId],
  );

  // Забыли код: стираем шифрованную копию и просим токен заново
  const onForgotPin = useCallback(async () => {
    ++profileSwitchRef.current;
    requestId.current++;
    setError(null);
    const profileIds = [...new Set([activeProfileId || 'main', ...profiles.map((profile) => profile.id)])];
    const profileResults = await Promise.all(profileIds.map((id) => removeProfileToken(id)));
    if (profileResults.some((ok) => !ok)) {
      setError('Не удалось удалить токены всех портфелей. PIN-блокировка оставлена включённой; повторите сброс.');
      return;
    }
    try {
      await removeToken();
      await saveProfiles([]);
      await saveActiveId('');
      await wipeVault();
      await removeSnapshot();
    } catch (e) {
      setError('Не удалось полностью сбросить защищённые данные: ' + describeError(e) + '. PIN-блокировка оставлена включённой; повторите сброс.');
      return;
    }

    tokenRef.current = '';
    lockSession();
    setProfiles([]);
    setActiveProfileId('');
    setLocked(false);
    setToken('');
    setData(getMockPortfolio());
    setDemo(true);
    setNeedsLoad(false);
    setHistory(null);
    setHistoryLoading(false);
    setIncome(null);
    setIncomeLoading(false);
    setUpcoming(null);
    setForecast(null);
    updatePrefsRef.current?.({ onboarded: false, lockEnabled: false, biometricEnabled: false });
  }, [activeProfileId, profiles]);

  // Уход в фон: портфель скрывается замком, чтобы в списке недавних
  // приложений не висели суммы и бумаги. При возврате просим код заново.
  useEffect(() => {
    // Demo mode intentionally keeps the saved token but displays only mock data;
    // do not unexpectedly replace the demo screen with the real account on unlock.
    if (!prefs.onboarded || !prefs.lockEnabled || demo || !tokenRef.current) return;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background' && !locked) {
        lockSession();
        setLocked(true);
      }
    });
    return () => sub.remove();
  }, [prefs.onboarded, prefs.lockEnabled, locked, demo]);

  // --- Онбординг: проверка токена и финиш ---
  const onCheckTokenForOnboarding = useCallback(async (value: string): Promise<boolean> => {
    const res = await checkToken(value);
    return res.accounts > 0;
  }, []);

  const onOnboardingDone = useCallback(
    async (r: OnboardingResult) => {
      let onboardingAccountId: string | undefined;
      const profileId = activeProfileId || 'main';

      if (r.token) {
        const check = await checkToken(r.token);
        if (!check.account) throw new ApiError('Не найден активный брокерский счёт');
        onboardingAccountId = check.account.id;
        const list = profiles.some((p) => p.id === profileId)
          ? profiles.map((p) => (p.id === profileId ? { ...p, name: p.name || 'Основной', accountId: check.account!.id } : p))
          : [...profiles, { id: profileId, name: 'Основной', accountId: check.account.id }];

        try {
          if (r.pin) {
            await sealToken(r.token, r.pin);
          } else {
            // Access-code protection is opt-in. The token remains in Android SecureStore.
            await wipeVault();
          }
          await saveProfileToken(profileId, r.token);
          await saveToken(r.token);
          await saveProfiles(list);
          await saveActiveId(profileId);
        } catch (e) {
          // Roll back partial writes so the next launch cannot open a half-created profile.
          await wipeVault().catch(() => undefined);
          await removeProfileToken(profileId).catch(() => undefined);
          await removeToken().catch(() => undefined);
          const detail = e instanceof Error ? e.message : String(e);
          throw new Error('Не удалось сохранить токен на устройстве: ' + detail);
        }

        setProfiles(list);
        setActiveProfileId(profileId);
        tokenRef.current = r.token;
        setToken(r.token);
        setDemo(false);
      } else {
        // Demo is a complete no-token path: no PIN, no network request and no stale snapshot.
        const [vaultOk, globalOk, profileOk] = await Promise.all([
          wipeVault().then(() => true).catch(() => false),
          removeToken().then(() => true).catch(() => false),
          removeProfileToken(profileId),
        ]);
        if (!vaultOk || !globalOk || !profileOk) {
          throw new Error('Не удалось очистить старый токен или код доступа. Повторите попытку или проверьте хранилище Android.');
        }
        await removeSnapshot();
        tokenRef.current = '';
        setToken('');
        setData(getMockPortfolio());
        setDemo(true);
        setNeedsLoad(false);
        setFromCache(false);
        setOffline(false);
        setError(null);
      }

      const nextPrefs: Prefs = {
        ...prefs,
        onboarded: true,
        lang: r.lang,
        lockEnabled: Boolean(r.token && r.pin),
        biometricEnabled: false, // Biometric unlock remains disabled until it can actually open the vault.
      };
      setPrefs(nextPrefs);
      await savePrefs(nextPrefs);
      setLocked(false);
      setLoading(true);
      setError(null);
      try {
        await load(r.token, { force: true, accountId: onboardingAccountId });
      } finally {
        setLoading(false);
      }
    },
    [load, profiles, activeProfileId, prefs],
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
      const next = {
        ...DEFAULT_PREFS,
        onboarded: prev.onboarded,
        lang: prev.lang,
        lockEnabled: prev.lockEnabled,
        biometricEnabled: false,
      };
      void savePrefs(next);
      return next;
    });
  }, []);

  // Users who already enabled PIN in an older build can now turn it off from Settings.
  // The token itself stays in Android SecureStore; only the additional PIN vault is removed.
  const onDisablePin = useCallback(async () => {
    await wipeVault();
    updatePrefs({ lockEnabled: false, biometricEnabled: false });
    setError(null);
  }, [updatePrefs]);

  // PIN protection can also be added later without reconnecting the broker account.
  const onEnablePin = useCallback(async (pin: string) => {
    const currentToken = tokenRef.current || token;
    if (!currentToken) throw new Error('Сначала подключите брокерский портфель.');
    if (!/^\d{6}$/.test(pin)) throw new Error('Код доступа должен содержать 6 цифр.');
    try {
      await sealToken(currentToken, pin);
      updatePrefs({ lockEnabled: true, biometricEnabled: false });
      setError(null);
    } catch (e) {
      await wipeVault().catch(() => undefined);
      throw e;
    }
  }, [token, updatePrefs]);

  // Portfolio export: CSV through the system share sheet, everything stays on the device
  const onExportCsv = useCallback(async () => {
    try {
      const csv = buildPortfolioCsv(data, accountName || undefined);
      await Share.share({ message: csv, title: 'True Yieldi — портфель.csv' });
    } catch (e) {
      setError('Не удалось открыть меню экспорта: ' + describeError(e));
    }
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
  }, [demo, token, needsLoad, data.accountId, upcoming, calendarDay]);

  const tabs = prefs.tabOrder
    .map((k) => TABS_DEF.find((t) => t.key === k))
    .filter((t): t is (typeof TABS_DEF)[number] => Boolean(t));

  // Restore persisted state before mounting onboarding, lock or portfolio screens.
  // Previously onboarding was checked before loading finished, so returning users
  // could briefly see a stale welcome flow and interact with incomplete profile state.
  if (loading) {
    return (
      <View style={[s.root, s.center]}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <ScreenTransition duration={180}>
          <View style={s.center}>
            <ActivityIndicator size="large" color={C.accent} />
            <Text style={s.loadingText}>Загрузка True Yieldi…</Text>
          </View>
        </ScreenTransition>
      </View>
    );
  }

  // First launch: redesigned 3.0 setup flow.
  if (!prefs.onboarded) {
    return (
      <View style={s.root}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <ScreenTransition>
          <OnboardingScreen onCheckToken={onCheckTokenForOnboarding} onDone={onOnboardingDone} />
        </ScreenTransition>
      </View>
    );
  }

  // Existing users with an enabled access code still use the lock screen.
  if (locked) {
    return (
      <View style={s.root}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <ScreenTransition>
          <LockScreen
            onUnlock={onUnlock}
            attempts={lockAttempts}
            onForgot={onForgotPin}
            externalError={error}
          />
        </ScreenTransition>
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

      <SafeAreaView edges={['top']} style={[s.topSafe, glass && { backgroundColor: 'transparent' }]}>
        <LiquidGlass
          intensity={0.24}
          borderRadius={0}
          blurAmount={24}
          fallbackColor={glass ? 'rgba(17,31,26,0.78)' : C.bg}
          borderColor={glass ? 'rgba(220,240,228,0.12)' : 'transparent'}
          style={{ borderRadius: 0, borderWidth: 0, borderBottomWidth: glass ? 1 : 0, borderBottomColor: C.line }}
        >
        <View style={s.header}>
          <View style={s.logoMark} />
          <MotionPressable
            onPress={() => setProfileOpen(true)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Мои портфели"
            style={{ flexDirection: 'row', alignItems: 'center' }}
          >
            <Text style={s.logo} numberOfLines={1} ellipsizeMode="tail">
              {activeProfile?.name || 'True Yieldi'}
            </Text>
            <Text style={[s.statusText, { marginLeft: 6 }]}>▾</Text>
          </MotionPressable>
          {profiles.length > 1 && (
            <Text style={[s.statusText, { marginLeft: 8 }]} numberOfLines={1}>
              {`${profiles.length} портфеля`}
            </Text>
          )}
          <View style={{ flex: 1 }} />
          <MotionPressable
            onPress={() => updatePrefs({ hideBalances: !prefs.hideBalances })}
            hitSlop={10}
            style={{ marginRight: 14 }}
            accessibilityRole="button"
            accessibilityLabel={prefs.hideBalances ? 'Показать суммы' : 'Скрыть суммы'}
          >
            <Text style={[s.statusText, { color: prefs.hideBalances ? C.accent : C.dim }]}>
              {prefs.hideBalances ? 'показать' : 'скрыть'}
            </Text>
          </MotionPressable>
          <MotionPressable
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
          </MotionPressable>
        </View>
        </LiquidGlass>

        {error && (
          <MotionPressable onPress={() => setError(null)} style={s.errorBar} accessibilityLabel="Закрыть сообщение об ошибке">
            <Text style={s.errorText} numberOfLines={3}>
              {error}
            </Text>
          </MotionPressable>
        )}
      </SafeAreaView>

      <View style={{ flex: 1 }}>
        <ScreenTransition key={tab}>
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
            viewCurrency={viewCurrency}
            onViewCurrency={setViewCurrency}
            rates={rates}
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
            rates={rates}
            viewCurrency={viewCurrency}
            onViewCurrency={setViewCurrency}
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
            onEnablePin={onEnablePin}
            onDisablePin={onDisablePin}
          />
        )}
        </ScreenTransition>
      </View>

      <SafeAreaView edges={['bottom']} style={[s.tabSafe, { backgroundColor: 'transparent', borderTopWidth: 0 }]}>
        <LiquidGlass
          intensity={0.3}
          borderRadius={0}
          blurAmount={28}
          style={{ borderRadius: 0, borderWidth: 0, borderTopWidth: 1, borderTopColor: C.line }}
        >
        <View style={s.tabBar} accessibilityRole="tablist">
          {tabs.map((item) => {
            const active = tab === item.key;
            return (
              <MotionPressable
                key={item.key}
                style={[s.tabItem, active && { backgroundColor: C.accentSoft, borderRadius: 16, marginHorizontal: 5 }]}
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
              </MotionPressable>
            );
          })}
        </View>
        </LiquidGlass>
      </SafeAreaView>

      {/* Список портфелей: открывается по нажатию на название в шапке */}
      <Modal visible={profileOpen} transparent animationType="slide" onRequestClose={() => setProfileOpen(false)} statusBarTranslucent>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.72)' }}>
          <View style={{ backgroundColor: C.card.startsWith('rgba') ? C.bg : C.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 18, paddingHorizontal: 18, paddingBottom: 24, maxHeight: '85%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ flex: 1, color: C.text, fontSize: 17, fontWeight: '700' }}>Мои портфели</Text>
              <MotionPressable onPress={() => setProfileOpen(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Закрыть">
                <Text style={{ color: C.accent, fontSize: 15, fontWeight: '600' }}>Готово</Text>
              </MotionPressable>
            </View>
            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }}>
              {profiles.length === 0 && (
                <Text style={{ color: C.dim, fontSize: 13, marginBottom: 10 }}>
                  Портфелей ещё нет — добавь первый, укажи имя и токен в настройках.
                </Text>
              )}
              {profiles.map((p) => {
                const isActive = p.id === activeProfileId;
                return (
                  <View
                    key={p.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingVertical: 10,
                      borderBottomWidth: 1,
                      borderBottomColor: C.line,
                    }}
                  >
                    <MotionPressable
                      style={{ flex: 1, minWidth: 0 }}
                      onPress={() => void switchProfile(p.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Открыть портфель ${p.name}`}
                    >
                      <Text style={{ color: isActive ? C.accent : C.text, fontSize: 15, fontWeight: isActive ? '700' : '500' }} numberOfLines={2}>
                        {p.name}
                      </Text>
                      <Text style={{ color: C.dim, fontSize: 11, marginTop: 2 }} numberOfLines={1}>
                        {p.accountId ? `Счёт ${p.accountId}` : 'Счёт не привязан'} {isActive ? '· активный' : ''}
                      </Text>
                    </MotionPressable>
                    <MotionPressable
                      onPress={() => {
                        setRenameId(p.id);
                        setRenameText(p.name);
                      }}
                      hitSlop={8}
                      style={{ marginLeft: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel="Переименовать портфель"
                    >
                      <Text style={{ color: C.dim, fontSize: 13 }}>✎</Text>
                    </MotionPressable>
                    <MotionPressable
                      onPress={() => void deleteProfile(p.id)}
                      hitSlop={8}
                      style={{ marginLeft: 14 }}
                      accessibilityRole="button"
                      accessibilityLabel="Удалить портфель"
                    >
                      <Text style={{ color: C.red, fontSize: 13 }}>✕</Text>
                    </MotionPressable>
                  </View>
                );
              })}
            </ScrollView>
            <MotionPressable
              onPress={() => void createProfile()}
              style={{ marginTop: 12, paddingVertical: 12, borderRadius: 12, backgroundColor: C.accent, alignItems: 'center' }}
              accessibilityRole="button"
            >
              <Text style={{ color: '#000', fontSize: 15, fontWeight: '700' }}>+ Добавить портфель</Text>
            </MotionPressable>
            {renameId && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 8 }}>
                <TextInput
                  value={renameText}
                  onChangeText={setRenameText}
                  placeholder="Новое имя"
                  placeholderTextColor={C.dim}
                  style={{ flex: 1, color: C.text, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 }}
                  autoFocus
                />
                <MotionPressable
                  onPress={() => {
                    void renameProfile(renameId, renameText);
                    setRenameId(null);
                  }}
                  style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: C.accent }}
                  accessibilityRole="button"
                >
                  <Text style={{ color: '#000', fontWeight: '700' }}>ОК</Text>
                </MotionPressable>
              </View>
            )}
            <Text style={{ color: C.dim, fontSize: 11, marginTop: 8 }}>
              Каждый портфель — отдельный счёт Т-Инвестиций со своим токеном. Токен вводится на вкладке «Позиции».
            </Text>
          </View>
        </View>
      </Modal>
      </GlassProvider>
    </View>
  );
};

export default function App(): React.ReactElement {
  return (
    <MotionProvider>
      <SafeAreaProvider>
        <Root />
      </SafeAreaProvider>
    </MotionProvider>
  );
}

// ============================================================================

// ==============================================================================

// ==============================================================================
