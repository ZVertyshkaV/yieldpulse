// True Yieldi 3.0 — redesigned first-run experience.
// Flow: welcome → legal → token (or demo) → optional access-code setup.

import React, { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MotionPressable, ScreenTransition } from '../components/Motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';
import { type Lang, t } from '../i18n';
import { LegalModal } from '../components/Dialog';
import { PRIVACY_TEXT, PRIVACY_TITLE, TERMS_TEXT, TERMS_TITLE } from '../legal';
import { normalizeToken } from '../api/client';

export type OnboardingResult = {
  lang: Lang;
  token: string;
  pin: string;
};

type Step = 'welcome' | 'legal' | 'token' | 'pin';
type Props = {
  onCheckToken: (token: string) => Promise<boolean>;
  onDone: (result: OnboardingResult) => Promise<void>;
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
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [pinSetup, setPinSetup] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const ru = lang === 'ru';
  const tr = (key: Parameters<typeof t>[1]) => t(lang, key);
  const copy = {
    brandLine: ru ? 'УПРАВЛЯЙТЕ КАПИТАЛОМ' : 'TAKE CONTROL OF YOUR CAPITAL',
    welcomeTitle: ru ? 'Ваш капитал.\nПод контролем.' : 'Your capital.\nIn control.',
    welcomeText: ru
      ? 'Портфель, доходность и будущие выплаты — в одном спокойном и понятном пространстве.'
      : 'Portfolio, performance and upcoming payouts — in one clear, focused place.',
    featurePortfolio: ru ? 'Портфель' : 'Portfolio',
    featureIncome: ru ? 'Доходность' : 'Performance',
    featurePayouts: ru ? 'Выплаты' : 'Payouts',
    continue: tr('continue'),
    legalTitle: ru ? 'Сначала важное' : 'A few important details',
    legalText: ru
      ? 'Ознакомьтесь с условиями и политикой конфиденциальности. Приложение не получает права совершать сделки.'
      : 'Review the terms and privacy policy. The app does not receive permission to place trades.',
    accepted: ru ? 'Я прочитал(а) и принимаю документы' : 'I have read and accept the documents',
    mustAccept: ru ? 'Подтвердите согласие, чтобы продолжить.' : 'Accept the documents to continue.',
    tokenTitle: ru ? 'Подключить портфель' : 'Connect a portfolio',
    tokenText: ru
      ? 'Вставьте read-only токен Т-Инвестиции. Он нужен только для чтения данных. Можно ничего не подключать и сначала попробовать демо.'
      : 'Paste a read-only T-Investments token. It is used only to read your data. You can skip connection and try the demo first.',
    tokenLabel: ru ? 'Токен доступа' : 'Access token',
    tokenPlaceholder: ru ? 'Вставьте токен…' : 'Paste your token…',
    checkToken: ru ? 'Проверить токен' : 'Validate token',
    checking: ru ? 'Проверяем подключение…' : 'Checking connection…',
    demoTitle: ru ? 'Сначала посмотреть демо' : 'Explore the demo first',
    demoText: ru
      ? 'Откроется пример портфеля с тестовыми данными. Токен и код доступа не нужны.'
      : 'Open a sample portfolio with fictional data. No token or access code required.',
    demoButton: ru ? 'Войти в демо без кода' : 'Enter demo without a code',
    tokenHint: ru ? 'Токен можно добавить позже в настройках.' : 'You can add a token later in Settings.',
    securityTitle: ru ? 'Защитить вход?' : 'Protect app access?',
    securityText: ru
      ? 'Код доступа необязателен. Без него приложение будет открываться сразу. Токен всё равно хранится в защищённом хранилище Android.'
      : 'An access code is optional. Without it, the app opens directly. Your token is still kept in Android secure storage.',
    noPin: ru ? 'Продолжить без кода' : 'Continue without a code',
    addPin: ru ? 'Добавить код доступа' : 'Add an access code',
    pinLabel: ru ? 'Новый код · 6 цифр' : 'New code · 6 digits',
    pinRepeat: ru ? 'Повторите код' : 'Repeat code',
    saveWithPin: ru ? 'Сохранить с кодом' : 'Save with code',
    skipPin: ru ? 'Не устанавливать код' : 'Skip access code',
    back: tr('back'),
    footer: ru
      ? 'Информация носит справочный характер и не является индивидуальной инвестиционной рекомендацией.'
      : 'Information is for reference only and is not individual investment advice.',
    genericError: ru ? 'Не удалось завершить настройку.' : 'Setup could not be completed.',
    pinLength: ru ? 'Код должен содержать 6 цифр.' : 'The code must contain 6 digits.',
    pinMismatch: ru ? 'Коды не совпадают.' : 'The codes do not match.',
  };

  const back = () => {
    setError('');
    if (step === 'legal') setStep('welcome');
    else if (step === 'token') setStep('legal');
    else if (step === 'pin') {
      setStep('token');
      setPinSetup(false);
    }
  };

  const submitToken = async () => {
    const value = normalizeToken(token);
    if (!value) {
      setError(tr('tokenEmpty'));
      return;
    }
    if (checking) return;
    setChecking(true);
    setError('');
    try {
      const valid = await onCheckToken(value);
      if (valid) {
        setToken(value);
        setStep('pin');
        setPinSetup(false);
      } else {
        setError(tr('errToken'));
      }
    } catch (e) {
      const detail = e instanceof Error ? e.message : tr('errNetwork');
      setError(tr('errNetwork') + ' ' + detail);
    } finally {
      setChecking(false);
    }
  };

  const finish = async (withPin: boolean, asDemo = false) => {
    if (saving) return;
    if (withPin) {
      if (pin.length !== PIN_LEN || pin2.length !== PIN_LEN) {
        setError(copy.pinLength);
        return;
      }
      if (pin !== pin2) {
        setError(copy.pinMismatch);
        return;
      }
    }
    const cleanToken = asDemo ? '' : normalizeToken(token);
    if (!asDemo && !cleanToken) {
      setError(tr('tokenEmpty'));
      setStep('token');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onDone({ lang, token: cleanToken, pin: withPin ? pin : '' });
    } catch (e) {
      const detail = e instanceof Error && e.message ? e.message : copy.genericError;
      setError(detail);
      setSaving(false);
    }
  };

  const button = (
    label: string,
    onPress: () => void,
    variant: 'primary' | 'secondary' = 'primary',
    disabled = false,
    loading = false,
  ) => (
    <MotionPressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      style={{
        minHeight: 54, borderRadius: 18, marginTop: 12, paddingHorizontal: 18, paddingVertical: 14,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: variant === 'primary' ? C.accent : C.card2,
        borderWidth: variant === 'primary' ? 0 : 1, borderColor: C.line,
        opacity: disabled ? 0.48 : 1,
      }}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? C.onAccent : C.text} />
      ) : (
        <Text style={{ color: variant === 'primary' ? C.onAccent : C.text, fontSize: 15, fontWeight: '700' }}>
          {label}
        </Text>
      )}
    </MotionPressable>
  );

  const stepIndex = ({ welcome: 0, legal: 1, token: 2, pin: 3 } as Record<Step, number>)[step];
  const steps = ru ? ['Старт', 'Условия', 'Портфель', 'Защита'] : ['Start', 'Terms', 'Portfolio', 'Security'];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 10 }}>
      <View style={{ paddingHorizontal: 22, paddingBottom: 10, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accentSoft, borderWidth: 1, borderColor: C.line, marginRight: 11 }}>
          <Text style={{ color: C.accent, fontSize: 22, fontWeight: '800' }}>Y</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontSize: 15, fontWeight: '800', letterSpacing: 1.5 }}>TRUE YIELDI</Text>
          <Text style={{ color: C.dim, fontSize: 9, fontWeight: '700', letterSpacing: 1.35, marginTop: 2 }}>{copy.brandLine}</Text>
        </View>
        <MotionPressable
          onPress={() => { setLang((current) => current === 'ru' ? 'en' : 'ru'); setError(''); }}
          style={{ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 13, borderWidth: 1, borderColor: C.line, backgroundColor: C.card }}
          accessibilityRole="button"
          accessibilityLabel={ru ? 'Switch language to English' : 'Переключить язык на русский'}
        >
          <Text style={{ color: C.text, fontSize: 12, fontWeight: '800' }}>{ru ? 'RU · EN' : 'EN · RU'}</Text>
        </MotionPressable>
      </View>

      <View style={{ flexDirection: 'row', paddingHorizontal: 22, gap: 6, marginBottom: 8 }}>
        {steps.map((label, index) => (
          <View key={label} style={{ flex: 1 }}>
            <View style={{ height: 4, borderRadius: 4, backgroundColor: index <= stepIndex ? C.accent : C.line }} />
            <Text style={{ color: index === stepIndex ? C.text : C.dim, fontSize: 9, marginTop: 5, fontWeight: '700' }}>
              {label}
            </Text>
          </View>
        ))}
      </View>

      <ScreenTransition key={step} duration={240}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: width < 380 ? 18 : 22, paddingTop: 8, paddingBottom: insets.bottom + 28 }}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          {step === 'welcome' && (
            <>
              <LinearGradient
                colors={['#1D3C30', '#12271F', '#0B1512']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ minHeight: 250, borderRadius: 28, padding: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(190,225,199,0.18)', justifyContent: 'space-between' }}
              >
                <View style={{ position: 'absolute', width: 190, height: 190, borderRadius: 95, borderWidth: 1, borderColor: 'rgba(232,199,122,0.18)', right: -34, top: -50 }} />
                <View style={{ position: 'absolute', width: 132, height: 132, borderRadius: 66, borderWidth: 1, borderColor: 'rgba(232,199,122,0.14)', right: -5, top: -20 }} />
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ backgroundColor: 'rgba(232,199,122,0.15)', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20 }}>
                    <Text style={{ color: '#E8C77A', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 }}>YIELDI · 3.0</Text>
                  </View>
                  <Text style={{ color: '#A8C6B3', fontSize: 11, fontWeight: '700' }}>● LIVE VIEW</Text>
                </View>
                <View style={{ marginTop: 30 }}>
                  <Text style={{ color: '#D5E6DA', fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 10 }}>{copy.brandLine}</Text>
                  <Text style={{ color: '#F3F7F1', fontSize: width < 380 ? 31 : 36, lineHeight: width < 380 ? 37 : 43, fontWeight: '800', letterSpacing: -1 }}>
                    {copy.welcomeTitle}
                  </Text>
                  <Text style={{ color: '#B9CDBF', fontSize: 14, lineHeight: 21, marginTop: 13, maxWidth: 340 }}>{copy.welcomeText}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 26, flexWrap: 'wrap' }}>
                  {[copy.featurePortfolio, copy.featureIncome, copy.featurePayouts].map((label) => (
                    <View key={label} style={{ borderWidth: 1, borderColor: 'rgba(190,225,199,0.18)', borderRadius: 30, paddingHorizontal: 11, paddingVertical: 7, backgroundColor: 'rgba(255,255,255,0.05)' }}>
                      <Text style={{ color: '#DCE9DF', fontSize: 11, fontWeight: '600' }}>{label}</Text>
                    </View>
                  ))}
                </View>
              </LinearGradient>

              <Text style={{ color: C.text, fontSize: 19, fontWeight: '800', marginTop: 24 }}>
                {ru ? 'Всё важное — в одном месте' : 'Everything that matters, in one place'}
              </Text>
              {[tr('welcomePoint1'), tr('welcomePoint2'), tr('welcomePoint3')].map((item, index) => (
                <View key={item} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line }}>
                  <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                    <Text style={{ color: C.accent, fontSize: 13, fontWeight: '800' }}>{index + 1}</Text>
                  </View>
                  <Text style={{ color: C.text, fontSize: 13, lineHeight: 19, flex: 1 }}>{item}</Text>
                </View>
              ))}
              {button(copy.continue, () => setStep('legal'))}
            </>
          )}

          {step === 'legal' && (
            <>
              <Text style={{ color: C.text, fontSize: 29, lineHeight: 35, fontWeight: '800', marginTop: 12 }}>{copy.legalTitle}</Text>
              <Text style={{ color: C.dim, fontSize: 14, lineHeight: 21, marginTop: 10 }}>{copy.legalText}</Text>
              {[
                { title: tr('legalTerms'), subtitle: ru ? 'Правила использования приложения' : 'Terms of service', type: 'terms' as const },
                { title: tr('legalPrivacy'), subtitle: ru ? 'Какие данные хранятся на устройстве' : 'How data is stored on your device', type: 'privacy' as const },
              ].map((item) => (
                <MotionPressable key={item.type} onPress={() => setLegal(item.type)} style={{ backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 17, marginTop: 13, flexDirection: 'row', alignItems: 'center' }} accessibilityRole="button">
                  <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginRight: 13 }}>
                    <Text style={{ color: C.accent, fontSize: 18, fontWeight: '800' }}>{item.type === 'terms' ? '§' : '⌑'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.text, fontSize: 14, fontWeight: '700' }}>{item.title}</Text>
                    <Text style={{ color: C.dim, fontSize: 11, marginTop: 4 }}>{item.subtitle}</Text>
                  </View>
                  <Text style={{ color: C.accent, fontSize: 24, marginLeft: 8 }}>›</Text>
                </MotionPressable>
              ))}
              <MotionPressable onPress={() => setAccepted((value) => !value)} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 21, minHeight: 50, paddingHorizontal: 2 }} accessibilityRole="checkbox" accessibilityState={{ checked: accepted }}>
                <View style={{ width: 25, height: 25, borderRadius: 8, borderWidth: 1.5, borderColor: accepted ? C.accent : C.dim, backgroundColor: accepted ? C.accent : 'transparent', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                  {accepted && <Text style={{ color: C.onAccent, fontWeight: '900' }}>✓</Text>}
                </View>
                <Text style={{ color: C.text, fontSize: 13, lineHeight: 19, flex: 1 }}>{copy.accepted}</Text>
              </MotionPressable>
              {!accepted && <Text style={{ color: C.dim, fontSize: 11, marginTop: 3 }}>{copy.mustAccept}</Text>}
              {button(copy.continue, () => setStep('token'), 'primary', !accepted)}
              {button(copy.back, back, 'secondary')}
            </>
          )}

          {step === 'token' && (
            <>
              <Text style={{ color: C.text, fontSize: 29, lineHeight: 35, fontWeight: '800', marginTop: 12 }}>{copy.tokenTitle}</Text>
              <Text style={{ color: C.dim, fontSize: 14, lineHeight: 21, marginTop: 10 }}>{copy.tokenText}</Text>
              <View style={{ backgroundColor: C.card, borderRadius: 22, borderWidth: 1, borderColor: C.line, padding: 17, marginTop: 20 }}>
                <Text style={{ color: C.text, fontSize: 13, fontWeight: '800' }}>{copy.tokenLabel}</Text>
                <TextInput value={token} onChangeText={(value) => { setToken(value); setError(''); }} placeholder={copy.tokenPlaceholder} placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} autoComplete="off" spellCheck={false} textContentType="none" style={{ minHeight: 52, borderRadius: 14, backgroundColor: C.card2, color: C.text, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, marginTop: 10, fontSize: 14 }} accessibilityLabel={copy.tokenLabel} />
                <MotionPressable onPress={() => setHelpOpen((value) => !value)} hitSlop={8} style={{ marginTop: 13 }}>
                  <Text style={{ color: C.accent, fontSize: 12, fontWeight: '700' }}>{tr('tokenHowTo')} {helpOpen ? '−' : '+'}</Text>
                </MotionPressable>
                {helpOpen && <Text style={{ color: C.dim, fontSize: 12, lineHeight: 19, marginTop: 10 }}>{tr('tokenHelpText')}</Text>}
              </View>
              {error !== '' && <Text accessibilityRole="alert" style={{ color: C.red, fontSize: 12, lineHeight: 18, marginTop: 12 }}>{error}</Text>}
              {button(checking ? copy.checking : copy.checkToken, () => { void submitToken(); }, 'primary', checking || !normalizeToken(token), checking)}
              <View style={{ backgroundColor: C.accentSoft, borderRadius: 21, borderWidth: 1, borderColor: C.line, padding: 17, marginTop: 19 }}>
                <Text style={{ color: C.text, fontSize: 15, fontWeight: '800' }}>{copy.demoTitle}</Text>
                <Text style={{ color: C.dim, fontSize: 12, lineHeight: 18, marginTop: 6 }}>{copy.demoText}</Text>
                {button(copy.demoButton, () => { void finish(false, true); }, 'secondary', saving, saving)}
                <Text style={{ color: C.dim, fontSize: 10, textAlign: 'center', marginTop: 9 }}>{copy.tokenHint}</Text>
              </View>
              {button(copy.back, back, 'secondary')}
            </>
          )}

          {step === 'pin' && (
            <>
              <View style={{ width: 64, height: 64, borderRadius: 21, backgroundColor: C.accentSoft, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', marginTop: 16 }}>
                <Text style={{ color: C.accent, fontSize: 28, fontWeight: '800' }}>⌑</Text>
              </View>
              <Text style={{ color: C.text, fontSize: 29, lineHeight: 35, fontWeight: '800', marginTop: 18 }}>{copy.securityTitle}</Text>
              <Text style={{ color: C.dim, fontSize: 14, lineHeight: 21, marginTop: 10 }}>{copy.securityText}</Text>
              {!pinSetup ? (
                <View style={{ marginTop: 23, padding: 17, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.card }}>
                  <Text style={{ color: C.text, fontSize: 15, fontWeight: '800' }}>{ru ? 'Быстрый вход' : 'Quick access'}</Text>
                  <Text style={{ color: C.dim, fontSize: 12, lineHeight: 18, marginTop: 7 }}>
                    {ru ? 'Не нужно запоминать дополнительный код. Приложение откроется сразу после запуска.' : 'No extra code to remember. The app opens as soon as you launch it.'}
                  </Text>
                  {button(copy.noPin, () => { void finish(false); }, 'primary', saving, saving)}
                  {button(copy.addPin, () => { setPinSetup(true); setError(''); }, 'secondary')}
                </View>
              ) : (
                <View style={{ marginTop: 22, padding: 17, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.card }}>
                  <Text style={{ color: C.text, fontSize: 12, fontWeight: '800' }}>{copy.pinLabel}</Text>
                  <TextInput value={pin} onChangeText={(value) => { setPin(value.replace(/\D/g, '').slice(0, PIN_LEN)); setError(''); }} keyboardType="number-pad" secureTextEntry maxLength={PIN_LEN} placeholder="••••••" placeholderTextColor={C.dim} style={{ minHeight: 54, borderRadius: 14, backgroundColor: C.card2, color: C.text, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, marginTop: 9, fontSize: 20, letterSpacing: 8, textAlign: 'center' }} accessibilityLabel={copy.pinLabel} />
                  <Text style={{ color: C.text, fontSize: 12, fontWeight: '800', marginTop: 16 }}>{copy.pinRepeat}</Text>
                  <TextInput value={pin2} onChangeText={(value) => { setPin2(value.replace(/\D/g, '').slice(0, PIN_LEN)); setError(''); }} keyboardType="number-pad" secureTextEntry maxLength={PIN_LEN} placeholder="••••••" placeholderTextColor={C.dim} style={{ minHeight: 54, borderRadius: 14, backgroundColor: C.card2, color: C.text, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, marginTop: 9, fontSize: 20, letterSpacing: 8, textAlign: 'center' }} accessibilityLabel={copy.pinRepeat} />
                  {button(copy.saveWithPin, () => { void finish(true); }, 'primary', saving, saving)}
                  {button(copy.skipPin, () => { void finish(false); }, 'secondary', saving, saving)}
                </View>
              )}
              {error !== '' && <Text accessibilityRole="alert" style={{ color: C.red, fontSize: 12, lineHeight: 18, marginTop: 12 }}>{error}</Text>}
              {button(copy.back, back, 'secondary', saving)}
            </>
          )}

          <Text style={{ color: C.dim, fontSize: 10, lineHeight: 16, marginTop: 24, textAlign: 'center' }}>{copy.footer}</Text>
        </ScrollView>
      </ScreenTransition>

      <LegalModal visible={legal !== null} title={legal === 'privacy' ? PRIVACY_TITLE : TERMS_TITLE} paragraphs={legal === 'privacy' ? PRIVACY_TEXT : TERMS_TEXT} onClose={() => setLegal(null)} />
    </View>
  );
};

export const DOCS_URL = 'https://zvertyshkav.github.io/trueyieldi-releases/';
export const openDocs = () => Linking.openURL(DOCS_URL);
