const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

process.env.NODE_ENV = 'test';

const express = require('express');
const request = require('supertest');
const { sameOrigin } = require('../src/middleware/sameOrigin');

const rootDir = path.resolve(__dirname, '..');

function loadConfig(env) {
  const base = { ...process.env, NODE_ENV: 'development' };
  delete base.TRUST_PROXY;
  delete base.REQUIRE_AUTH;
  delete base.AUTH_USER;
  delete base.AUTH_PASS;
  return spawnSync(
    process.execPath,
    ['-e', 'process.stdout.write(JSON.stringify(require("./src/config").trustProxy))'],
    { cwd: rootDir, env: { ...base, ...env }, encoding: 'utf8', timeout: 10_000 }
  );
}

for (const [raw, expected] of [
  [undefined, 0],
  ['', 0],
  ['0', 0],
  ['false', 0],
  ['1', 1],
  ['2', 2],
  ['true', true],
  ['loopback', 'loopback'],
  ['172.16.0.0/12', '172.16.0.0/12'],
  ['loopback, 172.16.0.0/12', 'loopback, 172.16.0.0/12'],
]) {
  test(`TRUST_PROXY=${JSON.stringify(raw)} est interprété comme ${JSON.stringify(expected)}`, () => {
    const env = raw === undefined ? {} : { TRUST_PROXY: raw };
    const result = loadConfig(env);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), expected);
  });
}

test('REQUIRE_AUTH=true refuse de démarrer sans identifiants', () => {
  for (const env of [
    { REQUIRE_AUTH: 'true' },
    { REQUIRE_AUTH: 'true', AUTH_USER: 'admin' },
    { REQUIRE_AUTH: 'true', AUTH_PASS: 'secret' },
  ]) {
    const result = loadConfig(env);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /REQUIRE_AUTH=true/);
  }
});

test('REQUIRE_AUTH=true accepte des identifiants complets, false ne bloque rien', () => {
  assert.equal(
    loadConfig({ REQUIRE_AUTH: 'true', AUTH_USER: 'admin', AUTH_PASS: 'secret' }).status,
    0
  );
  assert.equal(loadConfig({ REQUIRE_AUTH: 'false' }).status, 0);
});

function proxyApp(trustProxy) {
  const app = express();
  if (trustProxy) app.set('trust proxy', trustProxy);
  app.post('/w', sameOrigin(), (req, res) => res.json({ ip: req.ip, proto: req.protocol }));
  return app;
}

test('derrière un proxy de confiance, l’origine HTTPS et l’IP cliente sont reconnues', async () => {
  // supertest se connecte depuis 127.0.0.1 : on le déclare comme proxy de confiance.
  const res = await request(proxyApp('loopback'))
    .post('/w')
    .set('Host', 'spark.example.test')
    .set('Origin', 'https://spark.example.test')
    .set('X-Forwarded-Proto', 'https')
    .set('X-Forwarded-For', '10.5.1.50');
  assert.equal(res.status, 200);
  assert.equal(res.body.proto, 'https');
  assert.equal(res.body.ip, '10.5.1.50');
});

test('sans confiance, des en-têtes X-Forwarded-* forgés sont ignorés', async () => {
  const res = await request(proxyApp(0))
    .post('/w')
    .set('Host', 'spark.example.test')
    .set('Origin', 'https://spark.example.test')
    .set('X-Forwarded-Proto', 'https')
    .set('X-Forwarded-For', '10.5.1.50');
  assert.equal(res.status, 403);
});

test('un client hors plage de confiance ne peut pas imposer son IP', async () => {
  // Plage Docker uniquement : la connexion locale 127.0.0.1 n’en fait pas partie.
  const res = await request(proxyApp('172.16.0.0/12'))
    .post('/w')
    .set('Host', 'spark.example.test')
    .set('Origin', 'http://spark.example.test')
    .set('X-Forwarded-For', '1.2.3.4');
  assert.equal(res.status, 200);
  assert.notEqual(res.body.ip, '1.2.3.4');
});
