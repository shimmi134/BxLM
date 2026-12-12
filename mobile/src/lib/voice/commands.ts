/**
 * Understands what the person says in "Mode veu" (docs/09-voice-capture.md §10). Pure, tested by `npm run test:voice`.
 * Order matters: leaving wins, then the screen's own options, then tab names, then the general commands, then a bare
 * number ("dos") picks an option — easier than a phrase with dysarthria.
 */
import { normalize, parseScore, parseYesNo } from './parse.ts';

export type VoiceTab = 'avui' | 'dema' | 'historial' | 'cost';

export type VoiceCommand =
  | { kind: 'exit' }
  | { kind: 'tab'; tab: VoiceTab }
  | { kind: 'option'; index: number }
  | { kind: 'describe' }
  | { kind: 'help' }
  | { kind: 'repeat' }
  | { kind: 'no' };

/** What a screen offers: phrases per option (already in plain words; matched after `normalize`), and which option "sí" picks. */
export type CommandContext = { options: string[][]; yesOption?: number };

const EXIT = ['surt', 'sortir', 'atura', 'para', 'prou', 'adeu', 'desactiva', 'tanca', 'acaba', 'stop', 'exit', 'salir', 'apaga'];

const TABS: [VoiceTab, string[]][] = [
  ['avui', ['avui', 'registre', 'hoy', 'today']],
  ['dema', ['dema', 'previsio', 'manana', 'tomorrow']],
  ['historial', ['historial', 'historia', 'desencadenants', 'history']],
  ['cost', ['cost', 'costos', 'costs', 'diners', 'coste', 'despeses']],
];

const DESCRIBE = ['que hi ha', 'que veus', 'explica', 'llegeix', 'on soc', 'pantalla', 'resum', 'descriu', 'que es aixo'];
const HELP = ['ajuda', 'opcions', 'que puc fer', 'que puc dir', 'ayuda', 'help', 'menu'];
const REPEAT = ['repeteix', 'repetir', 'torna ho a dir', 'una altra vegada', 'repite', 'repeat', 'com dius'];

/** Word or phrase match on whole words (so "cost" doesn't match "acostumat"). */
function has(text: string, phrase: string): boolean {
  return ` ${text} `.includes(` ${normalize(phrase)} `);
}

export function parseCommand(raw: string, ctx: CommandContext): VoiceCommand | null {
  const text = normalize(raw);
  if (!text) return null;

  if (EXIT.some((w) => has(text, w)) || has(text, 'mode veu off')) return { kind: 'exit' };

  for (let i = 0; i < ctx.options.length; i++) {
    if (ctx.options[i].some((p) => has(text, p))) return { kind: 'option', index: i };
  }

  for (const [tab, words] of TABS) {
    if (words.some((w) => has(text, w))) return { kind: 'tab', tab };
  }

  if (DESCRIBE.some((p) => has(text, p))) return { kind: 'describe' };
  if (HELP.some((p) => has(text, p))) return { kind: 'help' };
  if (REPEAT.some((p) => has(text, p))) return { kind: 'repeat' };

  const yesNo = parseYesNo(text);
  if (yesNo === 'yes' && ctx.yesOption !== undefined) return { kind: 'option', index: ctx.yesOption };
  if (yesNo === 'no') return { kind: 'no' };

  // "dos", "el 2", "opció tres", "la primera"
  const ordinal = ['primer', 'primera', 'segon', 'segona', 'tercer', 'tercera', 'quart', 'quarta'].findIndex((w) => has(text, w));
  const n = ordinal >= 0 ? Math.floor(ordinal / 2) + 1 : text.split(' ').length <= 3 ? parseScore(text) : null;
  if (n !== null && n >= 1 && n <= ctx.options.length) return { kind: 'option', index: n - 1 };

  return null;
}

/** Words to bias the recogniser towards in Mode veu. */
export const COMMAND_WORDS = ['avui', 'demà', 'historial', 'cost', 'ajuda', 'repeteix', 'surt', 'u', 'dos', 'tres', 'quatre', 'sí', 'no'];
