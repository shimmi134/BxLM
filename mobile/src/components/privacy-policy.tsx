/**
 * The privacy notice (`src/lib/privacy-policy.ts`, GDPR Art. 13). `PrivacyPolicyView` is the notice with its own bar, used
 * inside the consent screen (first launch) without opening a second window; `PrivacyPolicySheet` opens it on its own
 * from Configuració › Privacitat.
 */
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { Colors, Ink, Spacing, Type } from '@/constants/theme';
import { PRIVACY_POLICY } from '@/lib/privacy-policy';

/** The notice with a bar on top: "Enrere" (inside the consent screen) or "Tanca" (on its own). */
export function PrivacyPolicyView({ onBack, backLabel }: { onBack: () => void; backLabel: 'Enrere' | 'Tanca' }) {
  return (
    <View style={styles.flex}>
      <View style={styles.navBar}>
        <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" style={styles.navSide}>
          {backLabel === 'Enrere' ? <Text style={[Type.body, { color: Ink.blue }]}>‹ Enrere</Text> : null}
        </Pressable>
        <Text style={Type.headline}>Política de privacitat</Text>
        <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" style={[styles.navSide, styles.navRight]}>
          {backLabel === 'Tanca' ? <Text style={[Type.headline, { color: Ink.blue }]}>Tanca</Text> : null}
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {PRIVACY_POLICY.map((section) => (
          <Card key={section.title} title={section.title} style={styles.section}>
            {section.paragraphs.map((p) => (
              <Text key={p} style={[Type.subheadline, { color: Colors.label }]}>
                {p}
              </Text>
            ))}
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

export function PrivacyPolicySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      transparent={Platform.OS === 'web'}
      onRequestClose={onClose}>
      <View style={Platform.OS === 'web' ? styles.webBackdrop : styles.flex}>
        <View style={[styles.sheet, Platform.OS === 'web' && styles.webSheet]}>
          <PrivacyPolicyView onBack={onClose} backLabel="Tanca" />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheet: { flex: 1, backgroundColor: Colors.background },
  webBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'flex-end' },
  webSheet: { width: '100%', maxWidth: 560, maxHeight: '100%', borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.separator,
    backgroundColor: 'rgba(249,249,249,0.94)',
  },
  navSide: { minWidth: 72 },
  navRight: { alignItems: 'flex-end' },
  content: { padding: Spacing.lg, paddingBottom: 48, gap: Spacing.lg },
  section: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: Spacing.lg, gap: Spacing.sm },
});
