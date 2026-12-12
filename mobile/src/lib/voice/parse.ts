/**
 * Pure parsing of spoken answers for the voice check-in (docs/09-voice-capture.md §9).
 * Input is whatever the speech recogniser returns, in Catalan, Spanish or English.
 * No platform code here, so it can be tested on its own.
 */

export type YesNo = 'yes' | 'no';

/** Number words 0–10. "Strong" words name a number on their own. */
const NUMBER_WORDS: Record<string, number> = {
  // Catalan
  zero: 0, dos: 2, dues: 2, tres: 3, quatre: 4, cinc: 5, sis: 6, set: 7, vuit: 8, huit: 8, nou: 9, deu: 10,
  // Spanish
  cero: 0, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  // English
  nought: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

/**
 * "Weak" words only count when nothing else in the answer is a number:
 * "un set" means 7, but "un" alone means 1. "gens" / "cap" / "nada" / "none" mean 0 ("no he dormit gens").
 */
const WEAK_WORDS: Record<string, number> = {
  u: 1, un: 1, una: 1, uno: 1,
  gens: 0, cap: 0, nada: 0, none: 0,
};

const HALF = /\b(i mig|i mitja|y medio|y media|and a half)\b/;

const YES_WORDS = new Set([
  'si', 'correcte', 'exacte', 'clar', 'acord', 'val', 'vale', 'correcto', 'exacto', 'claro',
  'yes', 'yeah', 'yep', 'correct', 'right', 'ok', 'okay',
]);
const NO_WORDS = new Set(['no', 'nop', 'incorrecte', 'incorrecto', 'res', 'cap', 'nada', 'ninguno', 'nope', 'nah', 'wrong', 'nothing', 'none']);

/** Words the recogniser should expect, to bias it towards numbers and yes/no (Catalan first). */
export const CONTEXTUAL_STRINGS = [
  'zero', 'un', 'dos', 'tres', 'quatre', 'cinc', 'sis', 'set', 'vuit', 'nou', 'deu', 'sí', 'no', 'correcte',
];

/** Lowercase, remove accents and punctuation; keeps digits, decimal separators and "/". */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/(\d)\s*\/\s*(\d)/g, '$1 / $2')
    .replace(/[^a-z0-9.,/\s]/g, ' ')
    .replace(/(\D)[.,]|[.,](\D|$)/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

const SCALE_MAX = '(10|deu|diez|ten)';

/** Removes the scale itself ("de 10", "sobre diez", "out of ten", "/ 10", "del 0 al 10") so only the answer is left. */
function stripScale(text: string): string {
  return text
    .replace(new RegExp(`\\b(del|de|from) (0|zero|cero) (al|a|to) ${SCALE_MAX}\\b`, 'g'), ' ')
    .replace(new RegExp(`(\\b(de|sobre|out of|over)|/) ${SCALE_MAX}\\b`, 'g'), ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Reads a 0–10 score from a spoken answer. Returns null if there is no number, the number is out of range,
 * or the answer names two different numbers ("set o vuit"), so the app can ask again.
 */
export function parseScore(text: string): number | null {
  let t = stripScale(normalize(text));
  const half = HALF.test(t);
  if (half) t = t.replace(HALF, ' ');

  const strong: number[] = [];
  const weak: number[] = [];
  for (const token of t.split(' ')) {
    if (/^\d+([.,]\d+)?$/.test(token)) strong.push(Number(token.replace(',', '.')));
    else if (token in NUMBER_WORDS) strong.push(NUMBER_WORDS[token]);
    else if (token in WEAK_WORDS) weak.push(WEAK_WORDS[token]);
  }

  const candidates = strong.length > 0 ? strong : weak;
  const distinct = [...new Set(candidates)];
  if (distinct.length !== 1) return null;

  const value = Math.round(distinct[0] + (half ? 0.5 : 0));
  return value >= 0 && value <= 10 ? value : null;
}

/** Reads yes/no. The first yes- or no-word wins ("no, cap" → no; "sí, tinc febre" → yes). */
export function parseYesNo(text: string): YesNo | null {
  for (const token of normalize(text).split(' ')) {
    if (YES_WORDS.has(token)) return 'yes';
    if (NO_WORDS.has(token)) return 'no';
  }
  return null;
}

/** Answer to "Fatiga, 7. És correcte?": keep it, or change it (to `value` if the person already said the new number). */
export type ScoreCheck = { keep: true } | { keep: false; value: number | null };

/**
 * Reads the answer to a one-item check. "sí" keeps the value; "no" changes it; "no, un 5" or just "un 5" changes it
 * to 5 in one go. Null if neither (the app asks again).
 */
export function parseScoreCheck(text: string): ScoreCheck | null {
  const yesNo = parseYesNo(text);
  if (yesNo === 'yes') return { keep: true };
  const rest = normalize(text)
    .split(' ')
    .filter((t) => t && !YES_WORDS.has(t) && !NO_WORDS.has(t))
    .join(' ');
  const value = rest ? parseScore(rest) : null;
  if (yesNo === 'no' || value !== null) return { keep: false, value };
  return null;
}

/** Tries each alternative transcript (best first) and returns the first that parses. */
export function firstParsed<T>(alternatives: string[], parse: (text: string) => T | null): T | null {
  for (const alt of alternatives) {
    const value = parse(alt);
    if (value !== null) return value;
  }
  return null;
}
