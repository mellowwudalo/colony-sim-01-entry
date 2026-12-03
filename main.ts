// Hearthwood Hamlet — hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ into the output
// directory and writes /output/dossier.json with the vendored make.fun
// library, so the scorer can rebuild the same dossier byte for byte.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the gate scores against: the text budget shapes the dossier's
// bytes; the rest only refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn() {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  const shots = join(repoRoot, 'screenshots');
  if (existsSync(shots)) {
    cpSync(shots, join(outDir, 'screenshots'), { recursive: true });
  }
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
}

// A plain-language list of everything buildDossier would refuse, so a
// local run tells you what to fix instead of failing in the grader.
function listRefusals(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const walk = (path: string, rel: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      entries++;
      if (Buffer.byteLength(childRel) > 1000) {
        problems.push(`game/${childRel}: path over 1000 bytes`);
      }
      const full = join(path, entry.name);
      if (entry.isDirectory()) walk(full, childRel);
      else if (entry.isFile()) bytes += lstatSync(full).size;
      else problems.push(`game/${childRel}: not a plain file or directory`);
    }
  };
  if (!existsSync(gameDir)) {
    problems.push('game/ is missing');
  } else {
    walk(gameDir, '');
    if (entries > 993) problems.push(`game/ holds ${entries} entries (max 993)`);
    if (bytes > 50331648) problems.push(`game/ totals ${bytes} bytes (max 48 MiB)`);
    const indexSize = existsSync(join(gameDir, 'index.html'))
      ? lstatSync(join(gameDir, 'index.html')).size
      : -1;
    if (indexSize < 0) problems.push('game/index.html is missing');
    else if (indexSize > 1048576) problems.push(`game/index.html is ${indexSize} bytes (max 1 MiB)`);
  }
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) problems.push('screenshots/ holds no image');
    if (shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) problems.push(`screenshots/${name} is ${size} bytes (max 256 KiB)`);
    }
  }
  return problems;
}

try {
  handIn();
  console.log(`dossier written to ${join(outDir, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    const found = listRefusals(outDir);
    console.error('main.ts: no dossier.json written — buildDossier refuses this entry:');
    for (const line of found.length > 0 ? found : [err.message]) {
      console.error(`  ${line}`);
    }
    console.error(`(buildDossier stopped at: ${err.message})`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
