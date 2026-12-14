#!/usr/bin/env node
const { readdirSync, readFileSync, statSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const distDir = path.resolve(__dirname, '../dist');
const STATIC_ASSETS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon.ico',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/splash-1170x2532.png',
  '/splash-1290x2796.png',
  '/spark-logo-480.webp',
  '/spark-logo-960.webp',
  '/static.css',
  '/files/geist-latin-wght-normal.woff2',
  '/theme-init.js',
];

function walk(directory, prefix = '') {
  return readdirSync(directory).flatMap((entry) => {
    const absolute = path.join(directory, entry);
    const relative = `${prefix}/${entry}`;
    return statSync(absolute).isDirectory() ? walk(absolute, relative) : [relative];
  });
}

const assets = walk(path.join(distDir, 'assets'))
  .filter((file) => !file.endsWith('.map'))
  .map((file) => `/assets${file}`);

const precache = [...new Set([...STATIC_ASSETS, ...assets])].sort();

for (const asset of precache) {
  readFileSync(path.join(distDir, asset.slice(1)));
}

writeFileSync(
  path.join(distDir, 'precache-manifest.json'),
  `${JSON.stringify(precache, null, 2)}\n`
);

console.log(`Precache: ${precache.length} fichiers.`);
