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

  const [step, setStep] = useState<Step>('lang');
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
    if (step === 'welcome') setStep('lang');
    else if (step === 'legal') setStep('welcome');
    else if (step === 'token') setStep('legal');
    else if (step === 'pin') setStep('token');
  };

  // Токен проверяем до перехода к PIN, чтобы не заставлять вводить код впустую
  const submitToken = async () => {
    const v = token.trim();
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
      setError(lang === 'ru' ? 'PIN не совпал' : 'PIN does not match');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onDone({ lang, token: demo ? '' : token.trim(), pin });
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

        {/* Шаг 2: приветствие */}
        {step === 'welcome' && (
          <>
            <Text style={{ color: C.text, fontSize: 30, fontWeight: '600', lineHeight: 37, marginTop: 8 }}>
              {tr('welcomeTitle')}
            </Text>
            <Text style={{ color: C.dim, fontSize: 14, lineHeight: 21, marginTop: 12 }}>
              {tr('welcomeText')}
            </Text>
            {[tr('welcomePoint1'), tr('welcomePoint2'), tr('welcomePoint3')].map((p) => (
              <View key={p} style={{ flexDirection: 'row', marginTop: 14, alignItems: 'flex-start' }}>
                <Text style={{ color: C.accent, fontSize: 15, fontWeight: '600', marginRight: 9, marginTop: 1 }}>✓</Text>
                <Text style={{ color: C.text, fontSize: 14, lineHeight: 21, flex: 1 }}>{p}</Text>
              </View>
            ))}
            {primary(tr('continue'), () => setStep('legal'))}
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
              {lang === 'ru' ? 'Код доступа' : 'Access code'}
            </Text>
            <Text style={{ color: C.dim, fontSize: 14, lineHeight: 21, marginTop: 10 }}>
              {lang === 'ru'
                ? `Придумайте код из ${PIN_LEN} цифр. Им шифруется токен: без кода файл настроек бесполезен. Дальше можно будет входить по отпечатку или лицу.`
                : `Choose a ${PIN_LEN}-digit code. It encrypts your token, so the settings file is useless without it. You can use fingerprint or face later.`}
            </Text>

            <Text style={[s.inputLabel, { marginTop: 20 }]}>{lang === 'ru' ? 'Код' : 'Code'}</Text>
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

            <Text style={[s.inputLabel, { marginTop: 14 }]}>{lang === 'ru' ? 'Повторите' : 'Repeat'}</Text>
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
