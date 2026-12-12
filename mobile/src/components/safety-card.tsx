/**
 * Scope rule of the challenge: the app predicts fatigue and pseudo-relapses only. New symptoms, symptoms lasting
 * more than 24 h, or fever can mean a real relapse or an infection, so the app refers the person to the clinical team.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, Row, Section, SFIcon } from '@/components/ui';
import { Colors, Spacing, Tints, Type } from '@/constants/theme';

/** Works on its own, or controlled with `open` / `onOpenChange` (the voice check-in opens it). */
export function SafetyCard({ open: openProp, onOpenChange }: { open?: boolean; onOpenChange?: (open: boolean) => void }) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (update: (open: boolean) => boolean) => {
    const next = update(open);
    setOpenState(next);
    onOpenChange?.(next);
  };
  return (
    <Section title="Seguretat">
      <Card>
        <Row
          icon={{ ios: 'cross.case.fill', android: 'medical_services', web: 'medical_services' }}
          iconColor={Colors.red}
          title="Tens símptomes nous, febre o que duren més de 24 hores?"
          chevron={!open}
          onPress={() => setOpen((v) => !v)}
        />
        {open ? (
          <View style={styles.alert}>
            <View style={styles.alertHeader}>
              <SFIcon
                icon={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }}
                size={20}
                color={Colors.red}
              />
              <Text style={[Type.headline, { color: Colors.red }]}>Parla amb el teu equip clínic</Text>
            </View>
            <Text style={Type.subheadline}>
              Pot no ser un pseudobrot. Un brot (símptomes nous o que duren més de 24 h) o una infecció necessiten
              valoració clínica. Contacta amb la teva unitat d&apos;EM o el teu centre de salut. Si és urgent, truca al
              112.
            </Text>
            <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>
              Aquesta app no fa diagnòstics: només t&apos;ajuda a anticipar la fatiga.
            </Text>
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  alert: {
    margin: Spacing.md,
    marginTop: 0,
    padding: Spacing.lg,
    borderRadius: 10,
    backgroundColor: Tints.red,
    gap: Spacing.sm,
  },
  alertHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
});
