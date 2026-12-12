/**
 * Scope rule of the challenge: the app predicts fatigue and pseudo-relapses only. When the daily check-in reports new
 * symptoms, or symptoms that got worse and last more than 24 h, it may be a real relapse: the app does not forecast that
 * day, does not learn from it, and refers the person to the clinical team with this alert.
 */
import { StyleSheet, Text, View } from 'react-native';

import { Card, SFIcon } from '@/components/ui';
import { Colors, Ink, Spacing, Tints, Type } from '@/constants/theme';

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
  alertHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
});
