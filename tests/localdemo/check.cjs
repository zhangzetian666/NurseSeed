// Tests the actual Windows launcher using a fresh, private profile. Never touch the active user's server.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const readline = require('node:readline');
const host = 'http://127.0.0.1:18988';
const api = 'http://127.0.0.1:18987';
const phone = '13900000000';
const executable = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(__dirname, '../../交付/本机联调 1.7/护研智核管理后台.exe');
const password = () => crypto.randomBytes(24).toString('base64url');

async function withBackend(profile, test) {
  const child = spawn(executable, ['--no-open', '--test-profile', profile, '--test-port', '18988'], {
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true,
  });
  const exited = once(child, 'exit');
  try {
    const lines = readline.createInterface({ input: child.stdout });
    for await (const line of lines) {
      if (line.includes(host + '/admin')) return await test();
    }
    throw Error('后台未能启动，请确认 18987 和 18988 端口可用');
  } finally {
    if (child.exitCode === null) child.stdin.end('stop\n');
    const [code] = await exited;
    assert.equal(code, 0);
  }
}

async function verify() {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--disable-background-networking', '--no-first-run', '--disable-sync'],
  });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'NurseSeed-AdminTest-'));
  try {
    const adminPage = async () => {
      const tab = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1366, height: 850 } });
      tab.setDefaultTimeout(6500);
      await tab.route('**/*', (r) =>
        new URL(r.request().url()).origin === host ? r.continue() : r.abort(),
      );
      return tab;
    };
    const page = await adminPage(),
      req = page.request;
    const submit = async (selector, tab = page) =>
      Promise.all([tab.waitForEvent('load'), tab.locator(selector).first().click()]);
    const adminLogin = async (name, pass, tab = page) => {
      await tab.goto(host + '/admin');
      await tab.fill('[name=username]', name);
      await tab.fill('[name=password]', pass);
      await submit('form[action="/admin/login"] button', tab);
    };
    const find = async (query) => {
      await page.fill('input[name=query]', query);
      await submit('.toolbar button[value=search]');
    };
    const login = (n, number = phone) =>
      req.post(api + '/api/login', {
        data: {
          phone: number,
          deviceId: String(n).repeat(32),
          deviceName: '演示设备' + n,
          platform: n === 1 ? 'windows' : 'android',
        },
      });
    const session = async (n, token) =>
      (
        await req.post(api + '/api/session', {
          data: { deviceId: String(n).repeat(32) },
          headers: { Authorization: 'Bearer ' + token },
        })
      ).status();
    const checkMiniCode = async (token) => {
      await page.goto(host + '/admin?view=mini-code');
      // Generate a synthetic PNG large enough to catch the old 64 KiB upload limit.
      const png = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 192;
        const context = canvas.getContext('2d', { alpha: false });
        const pixels = context.createImageData(canvas.width, canvas.height);
        for (let i = 0; i < pixels.data.length; i += 65536)
          crypto.getRandomValues(pixels.data.subarray(i, i + 65536));
        context.putImageData(pixels, 0, 0);
        return canvas.toDataURL().split(',')[1];
      });
      const buffer = Buffer.from(png, 'base64');
      assert(buffer.length > 65536);
      await page.setInputFiles('input[name=image]', { name: 'test.png', mimeType: 'image/png', buffer });
      await page.check('input[value=publish]');
      await submit('form[action="/admin/mini-code/upload"] button');
      const deviceId = '2'.repeat(32);
      const headers = { Authorization: 'Bearer ' + token };
      const version = async () => {
        const response = await req.post(api + '/api/session', { headers, data: { deviceId } });
        assert.equal(response.status(), 200);
        return (await response.json()).miniCodeSha;
      };
      const sha256 = await version();
      assert.match(sha256, /^[a-f0-9]{64}$/);
      assert.equal(await page.getAttribute('.code-picture img', 'src'), '/admin/mini-code/' + sha256);
      const fetchCode = () => req.post(api + '/api/mini-code', { headers, data: { deviceId, sha256 } });
      const result = await fetchCode();
      assert.equal(result.status(), 200);
      assert.equal(result.headers()['content-type'], 'image/png');
      assert.equal(crypto.createHash('sha256').update(await result.body()).digest('hex'), sha256);
      await page.click('[popovertarget="remove-code"]');
      await submit('#remove-code button[value=remove]');
      assert.equal(await version(), '');
      assert.equal((await fetchCode()).status(), 404);
    };
    const first = String(crypto.randomInt(1000, 10000)),
      second = password(),
      colleague = 'assistant.admin',
      colleaguePassword = password();
    let lastToken;
    await withBackend(profile, async () => {
      assert.equal((await req.get(api + '/admin')).status(), 404);
      assert.equal((await login(1)).status(), 503);
      assert.equal((await req.post(host + '/api/login')).status(), 403);
      assert.equal((await req.post(host + '/setup', { form: { username: 'other' } })).status(), 403);
      assert.equal(
        (await req.get(host + '/admin', { headers: { Origin: 'https://example.invalid' } })).status(),
        403,
      );
      await page.goto(host + '/admin');
      assert(await page.locator('form[action="/setup"]').isVisible());
      if (process.env.NURSE_UI_DIR)
        await page.screenshot({ path: path.join(process.env.NURSE_UI_DIR, 'admin-setup.png') });
      await page.fill('[name=username]', 'manager');
      await page.fill('[name=password]', first);
      await page.fill('[name=confirm]', first);
      await submit('form[action="/setup"] button');
      assert(await page.locator('form[action="/admin/login"]').isVisible());
      if (process.env.NURSE_UI_DIR)
        await page.screenshot({ path: path.join(process.env.NURSE_UI_DIR, 'admin-login.png') });
      await adminLogin('manager', first);
      await page.click('button[popovertarget=batch]');
      await page.fill('#batch textarea', '13900000001\n13900000002\n13900000001');
      await page.fill('#batch [name=note]', '演示科室');
      await submit('#batch button[value=batch]');
      await find('演示科室');
      assert.equal(await page.locator('article.phones').count(), 2);
      assert.equal((await login(1, '13900000003')).status(), 401);
      const win = (await (await login(1)).json()).token;
      const android = (await (await login(2)).json()).token;
      assert(win && android);
      assert.equal((await login(3)).status(), 409);
      await page.goto(host + '/admin?view=devices');
      assert.equal(await page.locator('article.devices').count(), 2);
      const device = page.locator('article.devices').filter({ hasText: '演示设备1' });
      await device.locator('button[popovertarget]').first().click();
      await submit('section:popover-open button[value=unbind]');
      assert.equal(await session(1, win), 401);
      assert.equal((await login(3)).status(), 200);
      await page.goto(host + '/admin');
      await find(phone);
      await page.click('article.phones button[popovertarget].neutral');
      await submit('section:popover-open button[value=disable]');
      assert.equal(await session(2, android), 401);
      assert.equal((await login(2)).status(), 401);
      await submit('article button[value=enable]');
      assert.equal(await session(2, android), 401);
      lastToken = (await (await login(2)).json()).token;
      assert.equal(await session(2, lastToken), 200);
      await page.goto(host + '/admin?view=settings');
      await page.click('[popovertarget="add-admin"]');
      await page.fill('#add-admin [name=username]', colleague);
      await page.fill('#add-admin [name=password]', colleaguePassword);
      await page.fill('#add-admin [name=confirm_password]', colleaguePassword);
      await page.fill('#add-admin [name=current_password]', first);
      await submit('#add-admin button[value=add]');
      assert.equal(await page.locator('.member').count(), 2);
      if (process.env.NURSE_UI_DIR)
        await page.screenshot({ path: path.join(process.env.NURSE_UI_DIR, 'admin-managers.png') });
      const credentials = page.locator('form[action="/admin/credentials"]');
      await credentials.locator('[name=username]').fill('owner');
      await credentials.locator('[name=current_password]').fill(first);
      await credentials.locator('[name=new_password]').fill(second);
      await credentials.locator('[name=confirm_password]').fill(second);
      await submit('form[action="/admin/credentials"] button');
      assert(await page.locator('form[action="/admin/login"]').isVisible());
    });
    await withBackend(profile, async () => {
      assert.equal((await req.post(host + '/setup', { form: { username: 'other' } })).status(), 404);
      assert.equal(await session(2, lastToken), 200);
      await adminLogin('manager', first);
      assert.equal(await page.locator('article.phones').count(), 0);
      await adminLogin('owner', second);
      await find('演示科室');
      assert.equal(await page.locator('article.phones').count(), 2);
      await checkMiniCode(lastToken);
      // Use an independent browser context so the two administrators do not share cookies.
      const member = await adminPage();
      await adminLogin(colleague, colleaguePassword, member);
      await member.click('[popovertarget=authorize]');
      await member.fill('#authorize [name=phone]', '13900000003');
      await submit('#authorize button[value=authorize]', member);
      assert.equal(await member.locator('article.phones').count(), 1);
      await member.goto(host + '/admin?view=settings');
      assert.equal(await member.locator('form[action="/admin/managers"]').count(), 0);
      assert.equal(await member.locator('form[action="/admin/credentials"] [name=username]').inputValue(), colleague);
      await page.goto(host + '/admin?view=logs');
      assert.equal(await page.locator('.actor').first().textContent(), colleague);
      await page.goto(host + '/admin?view=settings');
      await page.click('[popovertarget^="delete-admin-"]');
      await page.fill('section:popover-open [name=current_password]', second);
      await submit('section:popover-open button[value=delete]');
      assert.equal(await page.locator('.member').count(), 1);
      await member.goto(host + '/admin');
      assert(await member.locator('form[action="/admin/login"]').isVisible());
      await member.close();
      await page.goto(host + '/admin');
      await find('13900000003');
      assert.equal(await page.locator('article.phones').count(), 1);
      await page.goto(host + '/admin?view=devices');
      assert.equal(await page.locator('article.devices').count(), 2);
      await page.goto(host + '/admin?view=logs');
      const log = await page.locator('main').innerText();
      assert(log.includes('修改管理员') && log.includes('删除管理员') && !log.includes(phone));
      await submit('.profile form[action="/admin/logout"] button');
      assert(await page.locator('form[action="/admin/login"]').isVisible());
    });
    for (const file of ['settings.dpapi', 'accounts.sqlite3']) {
      const bytes = fs.readFileSync(path.join(profile, file));
      for (const term of [phone, first, second, colleaguePassword, lastToken, '演示科室'])
        assert(!bytes.includes(term));
    }
    console.log(
      '本机后台 EXE 通过首次设置、多管理员与权限隔离、改密、手机号登录、批量授权、设备限制、下线、重启持久化、小程序码上传与同步、日志脱敏测试。',
    );
  } finally {
    await browser.close();
    if (
      path.dirname(profile) === path.resolve(os.tmpdir()) &&
      path.basename(profile).startsWith('NurseSeed-AdminTest-')
    )
      fs.rmSync(profile, { recursive: true, force: true });
  }
}
verify().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
