/**
 * The "Mode veu" conversation (docs/09-voice-capture.md §10): says where the person is and what they can do, listens,
 * and changes tab, reads an option, starts the spoken check-in or leaves. Platform-free: the provider (voice-mode.tsx)
 * passes in how to speak, listen, navigate and build each screen's script.
 */
import { parseCommand, type VoiceTab } from '@/lib/voice/commands';
import { firstParsed } from '@/lib/voice/parse';
import { HELP_TEXT, optionsText, type VoiceScreen } from '@/lib/voice/screens';
import type { ListenResult } from '@/lib/voice/speech';
import { FATAL_MESSAGES } from '@/lib/voice/use-voice-check-in';

export type SessionIO = {
  /** Speaks and resolves when done; throws if the session was stopped. */
  speak: (text: string) => Promise<void>;
  listen: () => Promise<ListenResult>;
  currentTab: () => VoiceTab;
  goTo: (tab: VoiceTab) => void;
  /** The script of a tab, built from the latest data. */
  screen: (tab: VoiceTab) => VoiceScreen;
};

/** How the session ended: the person left, it timed out, or it handed over to the spoken check-in. */
export type SessionEnd = 'exit' | 'idle' | 'checkIn';

const BYE = 'Mode veu desactivat. Digues «Mode veu» quan em necessitis.';
const IDLE = 'Surto del mode veu. Digues «Mode veu» quan em necessitis.';
/** Turns without an understood answer before leaving. */
const MAX_MISSES = 3;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runVoiceSession(io: SessionIO, greet: boolean): Promise<SessionEnd> {
  let screen = io.screen(io.currentTab());
  let last = `${greet ? 'Mode veu activat. ' : ''}${screen.intro} ${optionsText(screen)}`;
  await io.speak(last);

  let misses = 0;
  for (;;) {
    const result = await io.listen();
    if (!result.ok) {
      const fatal = FATAL_MESSAGES[result.error];
      if (fatal) {
        await io.speak(fatal);
        return 'exit';
      }
    }
    const command = result.ok
      ? firstParsed(result.alternatives, (t) =>
          parseCommand(t, { options: screen.options.map((o) => o.phrases), yesOption: screen.yesOption }),
        )
      : null;

    if (!command) {
      misses++;
      if (misses >= MAX_MISSES) {
        await io.speak(IDLE);
        return 'idle';
      }
      last = `${result.ok ? "No t'he entès." : 'Segueixo aquí.'} ${optionsText(screen)}`;
      await io.speak(last);
      continue;
    }
    misses = 0;

    switch (command.kind) {
      case 'exit':
        await io.speak(BYE);
        return 'exit';
      case 'tab':
        io.goTo(command.tab);
        await pause(250); // let the screen change before describing it
        screen = io.screen(command.tab);
        last = `${screen.intro} ${optionsText(screen)}`;
        break;
      case 'describe':
        screen = io.screen(io.currentTab());
        last = `${screen.intro} ${optionsText(screen)}`;
        break;
      case 'help':
        last = HELP_TEXT;
        break;
      case 'repeat':
        break;
      case 'no':
        last = `D'acord. ${optionsText(screen)}`;
        break;
      case 'option': {
        const action = screen.options[command.index].action();
        if ('checkIn' in action) {
          await io.speak("D'acord, comencem el registre.");
          io.goTo('avui');
          return 'checkIn';
        }
        if (action.run) {
          action.run();
          await pause(400); // let the data update before the next description
          screen = io.screen(screen.tab);
        }
        last = `${action.say} Què més vols?`;
        break;
      }
    }
    await io.speak(last);
  }
}
