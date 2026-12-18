// Кнопка «Назад» на Android: шаг назад внутри приложения, а на самом
// верхнем уровне — обычное сворачивание приложения.
// Хук подключается снизу вверх (экран → вкладка → корень) и слушает
// события в порядке регистрации: последний зарегистрированный получает
// управление первым (hardwareBackPress вызывается в обратном порядке).
import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

// enabled = false — хук не перехватывает «Назад» (например, пока открыт
// родительский уровень). onBack вернёт true, если событие обработано.
export const useBackHandler = (active: boolean, onBack: () => void): void => {
  const ref = useRef(onBack);
  ref.current = onBack;

  useEffect(() => {
    if (Platform.OS !== 'android' || !active) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      ref.current();
      return true;
    });
    return () => sub.remove();
  }, [active]);
};
