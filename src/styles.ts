
// Общие стили приложения
import { StyleSheet } from 'react-native';

import { C, buildPalette } from './theme';

const build = () => StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: C.dim, marginTop: 14, fontSize: 14 },

  topSafe: { backgroundColor: C.bg },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 13,
    paddingBottom: 13,
  },
  logoMark: { width: 4, height: 27, borderRadius: 4, backgroundColor: C.accent, marginRight: 9 },
  logo: { color: C.text, fontSize: 19, fontWeight: '700', letterSpacing: -0.45 },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  // Статус — обычный текст в нижнем регистре: капслок с разрядкой читается как оговорка
  statusText: { color: C.dim, fontSize: 12 },

  errorBar: {
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: 'rgba(246,70,93,0.12)',
    borderRadius: 10,
    padding: 10,
  },
  errorText: { color: C.red, fontSize: 12, lineHeight: 17 },

  page: { paddingHorizontal: 18, paddingBottom: 32 },
  label: { color: C.dim, fontSize: 13, marginTop: 4 },
  // Крупное число: разрядка -0.8 допустима только на размере 34px, где текст
  // читается как дисплейный. Всё, что меньше 16px, идёт с нулевой разрядкой.
  bigValue: { color: C.text, fontSize: 40, fontWeight: '700', letterSpacing: -1.25, marginTop: 3 },
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 16 },
  heroProfit: { fontSize: 14, fontWeight: '600', marginLeft: 10, flexShrink: 1 },

  chartCard: {
    backgroundColor: C.card,
    borderRadius: 26,
    padding: 19,
    borderWidth: 1,
    borderColor: C.line,
  },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  axisText: { color: C.dim, fontSize: 11 },
  periodRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, gap: 8 },
  // Минимальная высота 44 — комфортное касание пальцем (рекомендация RuStore/Apple HIG).
  periodBtn: {
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 13,
    backgroundColor: C.card2,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Активная кнопка — залита акцентом, текст контрастный (onAccent)
  periodBtnActive: { backgroundColor: C.accent, borderColor: C.accent },
  periodText: { color: C.dim, fontSize: 13, fontWeight: '600' },
  periodTextActive: { color: C.onAccent },
  // Ряд периодов: все кнопки одинаковой ширины и в одну строку
  periodRowEq: { flexDirection: 'row', gap: 6, marginTop: 12 },
  // Ряд с переносом на новые строки (много коротких кнопок, например годы цели)
  periodRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  periodEq: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    paddingVertical: 11,
    paddingHorizontal: 2,
    borderRadius: 14,
    backgroundColor: C.card2,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Кнопка в переносящемся ряду: треть ширины, растягивается до ровной строки
  periodThird: {
    flex: 1,
    minWidth: '30.5%',
    minHeight: 46,
    paddingVertical: 11,
    paddingHorizontal: 4,
    borderRadius: 14,
    backgroundColor: C.card2,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Оценка приложения: ряд звёзд 1–5
  starRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  star: { fontSize: 34, lineHeight: 40, color: C.dim },
  starOn: { color: C.accent },

  sectionHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 28,
    marginBottom: 14,
  },
  sectionTitle: { color: C.text, fontSize: 16, fontWeight: '500', marginTop: 6, marginBottom: 10 },
  sectionSub: { color: C.dim, fontSize: 12, marginBottom: 10 },

  card: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: C.line,
  },

  row: { width: '100%' },
  rowTop: { flexDirection: 'row', alignItems: 'center' },
  tickerBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.card2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickerText: { color: C.accent, fontSize: 11, fontWeight: '600' },
  rowMiddle: { flex: 1, marginLeft: 12, marginRight: 8 },
  rowRight: { alignItems: 'flex-end', maxWidth: '44%' },
  rowName: { color: C.text, fontSize: 14.5, fontWeight: '600' },
  rowSub: { color: C.dim, fontSize: 11.5, marginTop: 2 },
  rowValue: { color: C.text, fontSize: 14.5, fontWeight: '500' },
  rowDelta: { fontSize: 11.5, marginTop: 2, fontWeight: '600' },
  shareTrack: {
    height: 3,
    backgroundColor: C.card2,
    borderRadius: 2,
    marginTop: 12,
    overflow: 'hidden',
  },
  shareFill: { height: 3, borderRadius: 2 },
  // Подпись доли справа от полоски
  shareLabel: { color: C.dim, fontSize: 10.5, marginTop: 4, alignSelf: 'flex-end' },

  // Поиск и быстрые фильтры над списком позиций
  searchInput: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: C.text,
    fontSize: 14,
    marginBottom: 10,
  },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  chipBtn: {
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipBtnActive: { backgroundColor: C.accentSoft, borderColor: C.accent },
  chipText: { color: C.dim, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: C.accent },

  // Доля позиции в портфеле (правый край строки позиции)
  shareCaption: { color: C.grey, fontSize: 10, marginTop: 2 },

  empty: { padding: 34, alignItems: 'center' },
  emptyText: { color: C.dim, fontSize: 14 },
  emptyHint: { color: C.grey, fontSize: 12, marginTop: 6, textAlign: 'center' },
  emptyBtn: { marginTop: 16, alignSelf: 'stretch' },

  donutCard: { alignItems: 'center', paddingVertical: 20 },
  legend: { width: '100%', marginTop: 18 },
  legendRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5 },
  dot: { width: 9, height: 9, borderRadius: 5, marginRight: 9 },
  legendLabel: { color: C.text, fontSize: 13, flex: 1, fontWeight: '600' },
  legendValue: { color: C.dim, fontSize: 12 },

  statRow: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1 },
  statLabel: { color: C.dim, fontSize: 12, marginBottom: 6 },
  statValue: { color: C.text, fontSize: 19, fontWeight: '600' },
  statHint: { color: C.dim, fontSize: 13, fontWeight: '600' },

  bestRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bestName: { color: C.text, fontSize: 14, flex: 1, fontWeight: '600', marginRight: 8 },
  bestPct: { fontSize: 15, fontWeight: '600' },

  demoBanner: { backgroundColor: C.accentSoft, borderRadius: 10, padding: 9, marginBottom: 14 },
  demoText: { color: C.accent, fontSize: 12, fontWeight: '600' },

  hint: { color: C.dim, fontSize: 12.5, lineHeight: 18, marginBottom: 12 },
  // Пользовательская дата цели: заметный бейдж, а не строчка среди второстепенного текста
  goalDateBadge: {
    marginTop: 14,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: C.accentSoft,
    borderColor: C.accent,
  },
  goalDateBadgeIcon: { fontSize: 18, fontWeight: '600' },
  goalDateBadgeLabel: {
    color: C.dim,
    fontSize: 11,
    fontWeight: '400',
  },
  goalDateBadgeValue: { color: C.text, fontSize: 17, fontWeight: '600', marginTop: 1 },
  goalDateBadgePhrase: { color: C.accent, fontSize: 12, fontWeight: '500', textAlign: 'right', maxWidth: '34%' },
  goalDateEmpty: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.line,
  },
  goalDateEmptyText: { color: C.dim, fontSize: 12.5 },
  goalDatePresetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },

  inputHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  inputLabel: { color: C.dim, fontSize: 12 },

  // Готовые темы: сетка плиток с цветной точкой
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card2,
  },
  presetDot: { width: 12, height: 12, borderRadius: 6 },
  presetLabel: { color: C.text, fontSize: 13, fontWeight: '600' },

  // Оформление: темы слева лентой, цвета справа кружками
  themeBar: { marginHorizontal: -16 },
  themeRow: { paddingHorizontal: 16, gap: 8 },
  themeChip: {
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card2,
  },
  themeChipText: { color: C.text, fontSize: 13, fontWeight: '600' },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatchWrap: {
    // Ровно 4 кружка в ряд
    width: '22%',
    aspectRatio: 1,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: { width: '72%', aspectRatio: 1, borderRadius: 999 },
  // Плитки выбора фонового рисунка
  wallpaperTile: {
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card2,
  },
  wallpaperTileText: { color: C.text, fontSize: 12.5, fontWeight: '600' },

  // Таблица доходов по годам
  tableHead: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  tableHeadCell: { color: C.dim, fontSize: 11, fontWeight: '600' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  tableCell: { color: C.text, fontSize: 13, fontWeight: '600' },
  tableCellDim: { color: C.dim, fontSize: 13 },
  tableKind: { color: C.dim, fontSize: 10, marginTop: 1 },
  eye: { color: C.accent, fontSize: 12, fontWeight: '600' },
  input: {
    minHeight: 48,
    backgroundColor: C.card2,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 12,
    color: C.text,
    fontSize: 15,
    borderWidth: 1,
    borderColor: C.line,
    marginBottom: 12,
  },

  btn: { minHeight: 48, borderRadius: 12, paddingVertical: 13, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  btnPrimary: { backgroundColor: C.accent },
  btnPrimaryText: { color: C.onAccent, fontSize: 15, fontWeight: '600' },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.line },
  btnGhostText: { color: C.text, fontSize: 14, fontWeight: '600' },
  btnDisabled: { opacity: 0.45 },

  // Ключ и значение в строке не наезжают друг на друга: ключ занимает место,
  // но может сжиматься, значение не переносится и прижимается вправо.
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, gap: 12 },
  infoKey: { color: C.dim, fontSize: 13, flex: 1, flexShrink: 1 },
  infoVal: { color: C.text, fontSize: 13, fontWeight: '600', flexShrink: 0, textAlign: 'right' },

  footer: { color: C.dim, fontSize: 11, lineHeight: 16, marginTop: 14 },

  // Обновление приложения: ошибка, прогресс, пояснение
  description: { color: C.red, fontSize: 12, lineHeight: 17, marginBottom: 8 },
  progressTrack: {
    height: 4,
    backgroundColor: C.card2,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: { height: 4, backgroundColor: C.accent, borderRadius: 2 },
  updateFootnote: {
    color: C.dim,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
    textAlign: 'center',
  },

  tabSafe: { backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line },
  // Ряд из четырёх равных колонок: flex:1 у каждого пункта делит ширину поровну,
  // поэтому подписи не съезжают относительно своих иконок.
  tabBar: { flexDirection: 'row', paddingTop: 8, paddingBottom: 6, alignItems: 'stretch' },
  // Кнопка нижней навигации должна быть не меньше 44×44 в высоту.
  // Одинаковый зазор «иконка → подпись» у всех вкладок и строгая вертикальная ось
  tabItem: { flex: 1, minHeight: 62, paddingVertical: 7, alignItems: 'center', justifyContent: 'center', gap: 5 },
  // Иконка в одной и той же коробке, чтобы разные глифы не меняли размер кнопки
  tabIcon: { width: 28, height: 24, lineHeight: 24, fontSize: 18, textAlign: 'center', textAlignVertical: 'center', color: C.dim },
  // Иконка вкладки: та же коробка 28×24, что и у глифа, чтобы ряд не сдвигался
  // Жёсткий квадратный бокс 24×24 под каждую иконку: глифы разной формы
  // (мишень круглее, шестерёнка крупнее) больше не меняют высоту пункта
  tabIconBox: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 11.5, color: C.dim, fontWeight: '600', textAlign: 'center' },
});

const base = build();

// Текущие стили. applyTheme переприсваивает s; экраны читают s.* при каждом рендере
export let s: typeof base = base;

const scaleFonts = (src: typeof base, k: number): typeof base => {
  if (k === 1) return src;
  const out: Record<string, unknown> = {};
  for (const [name, style] of Object.entries(src)) {
    const st = style as { fontSize?: number; lineHeight?: number };
    if (typeof st.fontSize === 'number') {
      // Масштабируем и lineHeight: иначе при крупном шрифте строки наезжают друг на друга
      out[name] =
        typeof st.lineHeight === 'number'
          ? { ...st, fontSize: st.fontSize * k, lineHeight: st.lineHeight * k }
          : { ...st, fontSize: st.fontSize * k };
    } else {
      out[name] = style;
    }
  }
  return out as typeof base;
};

// Применяет тему: тёмная/светлая, цвет акцента и масштаб текста
export const applyTheme = (dark: boolean, accent: string, textScale: number, glass = false): void => {
  Object.assign(C, buildPalette(dark, accent, glass));
  s = scaleFonts(build(), textScale);
};

// ============================================================================

// ==============================================================================

// ==============================================================================
