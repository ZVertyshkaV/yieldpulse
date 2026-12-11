// Иконки — одна линия, один штрих, один размер.
//
// Почему не эмодзи и не шрифтовые глифы (■ ◎ ◔ ⚙): системный шрифт рисует их
// каждый по-своему, с разной оптической толщиной и разной посадочной площадкой,
// поэтому вкладки «пляшут» по вертикали. Здесь одна сетка 24×24, stroke 1.5,
// размер задаётся снаружи. Имена — как в lucide, чтобы было узнаваемо.
import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { C } from '../theme';

export type IconName =
  | 'wallet'
  | 'target'
  | 'chart'
  | 'settings'
  | 'chevron-right'
  | 'chevron-left'
  | 'check'
  | 'x'
  | 'eye'
  | 'eye-off'
  | 'refresh'
  | 'calendar'
  | 'plus'
  | 'minus'
  | 'search'
  | 'info'
  | 'alert'
  | 'lock'
  | 'external'
  | 'bitcoin';

type Props = {
  name: IconName;
  size?: number;
  color?: string;
  /** Толщина линии. По умолчанию 1.5 — как в lucide. */
  strokeWidth?: number;
};

// Каждый путь нарисован в сетке 24×24, начало координат сверху слева.
const ICONS: Record<IconName, React.ReactNode> = {
  wallet: (
    <>
      <Path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h13A2.5 2.5 0 0 1 21 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 15.5z" />
      <Path d="M3 10h18" />
      <Circle cx="16.5" cy="14.5" r="1.2" />
    </>
  ),
  target: (
    <>
      <Circle cx="12" cy="12" r="8" />
      <Circle cx="12" cy="12" r="4" />
      <Circle cx="12" cy="12" r="0.9" />
    </>
  ),
  chart: (
    <>
      <Path d="M4 4v16h16" />
      <Path d="M7.5 15.5l3.5-4 3 2.5 4.5-6" />
    </>
  ),
  settings: (
    <>
      <Path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z" />
      <Path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2a1.9 1.9 0 1 1-3.8 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3.4a1.9 1.9 0 1 1 0-3.8h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a1.9 1.9 0 1 1 2.7-2.7l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3.4a1.9 1.9 0 1 1 3.8 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.2a1.9 1.9 0 1 1 0 3.8h-.1a1.6 1.6 0 0 0-1.5 1z" />
    </>
  ),
  'chevron-right': <Path d="M9 5l7 7-7 7" />,
  'chevron-left': <Path d="M15 5l-7 7 7 7" />,
  check: <Path d="M4.5 12.5l5 5 10-11" />,
  x: (
    <>
      <Line x1="6" y1="6" x2="18" y2="18" />
      <Line x1="18" y1="6" x2="6" y2="18" />
    </>
  ),
  eye: (
    <>
      <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <Circle cx="12" cy="12" r="3" />
    </>
  ),
  'eye-off': (
    <>
      <Path d="M2.5 12S6 5.5 12 5.5c1.6 0 3 .5 4.2 1.2" />
      <Path d="M21.5 12S18 18.5 12 18.5c-1.6 0-3-.5-4.2-1.2" />
      <Line x1="4" y1="20" x2="20" y2="4" />
    </>
  ),
  refresh: (
    <>
      <Path d="M20 11a8 8 0 0 0-13.7-5.3L3 9" />
      <Path d="M4 13a8 8 0 0 0 13.7 5.3L21 15" />
      <Path d="M3 4v5h5" />
      <Path d="M21 20v-5h-5" />
    </>
  ),
  calendar: (
    <>
      <Rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
      <Path d="M3.5 10h17" />
      <Path d="M8 3v4" />
      <Path d="M16 3v4" />
    </>
  ),
  plus: (
    <>
      <Line x1="12" y1="5" x2="12" y2="19" />
      <Line x1="5" y1="12" x2="19" y2="12" />
    </>
  ),
  minus: <Line x1="5" y1="12" x2="19" y2="12" />,
  search: (
    <>
      <Circle cx="10.5" cy="10.5" r="6.5" />
      <Line x1="15.5" y1="15.5" x2="20" y2="20" />
    </>
  ),
  info: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Line x1="12" y1="11" x2="12" y2="16" />
      <Circle cx="12" cy="8" r="0.9" />
    </>
  ),
  alert: (
    <>
      <Path d="M12 4.5l8.5 15h-17z" />
      <Line x1="12" y1="10" x2="12" y2="14" />
      <Circle cx="12" cy="16.6" r="0.9" />
    </>
  ),
  lock: (
    <>
      <Rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <Path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  external: (
    <>
      <Path d="M13 4.5h6.5V11" />
      <Path d="M19.5 4.5L11 13" />
      <Path d="M18 14.5v4a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
    </>
  ),
  bitcoin: (
    <>
      <Path d="M9.5 4.5v15" />
      <Path d="M14 4.5v15" />
      <Path d="M9.5 6h4a2.5 2.5 0 0 1 0 5h-4" />
      <Path d="M9.5 11h5a2.5 2.5 0 0 1 0 5h-5" />
    </>
  ),
};

export const Icon: React.FC<Props> = ({ name, size = 20, color = C.dim, strokeWidth = 1.5 }) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {ICONS[name]}
  </Svg>
);