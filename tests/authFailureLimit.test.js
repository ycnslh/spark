const { test, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spark-auth-limit-'));
process.env.NODE_ENV = 'production';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_DISABLED = '0';
process.env.AUTH_USER = 'admin';
process.env.AUTH_PASS = 'secret';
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

const withAuth = (req) => req.auth('admin', 'secret');

test('repeated 404s never consume the authentication failure limit', async () => {
  const ip = '203.0.113.10';
  for (let i = 0; i < 10; i++) {
    const res = await withAuth(
      request(app).get(`/fichier-inexistant-${i}.txt`).set('X-Forwarded-For', ip)
    );
    assert.equal(res.status, 404);
    assert.doesNotMatch(res.text, /Trop d'échecs/);
  }
  await withAuth(request(app).get('/api/devices').set('X-Forwarded-For', ip)).expect(200);
});

test('403 origin failures are validation errors, not authentication failures', async () => {
  const ip = '203.0.113.11';
  for (let i = 0; i < 10; i++) {
    const res = await withAuth(
      request(app)
        .post('/api/wake/aa:bb:cc:dd:ee:01')
        .set('X-Forwarded-For', ip)
        .set('Host', 'spark.local')
    );
    assert.equal(res.status, 403);
    assert.match(res.body.message, /Origin/);
  }
  // Le premier vrai échec d'authentification repart de zéro : aucun 429.
  const wrong = await request(app)
    .get('/api/devices')
    .auth('admin', 'wrong')
    .set('X-Forwarded-For', ip);
  assert.equal(wrong.status, 401);
});

test('six wrong Basic Auth attempts hit the failure limit for that IP only', async () => {
  const ip = '203.0.113.12';
  for (let i = 0; i < 5; i++) {
    const res = await request(app)
      .get('/api/devices')
      .auth('admin', 'wrong')
      .set('X-Forwarded-For', ip);
    assert.equal(res.status, 401);
  }
  const limited = await request(app)
    .get('/api/devices')
    .auth('admin', 'wrong')
    .set('X-Forwarded-For', ip);
  assert.equal(limited.status, 429);
  assert.match(limited.body.message, /Trop d'échecs d'authentification/);

  // Même un mot de passe correct reste bloqué pendant la fenêtre.
  const blocked = await withAuth(request(app).get('/api/devices').set('X-Forwarded-For', ip));
  assert.equal(blocked.status, 429);

  await withAuth(request(app).get('/api/devices').set('X-Forwarded-For', '203.0.113.13')).expect(
    200
  );
});

test('six invalid wake tokens hit the failure limit without sending a wake', async () => {
  store.createDevice({ name: 'pc-limit', mac: 'aa:bb:cc:dd:ee:10' });
  const ip = '203.0.113.14';
  for (let i = 0; i < 5; i++) {
    const res = await request(app)
      .get(`/wake/pc-limit?token=invalide-${i}`)
      .set('X-Forwarded-For', ip);
    assert.equal(res.status, 401);
  }
  const limited = await request(app)
    .get('/wake/pc-limit?token=invalide-6')
    .set('X-Forwarded-For', ip);
  assert.equal(limited.status, 429);
  assert.match(limited.body.message, /Trop d'échecs d'authentification/);
  assert.equal(wake.mock.callCount(), 0);
});
