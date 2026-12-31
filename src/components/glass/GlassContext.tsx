// Контекст стеклянной темы: один общий «фон-подложка» (BlurTargetView) на всё
// приложение. Любая стеклянная карточка/панель может размыть его без того,
// чтобы создавать отдельный BlurTarget на каждый элемент.
import React, { createContext, useContext, type ComponentRef, type RefObject } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import { C, withAlpha } from '../../theme';

export type GlassTarget = RefObject<ComponentRef<typeof View> | null>;

type GlassContextValue = {
  enabled: boolean;
  target: GlassTarget | null;
  // Базовый оттенок стекла (Material You accentContainer или акцент приложения)
  tint: string;
  highlight: string;
  accent: string;
};

const GlassContext = createContext<GlassContextValue>({
  enabled: false,
  target: null,
  tint: '#FFFFFF',
  highlight: '#FFFFFF',
  accent: '#E8B44C',
});

export const useGlass = (): GlassContextValue => useContext(GlassContext);

export const GlassProvider: React.FC<{
  enabled: boolean;
  target: GlassTarget | null;
  tint: string;
  highlight?: string;
  accent: string;
  children: React.ReactNode;
}> = ({ enabled, target, tint, highlight = '#FFFFFF', accent, children }) => (
  <GlassContext.Provider value={{ enabled, target, tint, highlight, accent }}>
    {children}
  </GlassContext.Provider>
);

// Декоративная подложка: её размывают BlurView внутри стеклянных панелей.
// Ничего интерактивного здесь нет, поэтому pointerEvents="none".
export const GlassBackdrop: React.FC<{
  target: GlassTarget;
  accent: string;
  style?: ViewStyle;
}> = ({ target, accent, style }) => (
  <BlurTargetView ref={target} style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
    {/* Тёплый сдвиг от акцента к фону. Раньше здесь был синий #0A1733 и
        фиолетовое пятно — из-за них стекло уходило в холодный неон. */}
    <LinearGradient
      colors={[C.bg, withAlpha(accent, 0.16), C.bg]}
      locations={[0, 0.45, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={StyleSheet.absoluteFill}
    />
    {/* Два мягких пятна одного тона с акцентом: после размытия дают глубину,
        но не превращают фон в радугу */}
    <View
      style={[
        styles.blob,
        { backgroundColor: withAlpha(accent, 0.15), width: 300, height: 300, top: -90, left: -70 },
      ]}
    />
    <View
      style={[
        styles.blob,
        { backgroundColor: withAlpha(accent, 0.045), width: 260, height: 260, bottom: 80, right: -80 },
      ]}
    />
    <View
      style={[
        styles.blob,
        { backgroundColor: withAlpha(accent, 0.07), width: 220, height: 220, top: '42%', left: '28%' },
      ]}
    />
  </BlurTargetView>
);

const styles = StyleSheet.create({
  blob: { position: 'absolute', borderRadius: 999 },
});
