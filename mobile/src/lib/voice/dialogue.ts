/**
 * What the voice check-in says, in Catalan like the rest of the app (docs/09-voice-capture.md §9).
 * Same four 0–10 questions as the sliders on the Avui tab, then the same relapse-symptoms yes/no, then a read-back.
 */

export type CheckInField = 'fatigue' | 'stress' | 'sleep' | 'activity';
export type CheckInValues = Record<CheckInField, number>;

export const VOICE_LANG = 'ca-ES';

export const VOICE_QUESTIONS: { field: CheckInField; name: string; prompt: string }[] = [
  { field: 'fatigue', name: 'fatiga', prompt: 'Fatiga. Del 0 al 10, com de cansat o cansada et sents avui?' },
  { field: 'stress', name: 'estrès', prompt: "Estrès. Del 0 al 10, quin nivell d'estrès has tingut avui?" },
  // Same direction as the slider: 0 = very badly, 10 = very well.
  {
    field: 'sleep',
    name: 'son',
    prompt: 'Son. Del 0 al 10, com has dormit aquesta nit? El 0 és molt malament i el 10, molt bé.',
  },
  { field: 'activity', name: 'activitat', prompt: 'Activitat física. Del 0 al 10, quanta activitat física has fet avui?' },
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
} as const;

export function readBack(values: CheckInValues, relapse: boolean): string {
  return (
    `He apuntat: fatiga ${values.fatigue}, estrès ${values.stress}, son ${values.sleep} ` +
    `i activitat ${values.activity}, ${relapse ? 'amb' : 'sense'} símptomes nous. És correcte?`
  );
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
