
// Свои диалоги и окна вместо системных Alert: тёмная/светлая тема, акцент
import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { C } from '../theme';

export type DialogButton = {
  text: string;
  onPress?: () => void;
  destructive?: boolean;
};

export const Dialog: React.FC<{
  visible: boolean;
  title: string;
  message?: string;
  buttons: DialogButton[];
  onClose: () => void;
}> = ({ visible, title, message, buttons, onClose }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <Pressable
      style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 }}
      onPress={onClose}
    >
      <Pressable
        onPress={() => undefined}
        style={{
          backgroundColor: C.card,
          borderRadius: 18,
          padding: 18,
          borderWidth: 1,
          borderColor: C.line,
        }}
      >
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '600', marginBottom: 6 }}>{title}</Text>
        {message ? <Text style={{ color: C.dim, fontSize: 14, lineHeight: 20 }}>{message}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {buttons.map((b) => (
            <Pressable
              key={b.text}
              onPress={() => {
                onClose();
                b.onPress?.();
              }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 12,
                backgroundColor: b.destructive ? 'rgba(246,70,93,0.14)' : C.card2,
              }}
              accessibilityRole="button"
            >
              <Text style={{ color: b.destructive ? C.red : C.text, fontWeight: '500' }}>{b.text}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Pressable>
  </Modal>
);

// Полноэкранное окно с текстом документа (политика, соглашение)
export const LegalModal: React.FC<{
  visible: boolean;
  title: string;
  paragraphs: string[];
  onClose: () => void;
}> = ({ visible, title, paragraphs, onClose }) => (
  <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: 48 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 }}>
        <Text style={{ color: C.text, fontSize: 18, fontWeight: '600', flex: 1 }}>{title}</Text>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
          <Text style={{ color: C.accent, fontWeight: '500' }}>Закрыть</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
        {paragraphs.map((t, i) => (
          <Text key={i} style={{ color: C.text, fontSize: 14, lineHeight: 21, marginBottom: 12 }}>
            {t}
          </Text>
        ))}
      </ScrollView>
    </View>
  </Modal>
);

// ============================================================================

// ==============================================================================

// ==============================================================================
