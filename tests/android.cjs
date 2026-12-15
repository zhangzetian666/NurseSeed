// Inspect the signed archive and exercise its unmodified HTML with a simulated Android bridge.
const pw = require('playwright'),
  path = require('path'),
  fs = require('fs'),
  { createHash } = require('node:crypto'),
  assert = require('node:assert/strict');
(async () => {
  const zip = require('../src/vendor/jszip.js');
  const apk = await zip.loadAsync(fs.readFileSync(process.argv[2] || '交付/护研智核 1.7.apk'));
  const real = path.resolve('build/android-smoke');
  fs.mkdirSync(real, { recursive: true });
  assert(!apk.file('assets/ui/qa.js'));
  for (const file of ['deck-studio.js', 'deck-studio.css']) assert.ok(apk.file('assets/ui/' + file), file);
  const photos =
    fs
      .readFileSync(path.resolve(__dirname, '../src/DeckPhotos.props'), 'utf8')
      .match(/photo-[a-z0-9_-]+\.jpg/g) || [];
  assert.deepEqual(
    Object.keys(apk.files)
      .filter((name) => /^assets\/ui\/.*\.jpg$/i.test(name))
      .sort(),
    photos.map((name) => 'assets/ui/' + name).sort(),
  );
  assert(!Object.keys(apk.files).some((name) => name.includes('\\')));
  assert(apk.file('classes.dex'));
  const origin = await apk.file('assets/auth.txt').async('string');
  assert(origin === 'http://127.0.0.1:18787' || origin.startsWith('https://'));
  const b = await pw.chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    await page.clock.install();
    page.setDefaultTimeout(7000);
    const errors = [],
      calls = [];
    let session = false,
      state = '',
      saved = 0;
    const account = { phone: '13800000000' };
    const images = new Map();
    const advertise = (image) => {
      const hash = createHash('sha256')
        .update(Buffer.from(image.split(',')[1], 'base64'))
        .digest('hex');
      images.set(hash, image);
      account.miniCodeSha = hash;
    };
    const downloads = () => calls.filter((op) => op === 'miniCode').length;
    let failCode = false;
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
        case 'miniCode':
          assert(session && req.sha256 && req.sha256 === account.miniCodeSha);
          assert(images.has(req.sha256));
          if (failCode) return { id, error: '测试下载失败' };
          value = images.get(req.sha256);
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
      window.delivered = { session: 0, miniCode: 0 };
      window.NurseSeedAndroid = {
        postMessage(message) {
          const op = JSON.parse(message).op;
          window.simulate(message).then((reply) => {
            window.nurseReceive(reply);
            if (Object.hasOwn(window.delivered, op)) window.delivered[op]++;
          });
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
    const firstCode = 'data:image/png;base64,' + (await apk.file('assets/ui/buddy.png').async('base64'));
    const nextCode = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      canvas.getContext('2d').fillRect(0, 0, 32, 32);
      return canvas.toDataURL('image/jpeg');
    });
    const thumbnail = '.resourceOpen[data-x="mini"] .qrThumb img';
    const popup = '#modal[open] .qrDetail[data-mini]';
    async function expectImage(selector, src) {
      await page.waitForFunction(
        ([target, expected]) => {
          const img = document.querySelector(target);
          return img?.getAttribute('src') === expected && img.naturalWidth > 0;
        },
        [selector, src],
      );
    }
    async function refresh(periodic = false) {
      const before = await page.evaluate(() => window.delivered.session);
      await page.clock.fastForward(periodic ? 45000 : 1200);
      if (!periodic) await page.evaluate(() => window.nurseResume());
      await page.waitForFunction(
        (n) => window.delivered.session > n && !document.getElementById('signIn').disabled,
        before,
      );
    }
    advertise(firstCode);
    await page.fill('#account', account.phone);
    assert.equal(await page.locator('#passcode').count(), 0);
    await page.tap('#signIn');
    await page.waitForSelector('#mobileMenu');
    assert.equal(session, true);
    await expectImage(thumbnail, firstCode);
    assert.equal(downloads(), 1);
    await snap('home');
    await check('home');
    await refresh(true); // A periodic check with an unchanged hash should not download again.
    assert.equal(downloads(), 1);
    await page.tap('.resourceOpen[data-x="mini"]');
    await page.tap('[data-a="buddyQR"]');
    await expectImage(popup + ' img', firstCode);
    assert.match(await page.innerText(popup), /后台小程序码/);
    advertise(nextCode);
    failCode = true;
    await refresh();
    await page.waitForFunction(() => window.delivered.miniCode === 2);
    await expectImage(popup + ' img', firstCode);
    failCode = false;
    await refresh();
    await expectImage(popup + ' img', nextCode);
    assert.equal(downloads(), 3);
    await refresh();
    assert.equal(downloads(), 3);
    delete account.miniCodeSha; // Legacy servers do not signal removal.
    await refresh();
    await expectImage(popup + ' img', nextCode);
    account.miniCodeSha = '';
    await refresh();
    await expectImage(popup + ' img', 'buddy.png');
    assert.match(await page.innerText(popup), /网页码/);
    assert.equal(downloads(), 3);
    await page.tap('#modal [data-a="close"]');
    await page.tap('#mobileTabs [data-x="home"]');
    await expectImage(thumbnail, 'buddy.png');
    advertise(nextCode);
    await refresh();
    await expectImage(thumbnail, nextCode);
    assert.equal(downloads(), 4);
    await page.tap('#mobileTabs [data-x="gallery"]');
    await snap('gallery');
    await check('gallery');
    await page.selectOption('#galleryKind', '1');
    assert.equal(await page.locator('.deckOpen').count(), 12);
    await page.fill('#deckSearch', '呼叫器');
    assert(await page.locator('.deckOpen[data-x="deck-0-0"]').count());
    await page.fill('#deckSearch', '');
    await page.selectOption('#galleryKind', '0');
    await page.tap('.deckOpen');
    await snap('cover');
    await check('cover');
    await page.tap('[data-a="overviewDeck"]');
    assert.equal(await page.locator('.studioOverview .scene').count(), 14);
    await check('long preview');
    await page.tap('.studioOverview button:nth-child(7)');
    assert(await page.locator('#bigSlide .deckCell').count());
    await page.tap('[data-a="overviewDeck"]');
    await page.tap('.studioOverview button:first-child');
    const beforeExport = await page.evaluate(() => S.projects.length);
    await page.tap('#downloadSample');
    await page.waitForFunction(() => !document.getElementById('downloadSample').disabled);
    assert.equal(calls.filter((s) => s === 'export').length, 1);
    assert.equal(await page.evaluate(() => S.projects.length), beforeExport);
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
    assert.equal(calls.filter((s) => s === 'export').length, 2);
    await page.evaluate(() => actions.slide(3));
    await page.selectOption('#pagePhoto', 'heart');
    assert((await page.locator('#liveDeck img').first().getAttribute('src')).endsWith('photo-heart.jpg'));
    await page.selectOption('#pageKind', 'chart');
    await page.fill('#sb', '项目|当月\n甲|15\n乙|8');
    await page.selectOption('#chartStyle', 'column');
    const column = await page.locator('#liveDeck svg rect').last().getAttribute('height');
    await page.selectOption('#chartStyle', 'bar');
    const bar = await page.locator('#liveDeck svg rect').last().getAttribute('height');
    assert(Number(column) > Number(bar));
    await page.evaluate(() => actions.saveSlide());
    assert.equal(await page.evaluate(() => p.slides[3].chartStyle), 'bar');
    await page.evaluate('persist()');
    assert(saved > 0);
    assert(!state.includes(nextCode) && !state.includes(account.miniCodeSha));
    const expected = JSON.parse(state).projects.length;
    await page.reload();
    await page.waitForSelector('#mobileMenu');
    assert.equal(await page.evaluate('S.projects.length'), expected);
    await page.evaluate("go('settings')");
    await page.waitForSelector('#miniSettings [data-a="buddyQR"]');
    await page.fill('#model', 'unsaved-settings');
    account.miniCodeSha = '';
    await refresh();
    await page.waitForSelector('#miniSettings [data-a="loadMini"]');
    assert.equal(await page.inputValue('#model'), 'unsaved-settings');
    await page.fill('#model', '');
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
