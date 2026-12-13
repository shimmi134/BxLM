/**
 * Encryption of the values the app saves on the device (GDPR Art. 32, security of processing; the challenge asks for
 * encryption of health data). AES-256-GCM from @noble/ciphers (audited, pure JavaScript, the same on iOS, Android and web).
 *
 * A saved value is `enc1:` + base64(nonce ‖ ciphertext ‖ tag):
 * - a new random 12-byte nonce for every value written (passed in by the caller, from the system's secure random source);
 * - the storage key name is the associated data, so a value moved under another name does not open;
 * - GCM's 16-byte tag makes any change to the stored text fail to open instead of returning altered data.
 *
 * No React Native imports here, so `npm run test:encryption` can check it in Node. The key and the storage live in
 * `encrypted-storage.ts`.
 */
import { gcm } from '@noble/ciphers/aes.js';

const PREFIX = 'enc1:';
export const KEY_BYTES = 32;
export const NONCE_BYTES = 12;
const TAG_BYTES = 16;

/** True for a value written by `seal`; anything else is plain text saved before encryption existed. */
export function isSealed(stored: string): boolean {
  return stored.startsWith(PREFIX);
}

/** Encrypts `text` saved under `name`. `nonce` must be 12 fresh random bytes, never reused with the same key. */
export function seal(key: Uint8Array, nonce: Uint8Array, name: string, text: string): string {
  if (key.length !== KEY_BYTES) throw new Error('Encryption key must be 32 bytes');
  if (nonce.length !== NONCE_BYTES) throw new Error('Nonce must be 12 bytes');
  const sealed = gcm(key, nonce, utf8Encode(name)).encrypt(utf8Encode(text));
  const out = new Uint8Array(NONCE_BYTES + sealed.length);
  out.set(nonce, 0);
  out.set(sealed, NONCE_BYTES);
  return PREFIX + base64Encode(out);
}

/** Decrypts a value written by `seal` under the same `name`; null if it is malformed, altered or from another key. */
export function open(key: Uint8Array, name: string, stored: string): string | null {
  if (!isSealed(stored) || key.length !== KEY_BYTES) return null;
  try {
    const bytes = base64Decode(stored.slice(PREFIX.length));
    if (bytes.length < NONCE_BYTES + TAG_BYTES) return null;
    const nonce = bytes.subarray(0, NONCE_BYTES);
    return utf8Decode(gcm(key, nonce, utf8Encode(name)).decrypt(bytes.subarray(NONCE_BYTES)));
  } catch {
    return null;
  }
}

// UTF-8 and base64 are written here rather than taken from TextEncoder/TextDecoder/atob/btoa, which not every
// JavaScript engine the app runs on (Hermes, browsers, Node) offers in the same way.

export function utf8Encode(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    // A surrogate pair is one character above U+FFFF; a lone surrogate becomes U+FFFD, as TextEncoder does.
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (next - 0xdc00);
        i++;
      } else {
        c = 0xfffd;
      }
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      c = 0xfffd;
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return Uint8Array.from(out);
}

/** Decodes UTF-8 written by `utf8Encode`; throws on malformed input (it only ever reads bytes GCM has authenticated). */
export function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  const cont = () => {
    const b = bytes[i++];
    if (b === undefined || (b & 0xc0) !== 0x80) throw new Error('Malformed UTF-8');
    return b & 0x3f;
  };
  while (i < bytes.length) {
    const b = bytes[i++];
    let c: number;
    if (b < 0x80) c = b;
    else if ((b & 0xe0) === 0xc0) c = ((b & 0x1f) << 6) | cont();
    else if ((b & 0xf0) === 0xe0) c = ((b & 0x0f) << 12) | (cont() << 6) | cont();
    else if ((b & 0xf8) === 0xf0) c = ((b & 0x07) << 18) | (cont() << 12) | (cont() << 6) | cont();
    else throw new Error('Malformed UTF-8');
    if (c > 0xffff) {
      c -= 0x10000;
      out += String.fromCharCode(0xd800 + (c >> 10), 0xdc00 + (c & 0x3ff));
    } else {
      out += String.fromCharCode(c);
    }
  }
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_INDEX: Record<string, number> = Object.fromEntries([...B64].map((ch, i) => [ch, i]));

export function base64Encode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

/** Decodes standard padded base64; throws on anything else. */
export function base64Decode(text: string): Uint8Array {
  if (text.length % 4 !== 0) throw new Error('Malformed base64');
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const last = i + 4 === text.length;
    let n = 0;
    for (let j = 0; j < 4; j++) {
      const ch = text[i + j];
      const v = ch === '=' && last && j >= 4 - pad ? 0 : B64_INDEX[ch];
      if (v === undefined) throw new Error('Malformed base64');
      n = (n << 6) | v;
    }
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}
