const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const wolRepeatDelayMs = Number(process.env.WOL_REPEAT_DELAY_MS ?? 2000);
const sseMaxClients = Number(process.env.SSE_MAX_CLIENTS ?? 20);

// Entier strict => nombre de sauts ; sinon valeur Express telle quelle (loopback, CIDR, liste).
// parseInt seul transformait « 172.16.0.0/12 » en 172 sauts de confiance.
function parseTrustProxy(raw) {
  const value = raw?.trim();
  if (!value || value === '0' || value === 'false') return 0;
  if (value === 'true') return true;
  if (/^\d+$/.test(value)) return parseInt(value, 10);
  return value;
}

if (process.env.REQUIRE_AUTH === 'true' && !(process.env.AUTH_USER && process.env.AUTH_PASS)) {
  throw new Error('REQUIRE_AUTH=true : AUTH_USER et AUTH_PASS doivent être renseignés.');
}

if (process.env.NODE_ENV === 'production' && process.env.AUTH_PASS === 'changeme') {
  throw new Error('AUTH_PASS=changeme est interdit en production. Configurez un mot de passe sûr.');
}

module.exports = {
  rootDir,
  port: parseInt(process.env.PORT, 10) || 3000,
  // Build Vite (index.html, assets hachés, sw.js, manifest, page hors ligne).
  publicDir: process.env.PUBLIC_DIR || path.join(rootDir, 'dist'),
  dataDir: path.join(rootDir, 'data'),
  dbPath: process.env.DB_PATH || path.join(rootDir, 'data', 'spark.db'),
  legacyCsvPath: path.join(rootDir, 'devices.csv'),
  auth: {
    user: process.env.AUTH_USER || null,
    pass: process.env.AUTH_PASS || null,
  },
  logLevel: process.env.LOG_LEVEL || 'info',
  wol: {
    broadcast: process.env.WOL_BROADCAST?.trim() || null,
    allInterfaces: process.env.WOL_ALL_INTERFACES !== 'false',
    repeatDelayMs:
      Number.isInteger(wolRepeatDelayMs) && wolRepeatDelayMs >= 0 ? wolRepeatDelayMs : 2000,
    port: parseInt(process.env.WOL_PORT, 10) || 9,
  },
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  wakeRateLimit: {
    windowMs: 60 * 1000,
    max: parseInt(process.env.WAKE_RATE_LIMIT, 10) || 10,
  },
  authRateLimit: {
    windowMs: 60 * 1000,
    max: parseInt(process.env.AUTH_RATE_LIMIT, 10) || 5,
  },
  pingTimeoutMs: 60_000,
  pingIntervalMs: 5_000,
  statusPollMs: 30_000,
  scheduler: {
    enabled: process.env.SCHEDULER_ENABLED !== 'false',
    timeZone: process.env.SCHEDULER_TZ?.trim() || undefined,
  },
  sseMaxClients: Number.isSafeInteger(sseMaxClients) && sseMaxClients > 0 ? sseMaxClients : 20,
};
