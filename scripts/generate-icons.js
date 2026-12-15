#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const iconsDir = path.join(__dirname, '../public/icons');
const svgPath = path.join(iconsDir, 'icon.svg');

const sizes = [
  { name: 'icon-16.png', size: 16 },
  { name: 'icon-32.png', size: 32 },
  { name: 'icon-192.png', size: 192, square: true },
  { name: 'icon-512.png', size: 512 },
  { name: 'apple-touch-icon.png', size: 180, square: true },
];

function writeFavicon(entries) {
  // ICO directory header and fixed-width entries followed by each PNG payload.
  const directory = Buffer.alloc(6 + entries.length * 16);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(entries.length, 4);
  let offset = directory.length;

  entries.forEach(({ size, png }, index) => {
    const entry = 6 + index * 16;
    directory[entry] = size;
    directory[entry + 1] = size;
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });

  fs.writeFileSync(
    path.join(iconsDir, '../favicon.ico'),
    Buffer.concat([directory, ...entries.map(({ png }) => png)]),
  );
}

async function generateIcons() {
  console.log('Generating icons from SVG...');
  const svg = fs.readFileSync(svgPath, 'utf8');
  const roundedSvg = Buffer.from(svg);
  // Apple and maskable icons let the operating system apply its own frame.
  const squareSvg = Buffer.from(svg.replace('rx="3"', 'rx="0"'));
  const faviconEntries = [];

  for (const { name, size, square } of sizes) {
    const png = await sharp(square ? squareSvg : roundedSvg)
      .resize(size, size)
      .png()
      .toBuffer();
    fs.writeFileSync(path.join(iconsDir, name), png);
    if (size === 16 || size === 32) faviconEntries.push({ size, png });
    console.log(`  Created ${name} (${size}x${size})`);
  }

  writeFavicon(faviconEntries);
  console.log('  Created favicon.ico');
}

generateIcons().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
