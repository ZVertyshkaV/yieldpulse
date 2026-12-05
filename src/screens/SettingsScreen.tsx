// Экран «Настройки»: токен T-Invest API, проверка, демо-режим
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { C } from '../theme';
import { s } from '../styles';
import { dateTime } from '../utils/format';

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
};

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

      <Text style={s.sectionTitle}>О приложении</Text>
      <View style={s.card}>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Версия</Text>
          <Text style={s.infoVal}>{appVersion}</Text>
        </View>
        <View style={s.infoRow}>
          <Text style={s.infoKey}>Платформа</Text>
          <Text style={s.infoVal}>Expo SDK 51</Text>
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