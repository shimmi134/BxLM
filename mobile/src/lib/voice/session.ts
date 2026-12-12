/**
 * The "Mode veu" conversation (docs/09-voice-capture.md §10): says where the person is and what they can do, listens,
 * and changes tab, reads an option, starts the spoken check-in or leaves. Platform-free: the provider (voice-mode.tsx)
 * passes in how to speak, listen, navigate and build each screen's script.
 */
import { parseCommand, type VoiceTab } from '@/lib/voice/commands';
import { FATAL_MESSAGES } from '@/lib/voice/dialogue';
import { firstParsed } from '@/lib/voice/parse';
import { afterCheckInScreen, HELP_TEXT, optionsText, shortOptions, type VoiceScreen } from '@/lib/voice/screens';
import type { ListenResult } from '@/lib/voice/speech';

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

/** How it opens: freshly started, back from a check-in it started (offers tomorrow's forecast), or resumed otherwise. */
export type SessionStart = 'start' | 'afterCheckIn' | 'resume';

const BYE = 'Mode veu desactivat. Digues «Mode veu» quan em necessitis.';
const IDLE = 'Surto del mode veu. Digues «Mode veu» quan em necessitis.';
/** Turns without an understood answer before leaving (generous: slow or slurred speech, fatigue). */
const MAX_MISSES = 4;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runVoiceSession(io: SessionIO, start: SessionStart): Promise<SessionEnd> {
  let screen = start === 'afterCheckIn' ? afterCheckInScreen() : io.screen(io.currentTab());
  // The full list of options is said when arriving on a screen; after that, a short reminder ("Digues un número…").
  let last =
    start === 'afterCheckIn'
      ? `${screen.intro} Digues sí, o una altra pantalla.`
      : `${start === 'start' ? 'Mode veu activat. ' : ''}${screen.intro} ${optionsText(screen)}`;
  await io.speak(last);

  const showTab = async (tab: VoiceTab) => {
    io.goTo(tab);
    await pause(250); // let the screen change before describing it
    screen = io.screen(tab);
    last = `${screen.intro} ${optionsText(screen)}`;
  };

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
      last = `${result.ok ? "No t'he entès." : 'Segueixo aquí.'} ${shortOptions(screen)}`;
      await io.speak(last);
      continue;
    }
    misses = 0;

    switch (command.kind) {
      case 'exit':
        await io.speak(BYE);
        return 'exit';
      case 'tab':
        await showTab(command.tab);
        break;
      case 'describe':
        screen = io.screen(io.currentTab());
        last = `${screen.intro} ${optionsText(screen)}`;
        break;
      case 'help':
        last = `${HELP_TEXT} ${optionsText(screen)}`;
        break;
      case 'repeat':
        break;
      case 'no':
        last = `D'acord. ${shortOptions(screen)}`;
        break;
      case 'option': {
        const action = screen.options[command.index].action();
        if ('checkIn' in action) {
          await io.speak("D'acord, comencem el registre.");
          io.goTo('avui');
          return 'checkIn';
        }
        if ('goTo' in action) {
          await showTab(action.goTo);
          break;
        }
        if (action.run) {
          action.run();
          await pause(400); // let the data update before the next description
          screen = io.screen(screen.tab);
        }
        last = `${action.say} ${shortOptions(screen)}`;
        break;
      }
    }
    await io.speak(last);
  }
}
