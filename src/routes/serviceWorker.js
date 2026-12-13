const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');

// Le manifeste est produit après le build Vite (assets hachés compris).
function readPrecacheAssets(publicDir) {
  return JSON.parse(readFileSync(path.join(publicDir, 'precache-manifest.json'), 'utf8'));
}

// Snapshot au démarrage : aucune lecture disque ni recalcul par requête.
function createServiceWorkerHandler(publicDir) {
  const template = readFileSync(path.join(publicDir, 'sw.js'), 'utf8');
  const precacheAssets = readPrecacheAssets(publicDir);
  const hash = createHash('sha256').update(template);
  for (const asset of precacheAssets) {
    const content = readFileSync(path.join(publicDir, asset.slice(1)));
    hash.update(JSON.stringify([asset, content.length])).update(content);
  }
  const version = hash.digest('hex').slice(0, 16);
  const script = template
    .replace('__SPARK_CACHE_VERSION__', version)
    .replace('/* __SPARK_PRECACHE_ASSETS__ */ []', JSON.stringify(precacheAssets));

  return (_req, res) => {
    res.set('Cache-Control', 'no-cache').type('application/javascript').send(script);
  };
}

module.exports = { createServiceWorkerHandler, readPrecacheAssets };
