/**
 * Checks for the spoken-answer parser (src/lib/voice/parse.ts). Run with `npm run test:voice` (Node 22.18+ runs
 * TypeScript directly). Add a line whenever a real answer is misread.
 */
import { parseCommand, type VoiceCommand } from '../src/lib/voice/commands.ts';
import { firstParsed, normalize, parseScore, parseScoreCheck, parseYesNo } from '../src/lib/voice/parse.ts';

let failures = 0;
function expect(label: string, got: unknown, want: unknown) {
  const ok = got === want;
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label} -> ${JSON.stringify(got)}${ok ? '' : ` (want ${JSON.stringify(want)})`}`);
}

const scores: [string, number | null][] = [
  // Catalan
  ['7', 7], ['Un set', 7], ['set', 7], ['un 7', 7], ['7 de 10', 7], ['7/10', 7], ['un set sobre deu', 7],
  ['diria que un vuit', 8], ['zero', 0], ['gens', 0], ['no he dormit gens', 0], ['cap', 0], ['deu', 10], ['un deu', 10],
  ['un', 1], ['u', 1], ['set i mig', 8], ['del zero al deu, un cinc', 5], ['del 0 al 10 un 3', 3], ['nou', 9], ['Nou.', 9],
  ['estic molt cansada, un nou', 9], ['dos', 2], ['dues', 2], ['quatre!', 4], ['tres, tres', 3],
  // Spanish and English
  ['Siete', 7], ['un siete', 7], ['diez', 10], ['¿Cuatro?', 4], ['seven out of ten', 7], ['I would say eight', 8],
  // Decimals round to the slider's whole steps
  ['6,5', 7], ['6.5', 7],
  // Not understood → the app asks again
  ['set o vuit', null], ['no ho sé', null], ['', null], ['12', null], ['quinze', null],
];
for (const [text, want] of scores) expect(`score "${text}"`, parseScore(text), want);

const yesNo: [string, 'yes' | 'no' | null][] = [
  ['Sí', 'yes'], ['si', 'yes'], ['és correcte', 'yes'], ["d'acord", 'yes'], ['vale', 'yes'], ['yes', 'yes'], ['Correcte!', 'yes'],
  ['no', 'no'], ['No, cap', 'no'], ['no tinc res', 'no'], ['res', 'no'], ['nope', 'no'], ['no és correcte', 'no'],
  ['sí, tinc febre', 'yes'], ['potser', null], ['', null],
];
for (const [text, want] of yesNo) expect(`yes/no "${text}"`, parseYesNo(text), want);

const checks: [string, string | null][] = [
  ['sí', 'keep'], ['és correcte', 'keep'], ['sí, un set', 'keep'],
  ['no', 'change'], ['no és correcte', 'change'], ['no, un cinc', 'change 5'], ['No, és un 5', 'change 5'], ['un cinc', 'change 5'],
  ['no, zero', 'change 0'], ['potser', null], ['', null],
];
for (const [text, want] of checks) {
  const c = parseScoreCheck(text);
  expect(`check "${text}"`, c === null ? null : c.keep ? 'keep' : `change${c.value === null ? '' : ` ${c.value}`}`, want);
}

// Mode veu commands, with Demà-like options: 1 why, 2 range, 3 week, 4 weather
const ctx = { options: [['per que', 'motius'], ['interval', 'confianca'], ['setmana'], ['temps', 'temperatura']] };
const show = (c: VoiceCommand | null) =>
  c === null ? null : c.kind === 'tab' ? `tab ${c.tab}` : c.kind === 'option' ? `option ${c.index + 1}` : c.kind;
const commands: [string, string | null][] = [
  ['Demà', 'tab dema'], ['vés a historial', 'tab historial'], ['el cost', 'tab cost'], ['torna a avui', 'tab avui'],
  ['per què?', 'option 1'], ['la setmana', 'option 3'], ['dos', 'option 2'], ['la tercera', 'option 3'], ['4', 'option 4'],
  ['cinc', null], ['surt del mode veu', 'exit'], ['atura', 'exit'], ['ajuda', 'help'], ['què puc fer', 'help'],
  ['repeteix', 'repeat'], ['què hi ha', 'describe'], ['no', 'no'], ['sí', null], ['bla bla', null],
  ['estic acostumat', null],
];
for (const [text, want] of commands) expect(`command "${text}"`, show(parseCommand(text, ctx)), want);
expect('command "sí" with a yes option', show(parseCommand('sí', { options: [['registre']], yesOption: 0 })), 'option 1');
expect('command "fes el registre" on Avui', show(parseCommand('fes el registre', { options: [['registre', 'fer lo']] })), 'option 1');

expect('first alternative that parses', firstParsed(['blah', 'un set'], parseScore), 7);
expect('normalize', normalize("D'acord, és un 7/10."), 'd acord es un 7 / 10');

console.log(failures ? `\n${failures} failed` : '\nAll passed');
process.exit(failures ? 1 : 0);
