// Lantern Labyrinth hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/ — plain HTML, CSS and ES
// modules with no build step and no network requests. This program copies
// game/ and screenshots/ beside it into /output (MAKEFUN_OUTPUT_DIR stands
// in for /output outside the grader) and writes /output/dossier.json with
// the vendored make.fun library, which is the summary the judge reads.
//
// Play it locally with `node serve.ts`, then open the printed address.
// Check the hand-in with: MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps, so a local run refuses exactly what grading would:
// at most 4 screenshots of 256 KiB, a game/ tree of at most 993 entries and
// 48 MiB, paths under game/ of at most 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`Lantern Labyrinth handed in: game/, screenshots/ and dossier.json are in ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
