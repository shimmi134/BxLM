/**
 * Checks for the encryption of saved data (src/lib/encryption.ts). Run with `npm run test:encryption`.
 * Every result is compared with Node's own implementations (Buffer for UTF-8 and base64, OpenSSL for AES-256-GCM).
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import {
  base64Decode,
  base64Encode,
  isSealed,
  open,
  seal,
  utf8Decode,
  utf8Encode,
} from '../src/lib/encryption.ts';

let failures = 0;
let checks = 0;
function expect(label: string, ok: boolean) {
  checks++;
  if (!ok) {
    failures++;
    console.log(`FAIL ${label}`);
  }
}
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

function randomText(): string {
  const pools = ['abc XYZ 019 {}":,[]', 'àèéíïòóúüç·ŀl ÀÈÉ€ñ', '日本語中文한국어', '😀🌡️💤🧠👩‍🦽', '\n\t\\"\u0000'];
  let s = '';
  const n = Math.floor(Math.random() * 60);
  for (let i = 0; i < n; i++) {
    const pool = [...pools[Math.floor(Math.random() * pools.length)]];
    s += pool[Math.floor(Math.random() * pool.length)];
  }
  return s;
}

// UTF-8 against Buffer (valid strings).
for (let i = 0; i < 2000; i++) {
  const s = randomText();
  const mine = utf8Encode(s);
  expect(`utf8Encode ${JSON.stringify(s)}`, same(mine, new Uint8Array(Buffer.from(s, 'utf8'))));
  expect(`utf8Decode ${JSON.stringify(s)}`, utf8Decode(mine) === s);
}
// Lone surrogates become U+FFFD, as Buffer/TextEncoder do.
for (const s of ['\ud800', 'a\udc00b', '\ud83d', 'x\ud83dy', '\udfff\ud800']) {
  expect(`lone surrogate ${JSON.stringify(s)}`, same(utf8Encode(s), new Uint8Array(Buffer.from(s, 'utf8'))));
}
let threw = false;
try {
  utf8Decode(Uint8Array.from([0xe0, 0x80]));
} catch {
  threw = true;
}
expect('utf8Decode rejects truncated input', threw);

// base64 against Buffer, every length from 0 to 300 bytes.
for (let len = 0; len <= 300; len++) {
  const bytes = new Uint8Array(randomBytes(len));
  const b64 = base64Encode(bytes);
  expect(`base64Encode len ${len}`, b64 === Buffer.from(bytes).toString('base64'));
  expect(`base64Decode len ${len}`, same(base64Decode(b64), bytes));
}
for (const bad of ['A', 'AB=', 'A===', '====', 'AB=C', 'AB==AAAA', 'AA*A', 'AA A']) {
  let rejected = false;
  try {
    base64Decode(bad);
  } catch {
    rejected = true;
  }
  expect(`base64Decode rejects ${JSON.stringify(bad)}`, rejected);
}

// AES-256-GCM: our sealed bytes must equal OpenSSL's for the same key, nonce and associated data, and open both ways.
const big = JSON.stringify(
  Object.fromEntries(Array.from({ length: 4000 }, (_, i) => [`2026-${i}`, { fatigue: i % 11, note: 'àèò 😀' }])),
);
const samples = [...Array.from({ length: 300 }, randomText), '', '{}', big];
for (const text of samples) {
  const key = new Uint8Array(randomBytes(32));
  const nonce = new Uint8Array(randomBytes(12));
  const name = 'bxlm.checkins.v1';
  const stored = seal(key, nonce, name, text);
  expect('sealed prefix', isSealed(stored) && stored.startsWith('enc1:'));

  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(name, 'utf8'));
  const openssl = Buffer.concat([nonce, cipher.update(text, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  expect(`matches OpenSSL (${text.length} chars)`, stored === 'enc1:' + openssl.toString('base64'));

  expect(`round trip (${text.length} chars)`, open(key, name, stored) === text);

  const raw = Buffer.from(stored.slice(5), 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  decipher.setAAD(Buffer.from(name, 'utf8'));
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  const plain = Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]).toString('utf8');
  expect('OpenSSL opens ours', plain === text);

  // Wrong key, other name, any changed byte, cut short: never opens.
  const otherKey = new Uint8Array(randomBytes(32));
  expect('wrong key fails', open(otherKey, name, stored) === null);
  expect('other name fails', open(key, 'bxlm.cost.v1', stored) === null);
  const tampered = new Uint8Array(raw);
  const at = Math.floor(Math.random() * tampered.length);
  tampered[at] ^= 1 << Math.floor(Math.random() * 8);
  expect(`changed byte ${at} fails`, open(key, name, 'enc1:' + Buffer.from(tampered).toString('base64')) === null);
  expect('cut short fails', open(key, name, 'enc1:' + raw.subarray(0, raw.length - 1).toString('base64')) === null);
}
expect('no tag at all fails', open(new Uint8Array(32), 'x', 'enc1:AAAA') === null);
expect('garbage fails', open(new Uint8Array(32), 'x', 'enc1:not base64!') === null);
expect('plain JSON is not sealed', !isSealed('{"a":1}') && open(new Uint8Array(32), 'x', '{"a":1}') === null);

// Two seals of the same text with different nonces differ (no pattern leaks across saves).
const k = new Uint8Array(randomBytes(32));
expect(
  'fresh nonce, different output',
  seal(k, new Uint8Array(randomBytes(12)), 'n', 'same') !== seal(k, new Uint8Array(randomBytes(12)), 'n', 'same'),
);
// Bad sizes are refused, not silently used.
for (const [label, key, nonce] of [
  ['16-byte key', new Uint8Array(16), new Uint8Array(12)],
  ['8-byte nonce', new Uint8Array(32), new Uint8Array(8)],
] as const) {
  let refused = false;
  try {
    seal(key, nonce, 'n', 'x');
  } catch {
    refused = true;
  }
  expect(`refuses ${label}`, refused);
}

console.log(failures ? `${failures} of ${checks} checks failed` : `All passed (${checks} checks)`);
process.exit(failures ? 1 : 0);
