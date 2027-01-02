//! Assemble the picture desk from the selected 13 illustrations and live site strips.
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The kit numbered the racing picture first. Campaign order swaps the two cities.
const sources = [
  '1. Modern agricultural landscape with technology',
  '2. ChatGPT Image Dec 31, 2026, 03_59_44 PM',
  '3. Desert train with drone procession',
  '5. ChatGPT Image Dec 31, 2026, 03_59_48 PM',
  '4. ChatGPT Image Dec 31, 2026, 03_59_52 PM',
  '6. Mech battle above neon Hong Kong',
  '7. Mecha showdown over Japanese shipyard',
  '8. Vladivostok mech chase over shipping port',
  '9. Battle over the Bering Strait Dam',
  '10. Arctic industrial harbor with cargo ship',
  '11. ChatGPT Image Dec 31, 2026, 03_58_45 PM',
  '12. ChatGPT Image Dec 31, 2026, 03_58_54 PM',
  '13. ChatGPT Image Dec 31, 2026, 03_58_58 PM'
];

/** Write the bonus page to a fresh site tree, e.g. await buildOmake(stagingDirectory). */
export async function buildOmake(siteDir) {
  const dir = join(siteDir, 'omake');
  await mkdir(dir);
  for (const file of ['index.html', 'album.css', 'album.mjs', 'plates.mjs']) {
    await copyFile(new URL(file, import.meta.url), join(dir, file));
  }
  const reference = fileURLToPath(new URL('../../../reference/', import.meta.url));
  for (const [index, source] of sources.entries()) {
    const id = String(index + 1).padStart(2, '0');
    execFileSync('magick', [
      join(reference, source + '.png'), '-strip', '-quality', '86',
      '-write', join(dir, id + '.webp'), '-thumbnail', '232x', '-quality', '82',
      join(dir, 'thumb-' + id + '.webp')
    ], { timeout: 30_000, maxBuffer: 1024 * 1024 });
  }
}
