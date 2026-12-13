/**
 * A confirmation or message dialog. Phones use the system alert (`Alert.alert`). On web, `Alert` has no buttons and
 * the browser's own `confirm()` may be blocked (it then answers "no" without showing anything), so the app draws the
 * same dialog itself. Usage: `const dialog = useDialog();` → `dialog.show({...})`, and render `dialog.element`.
 */
import { useCallback, useState } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Ink, Spacing, Type, weight } from '@/constants/theme';

export type DialogAction = { label: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
export type DialogSpec = { title: string; message: string; actions: DialogAction[] };

export function useDialog() {
  const [spec, setSpec] = useState<DialogSpec | null>(null);

  const show = useCallback((next: DialogSpec) => {
    if (Platform.OS !== 'web') {
      Alert.alert(
        next.title,
        next.message,
        next.actions.map((a) => ({ text: a.label, style: a.style, onPress: a.onPress })),
      );
      return;
    }
    setSpec(next);
  }, []);

  const press = (action: DialogAction) => {
    setSpec(null);
    action.onPress?.();
  };
  const cancel = spec?.actions.find((a) => a.style === 'cancel');

  const element = spec ? (
    <Modal visible transparent animationType="fade" onRequestClose={() => (cancel ? press(cancel) : setSpec(null))}>
      <View style={styles.backdrop}>
        <View style={styles.box} accessibilityRole="alert">
          <View style={styles.texts}>
            <Text style={[Type.headline, styles.center]}>{spec.title}</Text>
            <Text style={[Type.footnote, styles.center, { color: Colors.label }]}>{spec.message}</Text>
          </View>
          <View style={styles.actions}>
            {spec.actions.map((a, i) => (
              <Pressable
                key={a.label}
                onPress={() => press(a)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.action, i > 0 && styles.actionDivider, pressed && styles.pressed]}>
                <Text
                  style={[
                    Type.body,
                    { color: a.style === 'destructive' ? Ink.red : Ink.blue },
                    a.style !== 'cancel' && weight('600'),
                  ]}>
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  ) : null;

  return { show, element };
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  box: { width: '100%', maxWidth: 300, backgroundColor: '#FFFFFF', borderRadius: 14, overflow: 'hidden' },
  texts: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg, paddingBottom: Spacing.md, gap: Spacing.xs },
  center: { textAlign: 'center' },
  actions: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.separator },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, minHeight: 44 },
  actionDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: Colors.separator },
  pressed: { backgroundColor: 'rgba(0,0,0,0.06)' },
});
