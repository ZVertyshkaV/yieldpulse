// Онбординг первого запуска: язык → приветствие → соглашение → токен → PIN.
//
// Показывается один раз. Флаг «пройден» лежит в настройках (Prefs.onboarded),
// поэтому после обновления приложения его не заставит проходить заново.

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { C } from '../theme';
import { s } from '../styles';
import { type Lang, LANG_NAMES, LANGS, t } from '../i18n';
import { LegalModal } from '../components/Dialog';
import { PRIVACY_TEXT, PRIVACY_TITLE, TERMS_TEXT, TERMS_TITLE } from '../legal';
import { normalizeToken } from '../api/client';

export type OnboardingResult = {
  lang: Lang;
  /** Пустая строка — пользователь выбрал демо-режим */
  token: string;
  pin: string;
};

type Step = 'welcome' | 'lang' | 'legal' | 'token' | 'pin';

type Props = {
  /** Проверить токен у API: true — принят */
  onCheckToken: (token: string) => Promise<boolean>;
  onDone: (r: OnboardingResult) => Promise<void>;
};

const PIN_LEN = 6;

export const OnboardingScreen: React.FC<Props> = ({ onCheckToken, onDone }) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [step, setStep] = useState<Step>('welcome');
  const [lang, setLang] = useState<Lang>('ru');
  const [accepted, setAccepted] = useState(false);
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null);
  const [token, setToken] = useState('');
  const [demo, setDemo] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const tr = (k: Parameters<typeof t>[1]) => t(lang, k);

  const back = () => {
    setError('');
    if (step === 'lang') return;
    if (step === 'welcome') return;
    else if (step === 'legal') setStep('welcome');
    else if (step === 'token') setStep('legal');
    else if (step === 'pin') setStep('token');
  };

  // Токен проверяем до перехода к PIN, чтобы не заставлять вводить код впустую
  const submitToken = async () => {
    const v = normalizeToken(token);
    if (!v) {
      setError(tr('tokenEmpty'));
      return;
    }
    setChecking(true);
    setError('');
    try {
      const ok = await onCheckToken(v);
      if (ok) setStep('pin');
      else setError(tr('errToken'));
    } catch {
      setError(tr('errNetwork'));
    } finally {
      setChecking(false);
    }
  };

  const finish = async () => {
    if (pin.length !== PIN_LEN) {
      setError(`PIN — ${PIN_LEN} цифр`);
      return;
    }
    if (pin !== pin2) {
      setError(true ? 'PIN не совпал' : 'PIN does not match');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onDone({ lang, token: demo ? '' : normalizeToken(token), pin });
    } catch {
      setError(tr('errUnknown'));
      setSaving(false);
    }
  };

  const primary = (label: string, onPress: () => void, disabled = false) => (
    <Pressable
      onPress={disabled ? undefined : onPress}
      style={[s.btn, s.btnPrimary, disabled && s.btnDisabled, { marginTop: 18 }]}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      <Text style={s.btnPrimaryText}>{label}</Text>
    </Pressable>
  );

  const ghost = (label: string, onPress: () => void) => (
    <Pressable onPress={onPress} style={[s.btn, s.btnGhost]} accessibilityRole="button">
      <Text style={s.btnGhostText}>{label}</Text>
    </Pressable>
  );

  const dots = (
    <View style={{ flexDirection: 'row', gap: 6, marginBottom: 18 }}>
      {(['lang', 'welcome', 'legal', 'token', 'pin'] as Step[]).map((x) => (
        <View
          key={x}
          style={{
            height: 3,
            flex: 1,
            borderRadius: 2,
            backgroundColor: x === step ? C.accent : C.line,
          }}
        />
      ))}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 16 }}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 28 }}
        keyboardShouldPersistTaps="handled"
      >
        {dots}

        {/* Шаг 1: язык */}
        {step === 'lang' && (
          <>
            <Text style={{ color: C.text, fontSize: 26, fontWeight: '600', marginTop: 8 }}>
              {tr('langTitle')}
            </Text>
            <Text style={{ color: C.dim, fontSize: 14, lineHeight: 21, marginTop: 10 }}>
              {tr('langText')}
            </Text>
            {LANGS.map((l) => (
              <Pressable
                key={l.id}
                onPress={() => setLang(l.id)}
                style={[
                  s.card,
                  { marginTop: 12, flexDirection: 'row', alignItems: 'center', borderColor: lang === l.id ? C.accent : C.line },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ checked: lang === l.id }}
              >
                <Text style={{ color: C.text, fontSize: 16, fontWeight: '500', flex: 1 }}>{l.native}</Text>
                {lang === l.id && <Text style={{ color: C.accent, fontSize: 18, fontWeight: '600' }}>✓</Text>}
              </Pressable>
            ))}
            {primary(tr('continue'), () => setStep('welcome'))}
          </>
        )}

        {/* Шаг 2: приветствие — фирменный тёмно-зелёный и золотой стиль */}
        {step === 'welcome' && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 22 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: '#1C2A20', borderWidth: 1, borderColor: '#35452C', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                  <Text style={{ color: '#E8C875', fontSize: 25, fontWeight: '800' }}>Y</Text>
                </View>
                <View>
                  <Text style={{ color: '#F3F4EF', fontSize: 17, fontWeight: '800', letterSpacing: 1.2 }}>TRUE YIELDI</Text>
                  <Text style={{ color: '#A8B5AA', fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginTop: 3 }}>УПРАВЛЯЙТЕ КАПИТАЛОМ</Text>
                </View>
              </View>
              <View style={{ backgroundColor: '#14231C', borderWidth: 1, borderColor: '#2A3A30', borderRadius: 13, paddingHorizontal: 13, paddingVertical: 9 }}>
                <Text style={{ color: '#D9E1D8', fontSize: 12, fontWeight: '700' }}>RU · EN</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 7, marginBottom: 28 }}>
              {[0, 1, 2, 3].map((n) => (
                <View key={n} style={{ flex: 1 }}>
                  <View style={{ height: 4, borderRadius: 3, backgroundColor: n === 0 ? '#E8C875' : '#1D2A24' }} />
                  <Text style={{ color: n === 0 ? '#E8C875' : '#7F8D83', fontSize: 10, fontWeight: n === 0 ? '700' : '500', marginTop: 6 }}>
                    {['Старт', 'Условия', 'Портфель', 'Защита'][n]}
                  </Text>
                </View>
              ))}
            </View>

            <View style={{ backgroundColor: '#10251C', borderRadius: 27, borderWidth: 1, borderColor: '#2A4033', padding: 22, overflow: 'hidden' }}>
              <View style={{ position: 'absolute', width: 190, height: 190, borderRadius: 95, borderWidth: 1, borderColor: 'rgba(232,200,117,0.15)', top: -88, right: -58 }} />
              <View style={{ position: 'absolute', width: 140, height: 140, borderRadius: 70, borderWidth: 1, borderColor: 'rgba(232,200,117,0.10)', top: -58, right: -33 }} />
              <View style={{ alignSelf: 'flex-start', backgroundColor: 'rgba(232,200,117,0.13)', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 30 }}>
                <Text style={{ color: '#E8C875', fontSize: 11, fontWeight: '800', letterSpacing: 1.1 }}>YIELDI · 3.0</Text>
              </View>
              <Text style={{ color: '#C4D0C6', fontSize: 12, fontWeight: '800', letterSpacing: 1.3, marginBottom: 12 }}>УПРАВЛЯЙТЕ КАПИТАЛОМ</Text>
              <Text style={{ color: '#F3F4EF', fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.8 }}>
                {tr('welcomeTitle')}
              </Text>
              <Text style={{ color: '#B3C1B6', fontSize: 15, lineHeight: 23, marginTop: 16 }}>
                {tr('welcomeText')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 24 }}>
                {[tr('welcomePoint1'), tr('welcomePoint2'), tr('welcomePoint3')].map((p) => (
                  <View key={p} style={{ borderWidth: 1, borderColor: '#385044', backgroundColor: 'rgba(255,255,255,0.035)', borderRadius: 22, paddingHorizontal: 11, paddingVertical: 8 }}>
                    <Text style={{ color: '#DCE5DC', fontSize: 11, fontWeight: '600' }}>{p}</Text>
                  </View>
                ))}
              </View>
            </View>

            <Text style={{ color: '#F0F2EC', fontSize: 20, fontWeight: '800', marginTop: 28, marginBottom: 8 }}>
              Всё важное — в одном месте
            </Text>
            {[tr('welcomePoint1'), tr('welcomePoint2'), tr('welcomePoint3')].map((p, i) => (
              <View key={p} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: i === 2 ? 0 : 1, borderBottomColor: '#1D2A24' }}>
                <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: '#202B1D', alignItems: 'center', justifyContent: 'center', marginRight: 13 }}>
                  <Text style={{ color: '#E8C875', fontSize: 14, fontWeight: '800' }}>{i + 1}</Text>
                </View>
                <Text style={{ color: '#DCE4DC', fontSize: 14, lineHeight: 20, fontWeight: '600', flex: 1 }}>{p}</Text>
              </View>
            ))}
            <Pressable
              onPress={() => setStep('legal')}
              style={{ minHeight: 56, backgroundColor: '#E8C875', borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 18 }}
              accessibilityRole="button"
            >
              <Text style={{ color: '#172016', fontSize: 17, fontWeight: '800' }}>{tr('continue')}</Text>
            </Pressable>
            {ghost(tr('back'), back)}
          </>
        )}

        {/* Шаг 3: соглашение */}
        {step === 'legal' && (
          <>
            <Text style={{ color: C.text, fontSize: 26, fontWeight: '600', marginTop: 8 }}>
              {tr('legalTitle')}
            </Text>
            <Text style={{ color: C.dim, fontSize: 14, lineHeight: 21, marginTop: 10 }}>
              {tr('legalText')}
            </Text>

            <Pressable style={[s.card, { marginTop: 14 }]} onPress={() => setLegal('terms')} accessibilityRole="button">
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ color: C.text, fontSize: 15, flex: 1, fontWeight: '500' }}>{tr('legalTerms')}</Text>
                <Text style={{ color: C.accent, fontSize: 13 }}>›</Text>
              </View>
            </Pressable>
            <Pressable style={[s.card, { marginTop: 8 }]} onPress={() => setLegal('privacy')} accessibilityRole="button">
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ color: C.text, fontSize: 15, flex: 1, fontWeight: '500' }}>{tr('legalPrivacy')}</Text>
                <Text style={{ color: C.accent, fontSize: 13 }}>›</Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => setAccepted((v) => !v)}
              style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18, minHeight: 44 }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: accepted }}
            >
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  borderWidth: 2,
                  borderColor: accepted ? C.accent : C.dim,
                  backgroundColor: accepted ? C.accent : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 12,
                }}
              >
                {accepted && <Text style={{ color: C.onAccent, fontSize: 15, fontWeight: '700' }}>✓</Text>}
              </View>
              <Text style={{ color: C.text, fontSize: 14, flex: 1 }}>{tr('legalRead')}</Text>
            </Pressable>

            {primary(tr('continue'), () => setStep('token'), !accepted)}
            {!accepted && (
              <Text style={{ color: C.dim, fontSize: 12, marginTop: 8, textAlign: 'center' }}>
                {tr('legalMustAccept')}
              </Text>
            )}
            {ghost(tr('back'), back)}
          </>
        )}

        {/* Шаг 4: токен */}
        {step === 'token' && (
          <>
            <Text style={{ color: C.text, fontSize: 26, fontWeight: '600', marginTop: 8 }}>
              {tr('tokenTitle')}
            </Text>
            <Text style={{ color: C.dim, fontSize: 14, lineHeight: 21, marginTop: 10 }}>
              {tr('tokenText')}
            </Text>

            <Text style={[s.inputLabel, { marginTop: 20 }]}>{tr('tokenLabel')}</Text>
            <TextInput
              value={token}
              onChangeText={(v) => {
                setToken(v);
                setError('');
                setDemo(false);
              }}
              placeholder={tr('tokenPlaceholder')}
              placeholderTextColor={C.dim}
              autoCapitalize="none"
              autoCorrect={false}
              style={[s.input, { marginTop: 8, width: Math.max(width - 40, 200) }]}
            />

            <Pressable onPress={() => setHelpOpen((v) => !v)} hitSlop={8} style={{ marginTop: 12 }}>
              <Text style={{ color: C.accent, fontSize: 13, fontWeight: '500' }}>
                {tr('tokenHowTo')} {helpOpen ? '▲' : '▼'}
              </Text>
            </Pressable>
            {helpOpen && (
              <View style={[s.card, { marginTop: 10 }]}>
                <Text style={{ color: C.text, fontSize: 13, lineHeight: 20 }}>{tr('tokenHelpText')}</Text>
              </View>
            )}

            {error !== '' && (
              <Text style={{ color: C.red, fontSize: 13, marginTop: 12 }}>{error}</Text>
            )}

            <Pressable
              onPress={checking ? undefined : submitToken}
              style={[s.btn, s.btnPrimary, { marginTop: 18 }, checking && s.btnDisabled]}
              accessibilityRole="button"
            >
              {checking ? (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <ActivityIndicator color={C.onAccent} />
                  <Text style={[s.btnPrimaryText, { marginLeft: 10 }]}>{tr('tokenChecking')}</Text>
                </View>
              ) : (
                <Text style={s.btnPrimaryText}>{tr('tokenCheck')}</Text>
              )}
            </Pressable>

            {ghost(tr('tokenDemo'), () => setStep('pin'))}
            <Text style={{ color: C.dim, fontSize: 12, marginTop: 6, textAlign: 'center' }}>
              {tr('tokenDemoHint')}
            </Text>
            {ghost(tr('back'), back)}
          </>
        )}

        {/* Шаг 5: PIN */}
        {step === 'pin' && (
          <>
            <Text style={{ color: C.text, fontSize: 26, fontWeight: '600', marginTop: 8 }}>
              {true ? 'Код доступа' : 'Access code'}
            </Text>
            <Text style={{ color: C.dim, fontSize: 14, lineHeight: 21, marginTop: 10 }}>
              {`Придумайте код из ${PIN_LEN} цифр. Им шифруется токен: без кода файл настроек бесполезен.`}
            </Text>

            <Text style={[s.inputLabel, { marginTop: 20 }]}>{true ? 'Код' : 'Code'}</Text>
            <TextInput
              value={pin}
              onChangeText={(v) => {
                setPin(v.replace(/\D/g, '').slice(0, PIN_LEN));
                setError('');
              }}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={PIN_LEN}
              style={[s.input, { marginTop: 8 }]}
            />

            <Text style={[s.inputLabel, { marginTop: 14 }]}>{true ? 'Повторите' : 'Repeat'}</Text>
            <TextInput
              value={pin2}
              onChangeText={(v) => {
                setPin2(v.replace(/\D/g, '').slice(0, PIN_LEN));
                setError('');
              }}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={PIN_LEN}
              style={[s.input, { marginTop: 8 }]}
            />

            {error !== '' && <Text style={{ color: C.red, fontSize: 13, marginTop: 12 }}>{error}</Text>}

            <Pressable
              onPress={saving ? undefined : finish}
              style={[s.btn, s.btnPrimary, { marginTop: 18 }, saving && s.btnDisabled]}
              accessibilityRole="button"
            >
              {saving ? (
                <ActivityIndicator color={C.onAccent} />
              ) : (
                <Text style={s.btnPrimaryText}>{tr('continue')}</Text>
              )}
            </Pressable>
            {ghost(tr('back'), back)}
          </>
        )}

        <Text style={[s.footer, { marginTop: 26 }]}>{tr('disclaimerShort')}</Text>
      </ScrollView>

      <LegalModal
        visible={legal !== null}
        title={legal === 'privacy' ? PRIVACY_TITLE : TERMS_TITLE}
        paragraphs={legal === 'privacy' ? PRIVACY_TEXT : TERMS_TEXT}
        onClose={() => setLegal(null)}
      />
    </View>
  );
};

// Ссылка на страницу документов — на случай, если нужно открыть в браузере
export const DOCS_URL = 'https://zvertyshkav.github.io/trueyieldi-releases/';
export const openDocs = () => Linking.openURL(DOCS_URL);

export { LANG_NAMES };
