// Экран блокировки: открывается при запуске и после ухода в фон.
//
// Два способа: биометрия (если включена и доступна) и PIN-код приложения.
// Ключ шифрования живёт только в памяти, поэтому после полной остановки
// приложения нужен PIN — биометрия лишь ускоряет ввод.

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MotionPressable } from '../components/Motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';

import { C } from '../theme';
import { s } from '../styles';

type Props = {
  /** Открыть токен по PIN. true — разблокировано */
  onUnlock: (pin: string) => Promise<boolean>;
  /** Была ли включена биометрия */
  biometricEnabled: boolean;
  /** Сколько раз уже ошиблись — для предупреждения */
  attempts?: number;
  /** Выйти совсем: забыли PIN */
  onForgot?: () => void;
};

const PIN_LEN = 6;

export const LockScreen: React.FC<Props> = ({ onUnlock, biometricEnabled, attempts = 0, onForgot }) => {
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [bioTried, setBioTried] = useState(false);

  // Меню и экраны — только на русском. Английский остаётся лишь на приветствии.
  const ru = true;

  // Биометрию спрашиваем сразу при открытии экрана, но только один раз
  useEffect(() => {
    if (!biometricEnabled || bioTried) return;
    setBioTried(true);
    void (async () => {
      try {
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        if (!hasHardware || !enrolled) return;
        const res = await LocalAuthentication.authenticateAsync({
          promptMessage: ru ? 'Открыть True Yieldi' : 'Unlock True Yieldi',
          cancelLabel: ru ? 'Ввести код' : 'Enter code',
          disableDeviceFallback: true,
        });
        // Биометрия подтвердила личность — ключ всё равно нужен от PIN,
        // поэтому просто фокусируем ввод: без PIN токен не расшифруется.
        if (res.success) {
          setError(ru ? 'Введите код доступа' : 'Enter your access code');
        }
      } catch {
        // Биометрия недоступна — молча остаёмся на PIN
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [biometricEnabled, bioTried]);

  const submit = async () => {
    if (pin.length !== PIN_LEN || busy) return;
    setBusy(true);
    setError('');
    try {
      const ok = await onUnlock(pin);
      if (!ok) {
        setError(ru ? 'Неверный код' : 'Wrong code');
        setPin('');
        setBusy(false);
      }
      // При успехе экран размонтируется родителем — busy не сбрасываем,
      // иначе на кадр мелькнёт пустой ввод.
    } catch {
      setError(ru ? 'Не удалось открыть' : 'Could not unlock');
      setPin('');
      setBusy(false);
    }
  };

  // Как только ввели 6 цифр — проверяем сами, без отдельной кнопки
  useEffect(() => {
    if (pin.length === PIN_LEN) void submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: C.bg,
        paddingTop: insets.top + 40,
        paddingHorizontal: 24,
        paddingBottom: insets.bottom + 24,
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: C.accent, fontSize: 13, fontWeight: '600', letterSpacing: 1.2 }}>
        TRUE YIELDI
      </Text>
      <Text style={{ color: C.text, fontSize: 27, fontWeight: '600', marginTop: 10 }}>
        {ru ? 'Портфель заблокирован' : 'Portfolio locked'}
      </Text>
      <Text style={{ color: C.dim, fontSize: 14, lineHeight: 21, marginTop: 10 }}>
        {ru
          ? `Введите код из ${PIN_LEN} цифр. Им расшифровывается токен доступа — без кода данные остаются закрытыми.`
          : `Enter your ${PIN_LEN}-digit code. It decrypts the access token — without it the data stays sealed.`}
      </Text>

      <TextInput
        value={pin}
        onChangeText={(v) => {
          setPin(v.replace(/\D/g, '').slice(0, PIN_LEN));
          setError('');
        }}
        keyboardType="number-pad"
        secureTextEntry
        autoFocus
        maxLength={PIN_LEN}
        placeholder="••••••"
        placeholderTextColor={C.grey}
        style={[s.input, { marginTop: 24, fontSize: 22, letterSpacing: 8, textAlign: 'center' }]}
        onSubmitEditing={submit}
      />

      {/* Точки-индикатор: видно, сколько цифр уже введено */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 14 }}>
        {Array.from({ length: PIN_LEN }).map((_, i) => (
          <View
            key={i}
            style={{
              width: 9,
              height: 9,
              borderRadius: 5,
              backgroundColor: i < pin.length ? C.accent : C.line,
            }}
          />
        ))}
      </View>

      {busy && <ActivityIndicator color={C.accent} style={{ marginTop: 18 }} />}

      {error !== '' && (
        <Text style={{ color: C.red, fontSize: 13, marginTop: 16, textAlign: 'center' }}>{error}</Text>
      )}

      {attempts > 2 && (
        <Text style={{ color: C.dim, fontSize: 12, marginTop: 12, textAlign: 'center' }}>
          {ru
            ? 'Если код забыт — придётся ввести токен заново. Портфель на сервере не пострадает.'
            : 'If you forgot the code, you will need to enter the token again. Your portfolio is unaffected.'}
        </Text>
      )}

      {biometricEnabled && (
        <MotionPressable
          onPress={async () => {
            try {
              const res = await LocalAuthentication.authenticateAsync({
                promptMessage: ru ? 'Открыть True Yieldi' : 'Unlock True Yieldi',
                cancelLabel: ru ? 'Отмена' : 'Cancel',
              });
              if (res.success) setError(ru ? 'Введите код доступа' : 'Enter your access code');
            } catch {
              // ничего: остаётся ввод кода
            }
          }}
          style={[s.btn, s.btnGhost, { marginTop: 18 }]}
          accessibilityRole="button"
        >
          <Text style={s.btnGhostText}>
            {ru ? 'Отпечаток или лицо' : 'Fingerprint or face'}
          </Text>
        </MotionPressable>
      )}

      {onForgot && (
        <MotionPressable onPress={onForgot} style={{ marginTop: 20, alignItems: 'center' }} hitSlop={8}>
          <Text style={{ color: C.dim, fontSize: 13 }}>{ru ? 'Забыли код?' : 'Forgot the code?'}</Text>
        </MotionPressable>
      )}
    </View>
  );
};
