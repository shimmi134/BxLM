/**
 * Privacy and consent (non-negotiable of the challenge: explicit, granular consent; GDPR Art. 9, health data).
 * Shown full screen on first launch, before anything is asked or sent (the weather waits for it), and again from
 * Configuració so every choice can be changed later. Personal use is required; the other uses are separate opt-ins.
 * In this prototype nothing is shared: the choices are only saved on the device. When reopened it also lets the person change
 * "Mode veu" (asked on its own screen before this one on first launch); that choice is saved with the voice setting, not in
 * `Consent`.
 * The privacy notice (Art. 13) opens inside this screen. Accepting saves the notice's version and the exact text accepted
 * (Art. 7.1); when the notice changes, the screen is shown again until the person accepts the new one.
 */
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { PrivacyPolicyView } from '@/components/privacy-policy';
import { Button, Card, Section, Separator, SFIcon } from '@/components/ui';
import { VoiceModeChoice } from '@/components/voice-mode-choice';
import { Colors, Ink, Spacing, Type } from '@/constants/theme';
import type { Icon } from '@/data/factors';
import { PRIVACY_POLICY_VERSION, privacyPolicyText } from '@/lib/privacy-policy';
import type { Consent } from '@/lib/store';

type Choice = 'clinicalTeam' | 'research' | 'costStats';

const CHOICES: { key: Choice; title: string; detail: string }[] = [
  {
    key: 'clinicalTeam',
    title: 'Compartir amb el meu equip clínic',
    detail: 'El teu historial i els factors que t’afecten, per preparar les visites.',
  },
  {
    key: 'research',
    title: 'Recerca, de forma anònima',
    detail: 'Per entendre millor com afecten la calor i els hàbits a les persones amb EM.',
  },
  {
    key: 'costStats',
    title: 'Estadístiques del cost, agregades',
    detail: 'Per fer visible el cost de l’espera dels ajuts, sense dades que t’identifiquin.',
  },
];

const POINTS: { icon: Icon; title: string; text: string }[] = [
  {
    icon: { ios: 'iphone', android: 'smartphone', web: 'smartphone' },
    title: 'Les teves dades es queden al mòbil',
    text: 'El registre diari i les despeses es desen només en aquest dispositiu. Són dades de salut: no se’n fa cap altre ús sense el teu permís.',
  },
  {
    icon: { ios: 'location', android: 'location_on', web: 'location_on' },
    title: 'Només la ubicació aproximada surt del mòbil',
    text: 'Per saber la temperatura de demà, l’app envia la teva ubicació arrodonida (uns 1 km) a Open-Meteo. Si no dones permís, fa servir la de Barcelona.',
  },
  {
    icon: { ios: 'stethoscope', android: 'medical_services', web: 'medical_services' },
    title: 'No fa diagnòstics',
    text: 'T’ajuda a anticipar la fatiga. Si tens símptomes nous o que et duren més de 24 hores, parla amb el teu equip clínic.',
  },
];

const PERSONAL_USE = 'Ús personal';
const PERSONAL_USE_DETAIL = 'Necessari perquè l’app funcioni. Les dades no surten del mòbil.';
const WITHDRAW_NOTE =
  'Pots retirar el consentiment quan vulguis, tan fàcilment com l’has donat, a Configuració › Privacitat.';

/** True while the person has not accepted the current privacy notice (first launch, or the notice changed). */
export function needsConsent(consent: Consent | null): boolean {
  return consent === null || consent.policyVersion !== PRIVACY_POLICY_VERSION;
}

/** Everything the screen showed, with the choices made, as saved with the consent (Art. 7.1). */
function acceptedText(choices: Record<Choice, boolean>): string {
  const yesNo = (v: boolean) => (v ? 'Sí' : 'No');
  return [
    ...POINTS.map((p) => `${p.title}. ${p.text}`),
    '',
    `${PERSONAL_USE}: Sí. ${PERSONAL_USE_DETAIL}`,
    ...CHOICES.map((c) => `${c.title}: ${yesNo(choices[c.key])}. ${c.detail}`),
    WITHDRAW_NOTE,
    '',
    `Política de privacitat (versió ${PRIVACY_POLICY_VERSION})`,
    privacyPolicyText(),
  ].join('\n');
}

