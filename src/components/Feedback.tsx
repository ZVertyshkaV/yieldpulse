
// Карточка «Вам нравится приложение?»: оценка звёздами 1–5 и быстрые комментарии.
// Отзыв хранится только на устройстве (AsyncStorage), никуда не отправляется —
// разработчик видит его, только когда пользователь присылает его сам.
import React, { useEffect, useState } from 'react';
import {
  Text,
  View,
} from 'react-native';
import { MotionPressable } from './Motion';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { s } from '../styles';
import { dateTime } from '../utils/format';

const KEY = 'review:v1';
// Не даём выбрать больше четырёх комментариев — отзыв остаётся компактным
const MAX_TAGS = 4;

// Быстрые комментарии для высоких оценок (4–5)
const GOOD_TAGS = [
  'Красивый дизайн',
  'Удобно',
  'Полезная аналитика',
  'Нравится календарь выплат',
  'Нравится крипта',
  'Быстро работает',
  'Хорошие прогнозы',
  'Всё в одном месте',
];

// Быстрые комментарии для низких оценок (1–3)
const BAD_TAGS = [
  'Не хватает функций',
  'Что-то не работает',
  'Сложно разобраться',
  'Медленно обновляется',
  'Не нравятся графики',
  'Мало монет в крипте',
  'Странно считает дивиденды',
  'Нужны другие темы',
];

type Review = { stars: number; tags: string[]; at: number };

const Stars = ({ value, onPick }: { value: number; onPick?: (n: number) => void }) => (
  <View style={s.starRow}>
    {[1, 2, 3, 4, 5].map((n) => {
      const on = n <= value;
      const inner = (
        <Text style={[s.star, on && s.starOn]}>★</Text>
      );
      return onPick ? (
        <MotionPressable key={n} onPress={() => onPick(n)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Оценка ${n} из 5`}>
          {inner}
        </MotionPressable>
      ) : (
        <View key={n}>{inner}</View>
      );
    })}
  </View>
);

export const FeedbackCard: React.FC = () => {
  const [stars, setStars] = useState(0); // выбранная оценка, 0 — не выбрана
  const [tags, setTags] = useState<string[]>([]);
  const [saved, setSaved] = useState<Review | null>(null); // уже отправленный отзыв
  const [editing, setEditing] = useState(false);

  // Читаем прошлый отзыв при открытии
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        try {
          const r = JSON.parse(raw) as Review;
          if (r && typeof r.stars === 'number' && r.stars >= 1 && r.stars <= 5) setSaved(r);
        } catch {
          // повреждённая запись — просто показываем пустую форму
        }
      })
      .catch(() => {});
  }, []);

  // Смена оценки сбрасывает комментарии: наборы для 1–3 и 4–5 разные
  const pick = (n: number) => {
    setStars(n);
    setTags([]);
  };

  const toggleTag = (t: string) =>
    setTags((cur) =>
      cur.includes(t) ? cur.filter((x) => x !== t) : cur.length >= MAX_TAGS ? cur : [...cur, t],
    );

  const submit = async () => {
    if (stars < 1) return;
    const r: Review = { stars, tags, at: Date.now() };
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(r));
    } catch {
      // хранилище недоступно — отзыв всё равно покажем до перезапуска
    }
    setSaved(r);
    setEditing(false);
  };

  const startEdit = () => {
    if (!saved) return;
    setStars(saved.stars);
    setTags(saved.tags);
    setEditing(true);
  };

  // Если отзыв уже отправлен и мы не редактируем — показываем «спасибо»
  if (saved && !editing) {
    return (
      <View style={s.card}>
        <Text style={s.inputLabel}>Спасибо за отзыв! 💙</Text>
        <Stars value={saved.stars} />
        {saved.tags.length > 0 && (
          <View style={s.periodRowWrap}>
            {saved.tags.map((t) => (
              <View key={t} style={[s.periodBtn, s.periodBtnActive]}>
                <Text style={[s.periodText, s.periodTextActive]}>{t}</Text>
              </View>
            ))}
          </View>
        )}
        <Text style={s.hint}>Сохранено {dateTime(saved.at)}</Text>
        <MotionPressable style={[s.btn, s.btnGhost]} onPress={startEdit}>
          <Text style={s.btnGhostText}>Изменить отзыв</Text>
        </MotionPressable>
      </View>
    );
  }

  const tagPool = stars >= 4 ? GOOD_TAGS : BAD_TAGS;

  return (
    <View style={s.card}>
      <Text style={s.inputLabel}>Вам нравится приложение?</Text>
      <Stars value={stars} onPick={pick} />
      {stars === 0 ? (
        <Text style={s.hint}>Нажмите на звёзды: от 1 до 5.</Text>
      ) : (
        <>
          <Text style={s.inputLabel}>{stars >= 4 ? 'Что нравится?' : 'Что не нравится?'}</Text>
          <View style={s.periodRowWrap}>
            {tagPool.map((t) => {
              const on = tags.includes(t);
              return (
                <MotionPressable
                  key={t}
                  onPress={() => toggleTag(t)}
                  style={[s.periodBtn, on && s.periodBtnActive]}
                  accessibilityRole="button"
                >
                  <Text style={[s.periodText, on && s.periodTextActive]}>{t}</Text>
                </MotionPressable>
              );
            })}
          </View>
          <Text style={s.hint}>
            Можно выбрать до {MAX_TAGS} вариантов или пропустить. Отзыв сохраняется в приложении и
            никуда не отправляется.
          </Text>
          <MotionPressable style={[s.btn, s.btnPrimary]} onPress={() => void submit()}>
            <Text style={s.btnPrimaryText}>Сохранить отзыв</Text>
          </MotionPressable>
        </>
      )}
    </View>
  );
};
