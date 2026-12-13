// Inspect the signed archive and exercise its unmodified HTML with a simulated Android bridge.
const pw = require('playwright'),
  path = require('path'),
  fs = require('fs'),
  assert = require('node:assert/strict');
(async () => {
  const b = await pw.chromium.launch({ channel: 'msedge', headless: true });
  const zip = require('../src/vendor/jszip.js');
  const apk = await zip.loadAsync(fs.readFileSync(process.argv[2] || '交付/护研智核 1.4.apk'));
  const real = path.resolve('build/android-smoke');
  fs.mkdirSync(real, { recursive: true });
  assert(!apk.file('assets/ui/qa.js'));
  assert(!Object.keys(apk.files).some((name) => name.includes('\\')));
  assert(apk.file('classes.dex'));
  const origin = await apk.file('assets/auth.txt').async('string');
  assert(origin === 'http://127.0.0.1:18787' || origin.startsWith('https://'));
  try {
    const page = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    page.setDefaultTimeout(7000);
    const errors = [],
      calls = [];
    let session = false,
      state = '',
      saved = 0;
    const account = { phone: '13800000000' };
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.warn(e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url()),
        name = url.pathname === '/' ? 'index.html' : path.basename(url.pathname);
      const file = apk.file('assets/ui/' + name);
      if (url.hostname !== 'app.nurseseed.invalid' || !file) {
        errors.push('Missing: ' + name);
        return route.abort();
      }
      const mime = {
        '.jpg': 'image/jpeg',
        '.png': 'image/png',
        '.svg': 'image/svg+xml',
        '.html': 'text/html',
        '.css': 'text/css',
        '.js': 'text/javascript',
      };
      return route.fulfill({ body: await file.async('nodebuffer'), contentType: mime[path.extname(name)] });
    });
    await page.exposeFunction('simulate', async (str) => {
      assert.equal(typeof str, 'string');
      const req = JSON.parse(str),
        { id, op } = req;
      calls.push(op);
      let value;
      switch (op) {
        case 'export': {
          assert(req.name.endsWith('.pptx'));
          const deck = await zip.loadAsync(req.data, { base64: true });
          assert(deck.file('ppt/slides/slide14.xml'));
          assert(deck.file('ppt/theme/theme2.xml'));
          value = true;
          break;
        }
        case 'login':
          assert.equal(req.phone, account.phone);
          assert(!Object.hasOwn(req, 'code'));
          session = true;
        case 'session':
          value = session ? { ...account, authenticated: true } : { authenticated: false };
          break;
        case 'init':
          assert(session);
          value = { test: false, hasKey: false, state };
          break;
        case 'save':
          assert(session);
          assert(Array.isArray(JSON.parse(req.state).projects));
          state = req.state;
          saved++;
          value = true;
          break;
        case 'logout':
          session = false;
          value = true;
          break;
        default:
          throw new Error('unknown ' + op);
      }
      return { id, value };
    });
    await page.addInitScript(() => {
      window.NurseSeedAndroid = {
        postMessage(message) {
          window.simulate(message).then((reply) => window.nurseReceive(reply));
        },
      };
    });
    const snap = async (n) => {
      await page.waitForTimeout(130);
      await page.screenshot({ path: path.join(real, n + '.png') });
    };
    const check = async (title) => {
      const v = await page.evaluate(() =>
        [
          '#access',
          '#root',
          'main',
          '#view',
          '#frame',
          '#bar',
          '#mobileTabs',
          '#modal[open]',
          '#mobileReader[open]',
        ]
          .map((q) => document.querySelector(q))
          .filter(Boolean)
          .filter((e) => e.scrollWidth - e.clientWidth > 3)
          .map((e) => [e.id || e.tagName, e.scrollWidth, e.clientWidth]),
      );
      assert.deepEqual(v, [], title + JSON.stringify(v));
    };
    await page.goto('https://app.nurseseed.invalid/');
    await page.waitForSelector('#signIn:enabled');
    await snap('login');
    await check('login');
    assert.equal(await page.isVisible('#root'), false);
    await page.fill('#account', account.phone);
    assert.equal(await page.locator('#passcode').count(), 0);
    await page.tap('#signIn');
    await page.waitForSelector('#mobileMenu');
    assert.equal(session, true);
    await snap('home');
    await check('home');
    await page.tap('#mobileTabs [data-x="gallery"]');
    await snap('gallery');
    await check('gallery');
    await page.tap('.deckOpen');
    await snap('cover');
    await check('cover');
    for (let i = 0; i < 4; i++) await page.tap('.previewControls button:last-child');
    await snap('preview');
    await check('preview');
    await page.tap('.mobileZoom');
    await snap('zoom');
    await page.evaluate(() => document.body.classList.add('locked'));
    await page.waitForSelector('#mobileReader[open]', { state: 'hidden' });
    await page.evaluate(() => document.body.classList.remove('locked'));
    await page.tap('.mobileZoom');
    await page.tap('[data-read=close]');
    await page.tap('[data-a="useDeck"]');
    await snap('editor');
    await check('editor');
    await page.evaluate('actions.exportSlides()');
    assert(calls.includes('export'));
    await page.evaluate('persist()');
    assert(saved > 0);
    const expected = JSON.parse(state).projects.length;
    await page.reload();
    await page.waitForSelector('#mobileMenu');
    assert.equal(await page.evaluate('S.projects.length'), expected);
    await page.evaluate("go('settings')");
    await snap('settings');
    await check('settings');
    await page.tap('[data-a="logout"]');
    await page.tap('[data-a="confirm"]');
    await page.waitForSelector('#signIn:enabled');
    assert.equal(session, false);
    assert.equal(await page.isVisible('#root'), false);
    for (const width of [360, 440, 800]) {
      await page.setViewportSize({ width, height: width > 500 ? 385 : 780 });
      await check('login-' + width);
      if (width === 360) await snap('login-360');
    }
    console.log({ calls, saved, errors, expected });
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
