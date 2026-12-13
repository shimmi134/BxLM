/**
 * Encrypted storage: every value the app saves on the device goes through here, never straight to AsyncStorage
 * (eslint refuses the import anywhere else). Same calls as AsyncStorage; the values are sealed with AES-256-GCM
 * (`encryption.ts`).
 *
 * The 256-bit key is made once from the system's secure random source and kept in the phone's secure store
 * (iOS Keychain, Android Keystore, via expo-secure-store): only this app can read it, it is not copied to backups
 * or to other devices, and AsyncStorage only ever holds ciphertext.
 *
 * Web is a development preview with no secure store: there the key sits in localStorage beside the data, so the
 * encryption is exercised but does not protect anything.
 *
 * Values saved before encryption existed (plain text) are read as they are and sealed again on the spot.
 * Every operation runs one after another, so a write never lands after "Esborra totes les meves dades".
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { base64Decode, base64Encode, isSealed, KEY_BYTES, NONCE_BYTES, open, seal } from '@/lib/encryption';

/** Every key the app saves starts with this, so erasing all of them leaves nothing behind. */
export const STORAGE_PREFIX = 'bxlm.';
const KEY_NAME = 'bxlm.data-key.v1';
const KEY_OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const isWeb = Platform.OS === 'web';

async function readStoredKey(): Promise<string | null> {
  return isWeb ? AsyncStorage.getItem(KEY_NAME) : SecureStore.getItemAsync(KEY_NAME, KEY_OPTIONS);
}

async function writeStoredKey(value: string): Promise<void> {
  if (isWeb) await AsyncStorage.setItem(KEY_NAME, value);
  else await SecureStore.setItemAsync(KEY_NAME, value, KEY_OPTIONS);
}

async function deleteStoredKey(): Promise<void> {
  if (isWeb) await AsyncStorage.removeItem(KEY_NAME);
  else await SecureStore.deleteItemAsync(KEY_NAME, KEY_OPTIONS);
}

let keyCache: Promise<Uint8Array> | null = null;

/**
 * The data key: read from the secure store, or made and saved the first time. If the secure store fails, the error
 * goes up and nothing is written, rather than making a new key that would leave the saved data unreadable.
 */
function dataKey(): Promise<Uint8Array> {
  if (keyCache) return keyCache;
  const loading = (async () => {
    const stored = await readStoredKey();
    if (stored !== null) {
      const key = base64Decode(stored);
      if (key.length !== KEY_BYTES) throw new Error('The saved data key is not 32 bytes');
      return key;
    }
    const key = getRandomBytes(KEY_BYTES);
    await writeStoredKey(base64Encode(key));
    return key;
  })();
  keyCache = loading;
  // A failure is not kept: the next operation tries again.
  loading.catch(() => {
    if (keyCache === loading) keyCache = null;
  });
  return loading;
}

/** One operation at a time, in the order they were asked for. */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation);
  queue = result.catch(() => {});
  return result;
}

async function sealValue(name: string, value: string): Promise<string> {
  return seal(await dataKey(), getRandomBytes(NONCE_BYTES), name, value);
}

/** Reads and decrypts; null if missing or if it cannot be opened (another key, or altered). */
async function readValue(name: string): Promise<string | null> {
  const stored = await AsyncStorage.getItem(name);
  if (stored === null) return null;
  if (!isSealed(stored)) {
    // Saved before encryption existed: seal it now. If that fails, the value is still returned and sealed next time.
    try {
      await AsyncStorage.setItem(name, await sealValue(name, stored));
    } catch (e) {
      console.warn(`Could not encrypt ${name}`, e);
    }
    return stored;
  }
  const value = open(await dataKey(), name, stored);
  if (value === null) console.warn(`Could not decrypt ${name}: it is treated as empty`);
  return value;
}

export const EncryptedStorage = {
  getItem(name: string): Promise<string | null> {
    return serial(() => readValue(name));
  },

  setItem(name: string, value: string): Promise<void> {
    return serial(async () => AsyncStorage.setItem(name, await sealValue(name, value)));
  },

  multiSet(pairs: readonly (readonly [string, string])[]): Promise<void> {
    return serial(async () => {
      const sealed: [string, string][] = [];
      for (const [name, value] of pairs) sealed.push([name, await sealValue(name, value)]);
      await AsyncStorage.multiSet(sealed);
    });
  },

  removeItem(name: string): Promise<void> {
    return serial(() => AsyncStorage.removeItem(name));
  },

  multiRemove(names: readonly string[]): Promise<void> {
    return serial(() => AsyncStorage.multiRemove([...names]));
  },

  /**
   * Right of access and portability (GDPR Art. 15 and 20): every value the app saved, decrypted, by storage name (JSON
   * values parsed). The key itself is never included.
   */
  exportAll(): Promise<Record<string, unknown>> {
    return serial(async () => {
      const names = (await AsyncStorage.getAllKeys()).filter((n) => n.startsWith(STORAGE_PREFIX) && n !== KEY_NAME).sort();
      const out: Record<string, unknown> = {};
      for (const name of names) {
        const value = await readValue(name);
        if (value === null) continue;
        try {
          out[name] = JSON.parse(value);
        } catch {
          out[name] = value;
        }
      }
      return out;
    });
  },

  /**
   * Right to erasure (GDPR Art. 17): deletes every value the app saved and the key itself, after any write already
   * asked for. The next write makes a new key.
   */
  eraseAll(): Promise<void> {
    return serial(async () => {
      const names = await AsyncStorage.getAllKeys();
      await AsyncStorage.multiRemove(names.filter((n) => n.startsWith(STORAGE_PREFIX)));
      keyCache = null;
      try {
        await deleteStoredKey();
      } catch (e) {
        // The data is gone already; a key left behind opens nothing. The next erase tries again.
        console.warn('Could not delete the data key', e);
      }
    });
  },
};
