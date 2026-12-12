/** Web build: there is no Vosk in the browser, so "Mode veu" by voice is not offered (the setting stays hidden). */
export async function isWakeAvailable(): Promise<boolean> {
  return false;
}

export function heardWakePhrase(text: string): boolean {
  return text.toLowerCase().replace(/\s+/g, ' ').includes('mode veu');
}

export type WakeSession = { stop: () => void };

export async function startWake(_: { onHeard: () => void; onError: (message: string) => void }): Promise<WakeSession | null> {
  return null;
}

export async function listenYesNoOffline(_timeoutMs: number, _signal?: AbortSignal): Promise<'yes' | 'no' | null> {
  return null;
}
