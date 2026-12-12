/**
 * iOS page-sheet modal to add an expense: category, concept, amount, date and how often it repeats.
 * The parent gives it a new `key` each time it opens, so the form starts empty.
 */
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Segmented } from '@/components/segmented';
import { Card, IconTile, Section, Separator, SFIcon } from '@/components/ui';
import { Colors, Fonts, Spacing, Type } from '@/constants/theme';
import { CATEGORY_INFO, RECURRENCE_LABEL, newId, type Expense, type ExpenseCategory, type Recurrence } from '@/lib/cost';
import { parseDecimal } from '@/lib/format';

const CATEGORIES = Object.keys(CATEGORY_INFO) as ExpenseCategory[];

export function ExpenseSheet({
  visible,
  onClose,
  onSave,
  defaultDate,
}: {
  visible: boolean;
  onClose: () => void;
  onSave: (expense: Expense) => void;
  defaultDate: string;
}) {
  const [category, setCategory] = useState<ExpenseCategory>('fisio');
  const [label, setLabel] = useState('');
  const [amountText, setAmountText] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [recurrence, setRecurrence] = useState<Recurrence>('none');

  const amount = parseDecimal(amountText);
  const valid = Number.isFinite(amount) && amount > 0;

  const save = () => {
    if (!valid) return;
    onSave({
      id: newId(),
      category,
      label: label.trim() || CATEGORY_INFO[category].label,
      amount: Math.round(amount * 100) / 100,
      date,
      recurrence,
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      transparent={Platform.OS === 'web'}
      onRequestClose={onClose}>
      <View style={Platform.OS === 'web' ? styles.webBackdrop : styles.flex}>
        <View style={[styles.sheet, Platform.OS === 'web' && styles.webSheet]}>
          <View style={styles.navBar}>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
              <Text style={[Type.body, { color: Colors.blue }]}>Cancel·la</Text>
            </Pressable>
            <Text style={Type.headline}>Nova despesa</Text>
            <Pressable onPress={save} disabled={!valid} hitSlop={10} accessibilityRole="button">
              <Text style={[Type.headline, { color: valid ? Colors.blue : Colors.tertiaryLabel }]}>Afegeix</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Section title="Categoria">
              <Card>
                {CATEGORIES.map((c, i) => (
                  <View key={c}>
                    {i > 0 ? <Separator inset={57} /> : null}
                    <Pressable onPress={() => setCategory(c)} style={styles.option} accessibilityRole="radio" accessibilityState={{ checked: c === category }}>
                      <IconTile icon={CATEGORY_INFO[c].icon} color={CATEGORY_INFO[c].color} />
                      <Text style={[Type.body, { flex: 1 }]}>{CATEGORY_INFO[c].label}</Text>
                      {c === category ? (
                        <SFIcon icon={{ ios: 'checkmark', android: 'check', web: 'check' }} size={17} color={Colors.blue} weight="semibold" />
                      ) : null}
                    </Pressable>
                  </View>
                ))}
              </Card>
            </Section>

            <Section title="Detall" footer="Per a la cura informal (hores de família), fes servir l'apartat «Cura informal» de la pantalla.">
              <Card>
                <View style={styles.field}>
                  <Text style={[Type.body, styles.fieldLabel]}>Concepte</Text>
                  <TextInput
                    value={label}
                    onChangeText={setLabel}
                    placeholder={CATEGORY_INFO[category].label}
                    placeholderTextColor={Colors.tertiaryLabel}
                    style={styles.input}
                  />
                </View>
                <Separator />
                <View style={styles.field}>
                  <Text style={[Type.body, styles.fieldLabel]}>Import</Text>
                  <TextInput
                    value={amountText}
                    onChangeText={setAmountText}
                    placeholder="0,00"
                    placeholderTextColor={Colors.tertiaryLabel}
                    keyboardType="decimal-pad"
                    style={[styles.input, styles.amount]}
                    autoFocus={Platform.OS !== 'web'}
                  />
                  <Text style={[Type.body, { color: Colors.secondaryLabel }]}>€</Text>
                </View>
              </Card>
            </Section>

            <Section title="Quan">
              <Card>
                <View style={styles.field}>
                  <Text style={[Type.body, { flex: 1 }]}>{recurrence === 'none' ? 'Data' : 'Des del'}</Text>
                  <DateField value={date} onChange={setDate} maximumDate={new Date()} />
                </View>
                <Separator />
                <View style={[styles.field, { paddingVertical: Spacing.md }]}>
                  <View style={{ flex: 1 }}>
                    <Segmented
                      value={recurrence}
                      onChange={setRecurrence}
                      options={(Object.keys(RECURRENCE_LABEL) as Recurrence[]).map((r) => ({ value: r, label: RECURRENCE_LABEL[r] }))}
                    />
                  </View>
                </View>
              </Card>
            </Section>
            <Text style={styles.hint}>
              Les despeses que es repeteixen es compten totes les vegades que cauen dins del temps d&apos;espera, fins avui o
              fins a la resolució.
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheet: { flex: 1, backgroundColor: Colors.background },
  webBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'flex-end' },
  webSheet: { width: '100%', maxWidth: 560, maxHeight: '92%', borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' },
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
  content: { padding: Spacing.lg, paddingBottom: 48 },
  option: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 10, minHeight: 44 },
  field: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 8, minHeight: 44 },
  fieldLabel: { width: 96 },
  input: { ...Type.body, flex: 1, paddingVertical: 4, fontFamily: Fonts.sans },
  amount: { textAlign: 'right' },
  hint: { ...Type.footnote, color: Colors.secondaryLabel, paddingHorizontal: Spacing.lg },
});
