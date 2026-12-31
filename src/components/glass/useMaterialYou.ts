// Цвета Material You (обои) на Android 12+.
//
// Библиотеки с готовым мостом в Expo SDK 58 нет, поэтому мост свой:
// `modules/liquid-glass/.../LiquidGlassModule.kt` читает системные ресурсы
// android.R.color.system_accent1_* / system_neutral1_*. На Android < 12
// нативный модуль вернёт available=false, и приложение останется на
// выбранном вручную акценте.
import { useEffect, useState } from 'react';
import { AppState, Appearance, Platform } from 'react-native';

import { LiquidGlassModule, type MaterialYouPayload } from './native';

export type MaterialYouColors = MaterialYouPayload;

const isValidHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

const sanitize = (p: MaterialYouPayload | null): MaterialYouPayload | null => {
  if (!p || typeof p !== 'object') return null;
  if (!isValidHex(p.accent) || !isValidHex(p.accentContainer)) return null;
  return {
    available: p.available === true,
    dark: p.dark === true,
    accent: p.accent,
    accentContainer: p.accentContainer,
    accent2: isValidHex(p.accent2) ? p.accent2 : p.accent,
    neutral: isValidHex(p.neutral) ? p.neutral : p.accentContainer,
    onAccent: isValidHex(p.onAccent) ? p.onAccent : '#FFFFFF',
  };
};

export const useMaterialYou = (enabled: boolean): MaterialYouColors | null => {
  const [colors, setColors] = useState<MaterialYouColors | null>(null);

  useEffect(() => {
    const mod = LiquidGlassModule;
    // В Expo Go и веб-превью нативного модуля нет — сразу ручной акцент
    if (Platform.OS !== 'android' || !enabled || !mod) {
      setColors(null);
      return;
    }

    let alive = true;
    const load = () => {
      mod.getMaterialYouColors()
        .then((p) => {
          if (!alive) return;
          const clean = sanitize(p);
          // available=false — на устройстве нет системной палитры (Android < 12
          // или урезанная прошивка). Не подменяем ручной акцент случайными цветами.
          setColors(clean && clean.available ? clean : null);
        })
        .catch(() => {
          // На некоторых прошивках ресурсов Material You нет — это не ошибка
          if (alive) setColors(null);
        });
    };

    load();
    // Обои/тема могли поменяться, пока приложение было в фоне
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    const appearance = Appearance.addChangeListener(load);

    return () => {
      alive = false;
      sub.remove();
      appearance.remove();
    };
  }, [enabled]);

  return colors;
};
