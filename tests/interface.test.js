const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { readPrecacheAssets } = require('../src/routes/serviceWorker');

const distDir = path.resolve(__dirname, '../dist');
const read = (name) => fs.readFileSync(path.join(distDir, name), 'utf8');
const precache = readPrecacheAssets(distDir);
const exists = (name) => fs.existsSync(path.join(distDir, name));

for (const file of ['index.html', 'offline.html']) {
  test(`${file}: French landmarks, skip link and same-origin CSP-compatible assets`, () => {
    const html = read(file);
    assert.match(html, /<html lang="fr">/);
    assert.match(html, /href="#main-content"/);
    if (file === 'offline.html') assert.match(html, /<main[^>]*id="main-content"/);
    else assert.match(html, /<div id="root"><\/div>/);
    assert.doesNotMatch(html, /<style\b|\sstyle=|\son\w+=|cdnjs|https?:\/\//i);
    for (const script of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      assert.match(script[1], /src="/);
      assert.equal(script[2].trim(), '');
    }
    for (const match of html.matchAll(/(?:src|href)="(\/[^"#?]+)(?:#[^"]*)?"/g)) {
      if (match[1].startsWith('/api/')) continue;
      assert.ok(exists(match[1]), `Missing built asset ${match[1]}`);
      assert.ok(precache.includes(match[1]), `Precache missing ${match[1]}`);
    }
  });
}

test('the React app exposes the main landmark targeted by the skip link', () => {
  const app = fs.readFileSync(path.resolve(__dirname, '../web/src/App.tsx'), 'utf8');
  assert.match(app, /<main\s+id="main-content"/);
});

test('the precache manifest contains only same-origin static files and never the app shell', () => {
  assert.equal(precache.includes('/'), false);
  assert.equal(precache.includes('/index.html'), false);
  assert.equal(precache.includes('/sw.js'), false);
  assert.ok(precache.includes('/offline.html'));
  assert.ok(precache.includes('/static.css'));
  assert.ok(precache.includes('/theme-init.js'));
  for (const asset of precache) {
    assert.match(asset, /^\//);
    assert.ok(exists(asset), `Missing precached asset ${asset}`);
  }
});

test('the brand banner uses precached logo variants with explicit dimensions', () => {
  const banner = fs.readFileSync(
    path.resolve(__dirname, '../web/src/components/brand-banner.tsx'),
    'utf8'
  );
  assert.match(banner, /alt="Spark, Network Wake Systems"/);
  assert.match(banner, /const LOGO_WIDTH = 960;/);
  assert.match(banner, /const LOGO_HEIGHT = 209;/);
  assert.match(banner, /fetchPriority="high"/);
  for (const asset of ['/spark-logo-480.webp', '/spark-logo-960.webp']) {
    assert.ok(exists(asset), `Missing logo asset ${asset}`);
    assert.ok(precache.includes(asset), `Precache missing ${asset}`);
  }
});

test('the theme is applied before paint and follows the system by default', () => {
  const script = read('theme-init.js');
  function harness({ dark = false, saved = null, blocked = false } = {}) {
    const state = { dark: false, colorScheme: '', meta: '' };
    const root = {
      classList: {
        toggle(name, force) {
          if (name === 'dark') state.dark = force;
        },
      },
      style: {},
    };
    vm.runInNewContext(script, {
      window: { matchMedia: () => ({ matches: dark }) },
      localStorage: {
        getItem() {
          if (blocked) throw new Error('Blocked');
          return saved;
        },
      },
      document: {
        documentElement: root,
        querySelector: () => ({
          setAttribute: (_name, value) => {
            state.meta = value;
          },
        }),
      },
    });
    state.colorScheme = root.style.colorScheme;
    return state;
  }

  assert.deepEqual(harness({ dark: true }), {
    dark: true,
    colorScheme: 'dark',
    meta: '#050b10',
  });
  assert.deepEqual(harness({ saved: 'light', dark: true }), {
    dark: false,
    colorScheme: 'light',
    meta: '#f1f8fb',
  });
  assert.equal(harness({ saved: 'dark' }).dark, true);
  assert.equal(harness({ saved: 'system', dark: true }).dark, true);
  assert.equal(harness({ saved: 'invalide', dark: false }).dark, false);
  assert.equal(harness({ blocked: true, dark: true }).dark, true);
});

test('both Tailwind bundles expose the shadcn token contract', () => {
  const mainCss = fs
    .readdirSync(path.join(distDir, 'assets'))
    .find((file) => file.endsWith('.css') && file.startsWith('index-'));
  assert.ok(mainCss);
  for (const css of [`assets/${mainCss}`, 'static.css']) {
    const content = read(css);
    for (const token of ['--background', '--foreground', '--primary', '--ring', '--radius']) {
      assert.ok(content.includes(token), `${css} missing ${token}`);
    }
    assert.match(content, /\.dark\b/);
  }
});
