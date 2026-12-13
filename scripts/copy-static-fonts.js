#!/usr/bin/env node
// Le bundle `static.css` (page hors ligne et pages de réveil) référence les
// polices via `./files/…`, alors que Vite hache celles du bundle principal.
// On copie donc les fontes Geist à côté de `static.css`.
const { copyFileSync, mkdirSync, readdirSync } = require('node:fs');
const path = require('node:path');

const distDir = path.resolve(__dirname, '../dist');
const sourceDir = path.resolve(__dirname, '../node_modules/@fontsource-variable/geist/files');
const targetDir = path.join(distDir, 'files');

mkdirSync(targetDir, { recursive: true });
const fonts = readdirSync(sourceDir).filter((file) => /^geist-.*-wght-normal\.woff2$/.test(file));
for (const file of fonts) {
  copyFileSync(path.join(sourceDir, file), path.join(targetDir, file));
}
console.log(`Fontes statiques: ${fonts.length} fichiers.`);
