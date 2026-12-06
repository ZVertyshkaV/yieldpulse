// Корневой файл приложения: состояние, загрузка портфеля, вкладки
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StatusBar, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { ApiError, checkToken, describeError, fetchPortfolio } from './src/api/client';
import { getMockPortfolio } from './src/api/mock';
import { loadToken, removeToken, saveToken } from './src/api/storage';
import type { Portfolio, Tab } from './src/types';
import { C } from './src/theme';
import { s } from './src/styles';
import { PortfolioScreen } from './src/screens/PortfolioScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

const APP_VERSION = '1.0.1';

const TABS: Array<{ key: Tab; label: string; icon: string }> = [
  { key: 'portfolio', label: 'Портфель', icon: '\u25A0' },
  { key: 'analytics', label: 'Аналитика', icon: '\u25D4' },
  { key: 'settings', label: 'Настройки', icon: '\u2699' },
];

const Root: React.FC = () => {
  const [tab, setTab] = useState<Tab>('portfolio');
  const [data, setData] = useState<Portfolio>(getMockPortfolio);
  const [demo, setDemo] = useState(true);
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [accountName, setAccountName] = useState('');

  // Номер текущей загрузки — чтобы поздний ответ не перетёр свежие данные
  const requestId = useRef(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Загрузка портфеля по токену. Пустой токен — демо-режим.
  const load = useCallback(async (current: string, opts: { silent?: boolean } = {}) => {
    const id = ++requestId.current;

    if (!current) {
      setData(getMockPortfolio());
      setDemo(true);
      setError(null);
      setUpdatedAt(null);
      setAccountName('');
      return;
    }

    try {
      const portfolio = await fetchPortfolio(current);
      if (!alive.current || id !== requestId.current) return;
      setData(portfolio);
      setDemo(false);
      setError(null);
      setUpdatedAt(Date.now());
      setAccountName(portfolio.accountName);
    } catch (e) {
      if (!alive.current || id !== requestId.current) return;
      // Не затираем уже загруженный портфель демо-данными: показываем ошибку баннером
      const message = describeError(e);
      setError(`Не удалось обновить портфель: ${message}`);
      if (e instanceof ApiError && e.isAuth && !opts.silent) {
        setTab('settings');
      }
    }
  }, []);

  // Старт: читаем токен из защищённого хранилища
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await loadToken();
      if (cancelled) return;
      setToken(stored);
      await load(stored, { silent: true });
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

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
        await saveToken(clean);
        setToken(clean);
        await load(clean);
        setTab('portfolio');
      } catch (e) {
        Alert.alert('Токен не сохранился', describeError(e));
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  const onCheck = useCallback(async (value: string): Promise<boolean> => {
    try {
      const res = await checkToken(value);
      if (!res.accounts) {
        Alert.alert('Токен рабочий', 'Но на аккаунте нет брокерских счетов — показывать нечего.');
        return true;
      }
      Alert.alert(
        'Токен рабочий',
        `Найдено счетов: ${res.accounts}. Основной: ${res.account?.name || res.account?.id || '—'}`,
      );
      return true;
    } catch (e) {
      Alert.alert('Токен не работает', describeError(e));
      return false;
    }
  }, []);

  const onClear = useCallback(async () => {
    try {
      await removeToken();
    } catch {
      // хранилище может быть недоступно — состояние всё равно сбрасываем
    }
    requestId.current++;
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
    setError(null);
    setUpdatedAt(null);
    setAccountName('');
  }, []);

  if (loading) {
    return (
      <View style={[s.root, s.center]}>
        <StatusBar barStyle="light-content" backgroundColor={C.bg} />
        <ActivityIndicator size="large" color={C.accent} />
        <Text style={s.loadingText}>Загрузка портфеля…</Text>
      </View>
    );
  }

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      <SafeAreaView edges={['top']} style={s.topSafe}>
        <View style={s.header}>
          <View style={s.logoMark} />
          <Text style={s.logo}>True Yieldi</Text>
          <View style={{ flex: 1 }} />
          <View style={[s.statusDot, { backgroundColor: demo ? C.accent : C.green }]} />
          <Text style={s.statusText}>{demo ? 'демо' : 'live'}</Text>
        </View>

        {error && (
          <Pressable
            onPress={() => setError(null)}
            style={s.errorBar}
            accessibilityLabel="Закрыть сообщение об ошибке"
          >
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
            demo={demo}
            refreshing={refreshing}
            updatedAt={updatedAt}
            onRefresh={onRefresh}
            onReconnect={() => setTab('settings')}
          />
        )}
        {tab === 'analytics' && <AnalyticsScreen data={data} />}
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
          />
        )}
      </View>

      <SafeAreaView edges={['bottom']} style={s.tabSafe}>
        <View style={s.tabBar} accessibilityRole="tablist">
          {TABS.map((item) => {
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
                <Text style={[s.tabIcon, active && { color: C.accent }]}>{item.icon}</Text>
                <Text style={[s.tabLabel, active && { color: C.accent }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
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