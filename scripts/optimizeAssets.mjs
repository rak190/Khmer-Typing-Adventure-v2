import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const GROUPS = [
  {
    name: 'hero',
    dir: path.join(ROOT, 'src', 'assets', 'hero'),
    exts: ['.png'],
    vf: "scale='min(768,iw)':-2:flags=lanczos",
    quality: '85',
  },
  {
    name: 'bosses',
    dir: path.join(ROOT, 'src', 'assets', 'bosses'),
    exts: ['.png'],
    vf: 'scale=512:512:flags=lanczos',
    quality: '85',
  },
  {
    name: 'worlds',
    dir: path.join(ROOT, 'src', 'assets', 'worlds'),
    exts: ['.jpg', '.jpeg', '.png'],
    vf: 'scale=1600:900:flags=lanczos',
    quality: '82',
  },
];

let totalBefore = 0;
let totalAfter = 0;
const toDelete = [];
const rows = [];

for (const group of GROUPS) {
  if (!fs.existsSync(group.dir)) continue;
  const files = fs.readdirSync(group.dir);

  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (!group.exts.includes(ext)) continue;

    const inputPath = path.join(group.dir, file);
    const baseName = path.basename(file, ext);
    const outputPath = path.join(group.dir, `${baseName}.webp`);
    const beforeBytes = fs.statSync(inputPath).size;

    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-i',
        inputPath,
        '-vf',
        group.vf,
        '-c:v',
        'libwebp',
        '-quality',
        group.quality,
        '-compression_level',
        '6',
        outputPath,
      ],
      { stdio: 'pipe' },
    );

    if (!fs.existsSync(outputPath)) {
      throw new Error(`Expected output missing: ${outputPath}`);
    }
    const afterBytes = fs.statSync(outputPath).size;
    if (afterBytes <= 1000) {
      throw new Error(`Generated WebP is unexpectedly small (${afterBytes} bytes): ${outputPath}`);
    }

    totalBefore += beforeBytes;
    totalAfter += afterBytes;
    toDelete.push(inputPath);
    rows.push({
      group: group.name,
      file: `${baseName}.webp`,
      beforeKB: (beforeBytes / 1024).toFixed(1),
      afterKB: (afterBytes / 1024).toFixed(1),
    });
  }
}

for (const oldPath of toDelete) {
  fs.unlinkSync(oldPath);
}

console.table(rows);
console.log(
  `Total before: ${(totalBefore / (1024 * 1024)).toFixed(2)} MB -> Total after: ${(
    totalAfter /
    (1024 * 1024)
  ).toFixed(2)} MB`,
);
