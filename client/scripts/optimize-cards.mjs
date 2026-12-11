// Converts raw generated art (client/art-src/**.png) into 360x480 WebP cards
// under client/public/cards/**, targeting < 35 KB per file.
// Usage: npm run optimize:cards -w client
import { readdir, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'art-src');
const OUT = path.join(root, 'public', 'cards');
const MAX_BYTES = 35 * 1024;
const SUBDIRS = ['gods', 'relics'];

async function encode(input, output) {
  for (const quality of [80, 72, 64, 56, 48, 40]) {
    const info = await sharp(input)
      .resize(360, 480, { fit: 'cover', position: 'attention' })
      .webp({ quality, effort: 6 })
      .toFile(output);
    if (info.size <= MAX_BYTES) return { quality, size: info.size };
  }
  const { size } = await stat(output);
  return { quality: 40, size };
}

for (const sub of SUBDIRS) {
  const srcDir = path.join(SRC, sub);
  const outDir = path.join(OUT, sub);
  await mkdir(outDir, { recursive: true });
  let files = [];
  try {
    files = (await readdir(srcDir)).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
  } catch {
    continue;
  }
  for (const file of files) {
    const name = path.parse(file).name;
    const out = path.join(outDir, `${name}.webp`);
    const { quality, size } = await encode(path.join(srcDir, file), out);
    const flag = size > MAX_BYTES ? '  (over budget!)' : '';
    console.log(`${sub}/${name}.webp  q=${quality}  ${(size / 1024).toFixed(1)} KB${flag}`);
  }
}
