const { test, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spark-auth-off-limit-'));
process.env.NODE_ENV = 'production';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_DISABLED = '0';
delete process.env.AUTH_USER;
delete process.env.AUTH_PASS;
process.env.AUTH_RATE_LIMIT = '5';
process.env.TRUST_PROXY = 'loopback';
process.env.DB_PATH = path.join(tmpDir, 'test.db');
const wake = mock.method(require('../src/services/wolSender'), 'sendWakeOnLan', async () => {});
const { app } = require('../src/server');
const { closeDb } = require('../src/services/db');
const store = require('../src/services/deviceStore');
const request = require('supertest');

after(() => {
  closeDb();
  mock.restoreAll();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('without Basic Auth, repeated 404s and the app shell stay available', async () => {
  const ip = '198.51.100.20';
  await request(app).get('/').set('X-Forwarded-For', ip).expect(200);
  await request(app).get('/favicon.ico').set('X-Forwarded-For', ip).expect(200);
  await request(app).get('/apple-touch-icon.png').set('X-Forwarded-For', ip).expect(200);
  for (let i = 0; i < 10; i++) {
    const res = await request(app).get(`/fichier-inexistant-${i}.txt`).set('X-Forwarded-For', ip);
    assert.equal(res.status, 404);
    assert.doesNotMatch(res.text, /Trop d'échecs/);
  }
  await request(app).get('/').set('X-Forwarded-For', ip).expect(200);
});

test('without Basic Auth, invalid wake tokens are still rate limited', async () => {
  store.createDevice({ name: 'pc-public', mac: 'aa:bb:cc:dd:ee:20' });
  const ip = '198.51.100.21';
  for (let i = 0; i < 5; i++) {
    const res = await request(app)
      .get(`/wake/pc-public?token=invalide-${i}`)
      .set('X-Forwarded-For', ip);
    assert.equal(res.status, 401);
  }
  const limited = await request(app)
    .get('/wake/pc-public?token=invalide-6')
    .set('X-Forwarded-For', ip);
  assert.equal(limited.status, 429);
  assert.match(limited.body.message, /Trop d'échecs d'authentification/);
  assert.equal(wake.mock.callCount(), 0);
});
