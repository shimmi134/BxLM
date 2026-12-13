/**
 * Downloads the small Catalan Vosk model (~43 MB zip, Apache 2.0) into assets/model-ca, where the react-native-vosk
 * config plugin (app.json) bundles it into the native app. Only the phone listens for "Mode veu" with it, offline.
 *
 * Runs on EAS before install (`eas-build-pre-install` in package.json) and locally with `npm run vosk-model`.
 * Does nothing if the model is already there. The folder is git-ignored.
 */
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = 'vosk-model-small-ca-0.4';
const URL = `https://alphacephei.com/vosk/models/${NAME}.zip`;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'assets', 'model-ca');

if (existsSync(join(target, 'am'))) {
  console.log(`[vosk-model] ${target} already exists`);
  process.exit(0);
}

// Inside the project, so the final rename never crosses file systems.
const work = join(root, '.vosk-download');
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const zip = join(work, `${NAME}.zip`);

console.log(`[vosk-model] downloading ${URL}`);
const res = await fetch(URL);
if (!res.ok) throw new Error(`[vosk-model] download failed: HTTP ${res.status}`);
writeFileSync(zip, Buffer.from(await res.arrayBuffer()));

// `unzip` is on most machines; Python's zipfile is the fallback.
try {
  execFileSync('unzip', ['-q', zip, '-d', work], { stdio: 'inherit' });
} catch {
  execFileSync('python3', ['-m', 'zipfile', '-e', zip, work], { stdio: 'inherit' });
}

rmSync(target, { recursive: true, force: true });
mkdirSync(dirname(target), { recursive: true });
renameSync(join(work, NAME), target);
rmSync(work, { recursive: true, force: true });
console.log(`[vosk-model] model ready in ${target}`);
