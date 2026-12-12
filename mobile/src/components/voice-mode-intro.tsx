/**
 * First launch, first screen: "Mode veu?". Asked aloud and answered by voice ("sí" / "no", recognised offline by Vosk:
 * consent isn't given yet, so no audio may leave the phone) or with the buttons. Then the privacy screen follows.
 * Only shown where the phone can listen for "Mode veu" (not in Expo Go or on the web).
 */
import { Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, SFIcon } from '@/components/ui';
import { VoiceModeChoice } from '@/components/voice-mode-choice';
import { Colors, Ink, Spacing, Type } from '@/constants/theme';

export function VoiceModeIntro({ onDone }: { onDone: () => void }) {
  return (
    <Modal visible animationType="fade" transparent={Platform.OS === 'web'} onRequestClose={onDone}>
      <View style={styles.sheet}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <SFIcon icon={{ ios: 'waveform', android: 'graphic_eq', web: 'graphic_eq' }} size={44} color={Ink.blue} />
            <Text style={Type.largeTitle}>Benvingut/da</Text>
            <Text style={[Type.subheadline, { color: Colors.secondaryLabel }]}>
              Abans de res: pots fer servir El meu dia amb EM amb la veu, sense tocar la pantalla.
            </Text>
          </View>
          <VoiceModeChoice first onDone={onDone} />
          <Button title="Continua" variant="plain" onPress={onDone} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.lg, paddingTop: 64, paddingBottom: 48, gap: Spacing.lg },
  header: { gap: Spacing.sm },
});
