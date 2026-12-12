/**
 * Checks for the spoken-answer parser (src/lib/voice/parse.ts). Run with `npm run test:voice` (Node 22.18+ runs
 * TypeScript directly). Add a line whenever a real answer is misread.
 */
import { firstParsed, normalize, parseScore, parseYesNo } from '../src/lib/voice/parse.ts';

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

expect('first alternative that parses', firstParsed(['blah', 'un set'], parseScore), 7);
expect('normalize', normalize("D'acord, és un 7/10."), 'd acord es un 7 / 10');

console.log(failures ? `\n${failures} failed` : '\nAll passed');
process.exit(failures ? 1 : 0);
