/**
 * Scope rule of the challenge: the app predicts fatigue and pseudo-relapses only. New symptoms, symptoms lasting
 * more than 24 h, or fever can mean a real relapse or an infection, so the app refers the person to the clinical team.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, Row, Section, SFIcon } from '@/components/ui';
import { Colors, Ink, Spacing, Tints, Type } from '@/constants/theme';

export function SafetyCard() {
  const [open, setOpen] = useState(false);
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
              <Text style={[Type.headline, { color: Ink.red }]}>Parla amb el teu equip clínic</Text>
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

/**
 * Shown on Avui and Demà when today's check-in reports possible relapse symptoms. It does not say it *is* a relapse
 * (the app does not diagnose): it says it may be one, that it can't be predicted, and where to go.
 */
export function RelapseAlert() {
  return (
    <Card style={styles.relapse}>
      <View style={styles.alertHeader}>
        <SFIcon icon={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }} size={22} color={Ink.red} />
        <Text style={[Type.headline, { color: Ink.red, flex: 1 }]}>Podria ser un brot</Text>
      </View>
      <Text style={Type.subheadline}>
        Avui has indicat símptomes nous, o que han empitjorat i et duren més de 24 hores. Un brot no es pot predir i necessita
        valoració clínica: parla amb la teva unitat d&apos;EM o el teu centre de salut. Si és urgent, truca al 112.
      </Text>
      <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>
        Mentre tinguis aquests símptomes no fem la previsió de demà, i l&apos;app no aprèn d&apos;aquests dies.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  relapse: { padding: Spacing.lg, gap: Spacing.sm, backgroundColor: Tints.red, marginBottom: Spacing.xxl - 4 },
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
