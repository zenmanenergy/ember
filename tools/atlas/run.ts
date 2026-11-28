// Packs the art in art-source/ for the game.
//
//   npm run atlas
//   npm run atlas -- --src some/folder --out some/other/folder
//   npm run atlas -- --sample          try the pipeline with generated test art
//
// Options
//   --src DIR      raw exports (default art-source)
//   --out DIR      where the packed atlases go (default Client/public/assets)
//   --page N       largest atlas page in pixels (default 2048)
//   --sample       generate simple test art into a temporary folder and pack
//                  that instead (useful to check the game's sprite drawing
//                  before any PixelLab art exists). Never touches art-source.
//   --strict       exit with code 1 if there are any warnings
//
// Prints what was packed, any warnings (wrong sizes, frame counts, names,
// magenta in the wrong place) and how much of the sprite spec is covered.

import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAtlas } from './build';
import { writeSampleArt } from './sample-art';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function option(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main(): Promise<void> {
  let src = path.resolve(root, option('src') ?? 'art-source');
  const out = path.resolve(root, option('out') ?? 'Client/public/assets');
  const pageSize = Number(option('page') ?? 2048);
  if (process.argv.includes('--sample')) {
    src = await mkdtemp(path.join(os.tmpdir(), 'ember-sample-art-'));
    const count = await writeSampleArt(src);
    console.log(`Generated ${count} sample images in ${src}`);
  }

  const started = Date.now();
  const result = await buildAtlas({ src, out, pageSize });
  console.log(`Packed ${result.frames} frames into ${result.pages} page${result.pages === 1 ? '' : 's'} in ${out} (${Date.now() - started} ms)`);
  if (result.frames === 0) console.log('No art found yet: the game keeps drawing its placeholder shapes.');
  console.log('');
  for (const line of result.coverage) console.log(line);
  if (result.warnings.length > 0) {
    console.log('');
    console.log(`${result.warnings.length} warning${result.warnings.length === 1 ? '' : 's'}:`);
    for (const warning of result.warnings) console.log(`  ${warning}`);
  }
  if (process.argv.includes('--strict') && result.warnings.length > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