export function ConsentSheet({
  visible,
  initial,
  onSave,
  onClose,
}: {
  visible: boolean;
  /** Null on first launch. With no consent to the current notice there is no way to skip it. */
  initial: Consent | null;
  onSave: (consent: Consent) => void;
  onClose?: () => void;
}) {
  const first = needsConsent(initial);
  /** Accepted an older notice: same screen, other heading. */
  const updated = first && initial !== null;
  const [policyOpen, setPolicyOpen] = useState(false);
  const [choices, setChoices] = useState<Record<Choice, boolean>>({
    clinicalTeam: initial?.clinicalTeam ?? false,
    research: initial?.research ?? false,
    costStats: initial?.costStats ?? false,
  });

  const save = () =>
    onSave({
      acceptedAt: new Date().toISOString(),
      ...choices,
      policyVersion: PRIVACY_POLICY_VERSION,
      acceptedText: acceptedText(choices),
    });

  return (
    <Modal
      visible={visible}
      animationType={first ? 'fade' : 'slide'}
      presentationStyle={Platform.OS === 'ios' && !first ? 'pageSheet' : undefined}
      transparent={Platform.OS === 'web'}
      onRequestClose={() => (policyOpen ? setPolicyOpen(false) : onClose?.())}>
      <View style={Platform.OS === 'web' ? styles.webBackdrop : styles.flex}>
        <View style={[styles.sheet, Platform.OS === 'web' && styles.webSheet]}>
          {policyOpen ? <PrivacyPolicyView onBack={() => setPolicyOpen(false)} backLabel="Enrere" /> : null}
          {policyOpen ? null : !first ? (
            <View style={styles.navBar}>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
                <Text style={[Type.body, { color: Ink.blue }]}>Cancel·la</Text>
              </Pressable>
              <Text style={Type.headline}>Privacitat</Text>
              <Pressable onPress={save} hitSlop={10} accessibilityRole="button">
                <Text style={[Type.headline, { color: Ink.blue }]}>Desa</Text>
              </Pressable>
            </View>
          ) : null}

          {policyOpen ? null : (
            <ScrollView contentContainerStyle={[styles.content, first && styles.firstContent]} showsVerticalScrollIndicator={false}>
              {first ? (
                <View style={styles.header}>
                  <Text style={Type.largeTitle}>{updated ? 'Hem actualitzat la privacitat' : 'Abans de començar'}</Text>
                  <Text style={[Type.subheadline, { color: Colors.secondaryLabel }]}>
                    {updated
                      ? 'Llegeix com tractem les teves dades i torna a acceptar per continuar. Les teves dades no han canviat:'
                      : 'El meu dia amb EM t’ajuda a anticipar la fatiga i a comptar el cost de la malaltia. Així tractem les teves dades:'}
                  </Text>
                </View>
              ) : null}

              <Card style={styles.points}>
                {POINTS.map((p) => (
                  <View key={p.title} style={styles.point}>
                    <SFIcon icon={p.icon} size={22} color={Ink.blue} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={Type.headline}>{p.title}</Text>
                      <Text style={[Type.subheadline, { color: Colors.secondaryLabel }]}>{p.text}</Text>
                    </View>
                  </View>
                ))}
              </Card>

              {/* On first launch Mode veu is asked on its own screen before this one (voice-mode-intro.tsx). */}
              {!first ? <VoiceModeChoice first={false} /> : null}

              <Section
                title="Què vols compartir?"
                footer="Ho pots canviar quan vulguis a Configuració (la roda de dalt a la dreta). En aquest prototip encara no s’envia res a ningú: només es desa la teva elecció.">
                <Card>
                  <View style={styles.choice}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={Type.body}>{PERSONAL_USE}</Text>
                      <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>{PERSONAL_USE_DETAIL}</Text>
                    </View>
                    <ConsentSwitch value disabled />
                  </View>
                  {CHOICES.map((c) => (
                    <View key={c.key}>
                      <Separator />
                      <View style={styles.choice}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={Type.body}>{c.title}</Text>
                          <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>{c.detail}</Text>
                        </View>
                        <ConsentSwitch
                          value={choices[c.key]}
                          onChange={(v) => setChoices((prev) => ({ ...prev, [c.key]: v }))}
                          label={c.title}
                        />
                      </View>
                    </View>
                  ))}
                </Card>
              </Section>

              <View style={styles.policy}>
                <Pressable onPress={() => setPolicyOpen(true)} hitSlop={8} accessibilityRole="link">
                  <Text style={[Type.body, { color: Ink.blue }]}>Llegeix la política de privacitat</Text>
                </Pressable>
                <Text style={[Type.footnote, { color: Colors.secondaryLabel }]}>{WITHDRAW_NOTE}</Text>
              </View>

              {first ? <Button title="Accepto i continuo" onPress={save} /> : null}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

function ConsentSwitch({
  value,
  onChange,
  disabled,
  label,
}: {
  value: boolean;
  onChange?: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <Switch
      value={value}
      disabled={disabled}
      onValueChange={onChange}
      accessibilityLabel={label}
      trackColor={{ true: Colors.green, false: '#E9E9EA' }}
      thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
      {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : {})}
    />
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
  content: { padding: Spacing.lg, paddingBottom: 48, gap: Spacing.lg },
  firstContent: { paddingTop: 64 },
  header: { gap: Spacing.sm },
  policy: { gap: Spacing.xs, paddingHorizontal: Spacing.xs },
  points: { padding: Spacing.lg, gap: Spacing.lg },
  point: { flexDirection: 'row', gap: Spacing.md, alignItems: 'flex-start' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 10, minHeight: 44 },
});
