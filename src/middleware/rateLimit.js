const rateLimit = require('express-rate-limit');
const config = require('../config');

const noop = (_req, _res, next) => next();
const isTest = process.env.NODE_ENV === 'test' || process.env.RATE_LIMIT_DISABLED === '1';

function makeLimiter(opts) {
  if (isTest) return noop;
  return rateLimit({ standardHeaders: true, legacyHeaders: false, ...opts });
}

const wakeRateLimiter = makeLimiter({
  windowMs: config.wakeRateLimit.windowMs,
  max: config.wakeRateLimit.max,
  message: { success: false, message: 'Trop de requêtes, réessaie dans une minute.' },
});

const writeLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: { success: false, message: 'Trop de requêtes.' },
});

// Limiteur d'échecs d'authentification : seuls les refus réellement émis par
// challenge() (Basic Auth ou jeton /wake/<nom>?token=…) incrémentent le
// compteur. Un compteur dédié, alimenté au moment du refus, évite de compter
// les 404 de fichiers statiques, les 400 de validation ou les 403 d'origine,
// et ne peut pas être atteint par un pic de requêtes réussies en parallèle
// (contrairement à skipSuccessfulRequests, décrémenté après la réponse).
function createAuthFailureLimiter({ windowMs, max, message }) {
  if (isTest) return noop;

  const store = new rateLimit.MemoryStore();
  store.init({ windowMs });
  const keyFor = (req) => rateLimit.ipKeyGenerator(req.ip);

  return (req, res, next) => {
    const key = keyFor(req);
    return store
      .get(key)
      .then((client) => {
        if (client && client.totalHits >= max) {
          const retryAfter = Math.max(
            1,
            Math.ceil((client.resetTime.getTime() - Date.now()) / 1000)
          );
          res.set('Retry-After', String(retryAfter));
          return res.status(429).json({ success: false, message });
        }
        // Appelé par challenge() uniquement lorsqu'une authentification échoue.
        res.locals.recordAuthFailure = () => store.increment(key);
        return next();
      })
      .catch(next);
  };
}

const authFailureLimiter = createAuthFailureLimiter({
  windowMs: config.authRateLimit.windowMs,
  max: config.authRateLimit.max,
  message: "Trop d'échecs d'authentification.",
});

module.exports = {
  wakeRateLimiter,
  authFailureLimiter,
  createAuthFailureLimiter,
  writeLimiter,
};
