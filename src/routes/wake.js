const express = require('express');
const store = require('../services/deviceStore');
const { performWake } = require('../services/wakeService');
const { isValidMac } = require('../utils/mac');
const { renderPage, escapeHtml } = require('../utils/html');
const { wakeRateLimiter } = require('../middleware/rateLimit');
const { sameOrigin } = require('../middleware/sameOrigin');
const logger = require('../utils/logger');
const tokenStore = require('../services/tokenStore');

const router = express.Router();
const requireSameOrigin = sameOrigin();

router.post('/api/wake/:mac', requireSameOrigin, wakeRateLimiter, async (req, res) => {
  const { mac } = req.params;
  if (!isValidMac(mac)) {
    return res.status(400).json({ success: false, message: 'Adresse MAC invalide' });
  }
  const device = store.findByMac(mac);
  if (!device) {
    return res.status(404).json({ success: false, message: 'Appareil non trouvé' });
  }
  try {
    await performWake(device, req.authUser || req.ip);
    return res.json({ success: true, message: `Paquet WoL envoyé à ${device.mac}` });
  } catch (err) {
    store.recordWake({ deviceId: device.id, triggeredBy: req.authUser || req.ip, success: false });
    logger.error('Wake failed', { mac, error: err.message });
    return res
      .status(500)
      .json({ success: false, message: "Erreur lors de l'envoi du paquet WoL" });
  }
});

router.get(
  '/wake/:deviceId',
  (req, res, next) => {
    if (req.wakeToken) return next();
    return requireSameOrigin(req, res, next);
  },
  wakeRateLimiter,
  async (req, res) => {
    const device = req.wakeDevice || store.findByNameOrMac(req.params.deviceId);
    if (!device) {
      const page = renderPage({
        title: 'Erreur',
        status: 404,
        body: `<h1 class="text-3xl font-semibold tracking-tight">Erreur</h1><p class="text-destructive">Appareil "${escapeHtml(req.params.deviceId)}" non trouvé</p>`,
      });
      return res.status(page.status).send(page.html);
    }
    const triggeredBy = req.wakeToken
      ? `token:${req.wakeToken.label || req.wakeToken.id}`
      : req.authUser || req.ip;
    if (req.wakeToken) {
      tokenStore.markUsed(req.wakeToken.id);
      res.set('Cache-Control', 'no-store');
    }
    try {
      await performWake(device, triggeredBy);
      const page = renderPage({
        title: 'Réveil envoyé',
        body: `<h1 class="text-3xl font-semibold tracking-tight">Succès</h1>
        <p class="inline-flex w-fit items-center gap-2 rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">Signal de réveil envoyé</p>
        <div class="grid gap-2 rounded-xl border bg-card p-4 text-card-foreground shadow-sm">
          <p><strong>Appareil :</strong> ${escapeHtml(device.name)}</p>
          <p><strong>Adresse MAC :</strong> ${escapeHtml(device.mac)}</p>
        </div>`,
      });
      res.send(page.html);
    } catch (err) {
      store.recordWake({ deviceId: device.id, triggeredBy, success: false });
      const page = renderPage({
        title: 'Erreur',
        status: 500,
        body: `<h1 class="text-3xl font-semibold tracking-tight">Erreur</h1><p class="text-destructive">${escapeHtml(err.message)}</p>`,
      });
      res.status(page.status).send(page.html);
    }
  }
);

module.exports = router;
