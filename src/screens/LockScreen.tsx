// Экран блокировки: открывается при запуске и после ухода в фон.
//
// Защищённый вход по PIN. Биометрическая кнопка убрана, пока полноценная
// разблокировка через биометрию не подключена к ключу хранилища.

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MotionPressable } from '../components/Motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { C } from '../theme';
import { s } from '../styles';

type Props = {
  /** Открыть токен по PIN. true — разблокировано */
  onUnlock: (pin: string) => Promise<boolean>;
  /** Сколько раз уже ошиблись — для предупреждения */
  attempts?: number;
  /** Выйти совсем: забыли PIN */
  onForgot?: () => void | Promise<void>;
  /** Ошибка очистки профилей/хранилища в родительском компоненте */
  externalError?: string | null;
};

const PIN_LEN = 6;

export const LockScreen: React.FC<Props> = ({ onUnlock, attempts = 0, onForgot, externalError }) => {
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);
  const [error, setError] = useState('');

  // Меню и экраны — только на русском. Английский остаётся лишь на приветствии.
  const ru = true;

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

      {(error !== '' || externalError) && (
        <Text accessibilityRole="alert" style={{ color: C.red, fontSize: 13, marginTop: 16, textAlign: 'center' }}>
          {error || externalError}
        </Text>
      )}

      {attempts > 2 && (
        <Text style={{ color: C.dim, fontSize: 12, marginTop: 12, textAlign: 'center' }}>
          {ru
            ? 'Если код забыт — придётся ввести токен заново. Портфель на сервере не пострадает.'
            : 'If you forgot the code, you will need to enter the token again. Your portfolio is unaffected.'}
        </Text>
      )}

      {onForgot && (
        <MotionPressable
          disabled={forgotBusy}
          onPress={() => {
            if (forgotBusy) return;
            setForgotBusy(true);
            void Promise.resolve(onForgot()).finally(() => setForgotBusy(false));
          }}
          style={{ marginTop: 20, alignItems: 'center', opacity: forgotBusy ? 0.5 : 1 }}
          hitSlop={8}
        >
          {forgotBusy ? <ActivityIndicator color={C.dim} /> : <Text style={{ color: C.dim, fontSize: 13 }}>{ru ? 'Забыли код?' : 'Forgot the code?'}</Text>}
        </MotionPressable>
      )}
    </View>
  );
};
