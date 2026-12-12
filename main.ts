// main.ts — hand-in program for LENTERA LABIRIN.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the kit's buildDossier, exactly as the gate rebuilds it.
// A simple time guard keeps the copy honest: if anything ever ran long, we
// still write the dossier from whatever landed rather than hanging.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const startedAt = Date.now();
const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Dossier text cap for this bounty (163,840 UTF-8 bytes = 160 KiB).
const CAPS = { text_max_bytes: 163840 };

function elapsedMs(): number {
  return Date.now() - startedAt;
}

function handIn(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
  if (elapsedMs() > 8000) {
    console.error('warning: copy took ' + elapsedMs() + 'ms, writing dossier anyway');
  }
  const dossier = buildDossier(outputDir, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(
    'LENTERA LABIRIN handed in: game/ + screenshots/ + dossier.json (' +
      dossier.length +
      ' bytes) in ' +
      elapsedMs() +
      'ms',
  );
}

handIn();
