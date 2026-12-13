// Run against the packaged executable only. A fresh browser profile, no external requests.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const assert = require('node:assert/strict');
const readline = require('node:readline');
const host = 'http://127.0.0.1:18787';
const phone = '13900000000';
const executable = path.resolve(__dirname, '../../交付/本机联调/启动授权后台.exe');

async function withBackend(test) {
  const backend = spawn(executable, ['--no-open'], {
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true,
  });
  const exited = once(backend, 'exit');
  try {
    const lines = readline.createInterface({ input: backend.stdout });
    for await (const line of lines) {
      const match = /临时管理口令\s+(\S+)/u.exec(line);
      if (match) return await test(match[1]);
    }
    throw new Error('启动失败，请确认端口 18787 可用。');
  } finally {
    if (backend.exitCode === null) backend.stdin.end('stop\n');
    const [code] = await exited;
    if (code !== 0) throw new Error('后台退出异常');
  }
}

async function verify() {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--disable-background-networking', '--no-first-run', '--disable-sync'],
  });
  try {
    const context = await browser.newContext({ locale: 'zh-CN' });
    const req = context.request;
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === host ? route.continue() : route.abort(),
    );
    const click = async (name) =>
      Promise.all([
        page.waitForEvent('load'),
        page.getByRole('button', { name, exact: true }).first().click(),
      ]);
    const search = async () => {
      await page.fill('input[name=phone]', phone);
      await click('查找');
      assert.equal(await page.locator('article strong').innerText(), phone);
    };
    const issue = async () => {
      await click('生成登录码');
      const code = await page.locator('#code').textContent();
      assert(/^[0-9]{8}$/.test(code));
      return code;
    };
    const login = (n, code) =>
      req.post(host + '/api/login', {
        data: {
          phone,
          code,
          deviceId: String(n).repeat(32),
          deviceName: '演示设备' + n,
          platform: n === 1 ? 'windows' : 'android',
        },
      });
    const session = async (n, token) =>
      (
        await req.post(host + '/api/session', {
          data: { deviceId: String(n).repeat(32) },
          headers: { Authorization: 'Bearer ' + token },
        })
      ).status();
    let previous, lastToken;
    await withBackend(async (password) => {
      previous = password;
      await page.goto(host + '/admin');
      assert.equal((await req.post(host + '/admin/login', { form: { password } })).status(), 403);
      assert.equal(
        (await req.get(host + '/admin', { headers: { Origin: 'https://example.invalid' } })).status(),
        403,
      );
      await page.fill('#password', password);
      await click('登录');
      await search();
      const win = (await (await login(1, await issue())).json()).token;
      assert(win);
      await search();
      const android = (await (await login(2, await issue())).json()).token;
      assert(android);
      await search();
      const code = await issue();
      assert.equal((await login(3, code)).status(), 409);
      await click('解绑并下线');
      assert.equal(await session(1, win), 401);
      assert.equal((await login(3, code)).status(), 200);
      await click('停用并下线');
      assert.equal(await session(2, android), 401);
      await click('重新启用');
      assert.equal(await session(2, android), 401);
      lastToken = (await (await login(2, await issue())).json()).token;
      assert.equal(await session(2, lastToken), 200);
    });
    await withBackend(async (password) => {
      assert(password !== previous);
      assert.equal(await session(2, lastToken), 401);
      await page.goto(host + '/admin');
      await page.fill('#password', password);
      await click('登录');
      await search();
      assert.equal(await page.locator('.device').count(), 0);
      await click('退出管理');
      assert(await page.locator('#password').isVisible());
    });
    console.log('本机联调后台 EXE 测试通过，含浏览器、双端设备、解绑、停用与重启清空。');
  } finally {
    await browser.close();
  }
}

verify().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
