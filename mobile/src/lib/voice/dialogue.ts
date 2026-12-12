/**
 * What the voice check-in says, in Catalan like the rest of the app (docs/09-voice-capture.md §9).
 * Same four 0–10 questions as the sliders on the Avui tab, then the same relapse-symptoms yes/no, then a read-back.
 */

import type { ListenErrorCode } from '@/lib/voice/speech';

/** Errors that end the dialogue (asking again would not help). */
export const FATAL_MESSAGES: Partial<Record<ListenErrorCode, string>> = {
  'not-allowed': 'Cal permís per fer servir el micròfon i el reconeixement de veu.',
  'service-not-allowed': 'El reconeixement de veu no està disponible en aquest dispositiu.',
  'language-not-supported': 'El reconeixement de veu en català no està disponible en aquest dispositiu.',
  network: 'El reconeixement de veu necessita connexió a internet en aquest dispositiu.',
  'audio-capture': "No s'ha pogut fer servir el micròfon.",
  unavailable: 'El reconeixement de veu no està disponible aquí.',
};

export type CheckInField = 'fatigue' | 'stress' | 'sleep' | 'activity';
export type CheckInValues = Record<CheckInField, number>;

export const VOICE_LANG = 'ca-ES';

/** `prompt` is the first question; `again` asks for a new value after the person said the old one was wrong. */
export const VOICE_QUESTIONS: { field: CheckInField; name: string; prompt: string; again: string }[] = [
  {
    field: 'fatigue',
    name: 'fatiga',
    prompt: 'Fatiga. Del 0 al 10, com de cansat o cansada et sents avui?',
    again: 'Digues la fatiga, del 0 al 10.',
  },
  {
    field: 'stress',
    name: 'estrès',
    prompt: "Estrès. Del 0 al 10, quin nivell d'estrès has tingut avui?",
    again: "Digues l'estrès, del 0 al 10.",
  },
  // Same direction as the slider: 0 = very badly, 10 = very well.
  {
    field: 'sleep',
    name: 'son',
    prompt: 'Son. Del 0 al 10, com has dormit aquesta nit? El 0 és molt malament i el 10, molt bé.',
    again: 'Digues el son, del 0 al 10. El 0 és molt malament i el 10, molt bé.',
  },
  {
    field: 'activity',
    name: 'activitat',
    prompt: 'Activitat física. Del 0 al 10, quanta activitat física has fet avui?',
    again: "Digues l'activitat física, del 0 al 10.",
  },
];

export const SAY = {
  retryScore: "No t'he entès. Digues només un número del 0 al 10.",
  skipScore: "D'acord, aquesta resposta marca-la amb la barra.",
  /** Same question as the form's "Símptomes de brot" card. */
  relapse: 'Tens algun símptoma nou, o que ha empitjorat i et dura més de 24 hores? Respon sí o no.',
  retryYesNo: 'Respon sí o no, si us plau.',
  /** Same message as the relapse alert (scope rule: refer, never diagnose). */
  relapseAlert:
    "Podria ser un brot. Un brot no es pot predir: parla amb la teva unitat d'EM o el teu centre de salut. " +
    'Si és urgent, truca al 112.',
  sending: "Perfecte. Envio el registre d'avui.",
  correctByHand: "D'acord. Corregeix-ho amb les barres i envia el registre.",
  oneByOne: "D'acord, ho repassem una per una. Digues sí si està bé, o no per canviar-ho.",
  retryCheck: 'Digues sí si està bé, o no per canviar-ho.',
  keepOld: "No t'he entès. Deixo el valor d'abans; el pots canviar amb la barra.",
} as const;

export function readBack(values: CheckInValues, relapse: boolean): string {
  return (
    `He apuntat: fatiga ${values.fatigue}, estrès ${values.stress}, son ${values.sleep} ` +
    `i activitat ${values.activity}, ${relapse ? 'amb' : 'sense'} símptomes nous. És correcte?`
  );
}

/** Says back what was understood, so the person knows it was heard right. */
export function echoScore(value: number): string {
  return `Has dit ${value}.`;
}

export function echoYesNo(yes: boolean): string {
  return yes ? 'Has dit que sí.' : 'Has dit que no.';
}

/** One-item check after a "no" to the read-back. */
export function checkScore(name: string, value: number): string {
  return `${name[0].toUpperCase()}${name.slice(1)}, ${value}. És correcte?`;
}

export function checkRelapse(relapse: boolean): string {
  return `${relapse ? 'Amb' : 'Sense'} símptomes nous. És correcte?`;
}

/** `relapse`: whether the relapse-symptoms answer is also missing. */
export function missingMessage(missing: CheckInField[], relapse = false): string {
  const names = VOICE_QUESTIONS.filter((q) => missing.includes(q.field)).map((q) => q.name);
  if (relapse) names.push('símptomes de brot');
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} i ${names[names.length - 1]}` : names[0];
  return names.length > 1
    ? `Falten les respostes de ${list}. Marca-les amb les barres i envia el registre.`
    : `Falta la resposta de ${list}. Marca-la amb la barra i envia el registre.`;
}
