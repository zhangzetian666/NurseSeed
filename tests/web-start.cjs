// Run separately from tests/web.cjs. Both use the same isolated HTTPS fixture port.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');

const origin = 'https://127.0.0.1:18996';
const url = origin + '/app/';

function apiResponse(page, operation) {
  return page.waitForResponse((response) =>
    response.request().method() === 'POST' && response.url() === origin + '/api/web/' + operation,
  );
}

async function workspaceReady(page) {
  await page.waitForSelector('#root:not([inert]):visible');
  await page.waitForSelector('[data-a="sample"]:visible');
}

async function check(browser) {
  const page = await browser.newPage({
    ignoreHTTPSErrors: true,
    viewport: { width: 1376, height: 858 },
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(10000);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let failWorkspace = true;
  let failSession = false;
  let workspaceFailures = 0;
  let sessionFailures = 0;
  let loginPosts = 0;
  let pptRequests = 0;
  const blockedOrigins = new Set();
  await page.route('**/*', async (route) => {
    const request = route.request();
    const target = new URL(request.url());
    if (target.origin !== origin) {
      blockedOrigins.add(target.origin);
      return route.abort();
    }
    if (target.pathname.endsWith('/workspace.js')) {
      await held;
      if (failWorkspace) {
        workspaceFailures++;
        return route.abort('failed');
      }
    }
    if (target.pathname.endsWith('/pptxgenjs.js')) pptRequests++;
    if (request.method() === 'POST') {
      if (target.pathname === '/api/web/login') loginPosts++;
      if (target.pathname === '/api/web/session' && failSession) {
        sessionFailures++;
        return route.abort('internetdisconnected');
      }
    }
    return route.continue();
  });

  try {
    // Do not wait for "load": a pending script may postpone that event indefinitely.
    await page.goto(url, { waitUntil: 'commit' });
    await page.waitForSelector('#signIn:enabled');
    await page.fill('#account', '13900000000');
    const [login] = await Promise.all([apiResponse(page, 'login'), page.click('#signIn')]);
    assert.equal(login.status(), 200);
    // Fail every workspace request, whether prefetched or deferred until after login.
    release();
    await page.waitForSelector('#recheck:enabled');
    assert(workspaceFailures > 0, 'Expected a failed workspace download');
    assert.equal(await page.locator('#root').isVisible(), false);

    failWorkspace = false;
    const [script] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/workspace.js')),
      page.click('#recheck'),
    ]);
    assert.equal(script.status(), 200);
    await workspaceReady(page);

    // Preserve the authenticated cookie and browser storage across a fresh startup.
    failSession = true;
    await page.reload({ waitUntil: 'commit' });
    await page.waitForSelector('#recheck:enabled');
    assert(sessionFailures > 0, 'Expected an interrupted session POST');
    assert.equal(await page.locator('#root').isVisible(), false);
    failSession = false;
    const [session] = await Promise.all([apiResponse(page, 'session'), page.click('#recheck')]);
    assert.equal(session.status(), 200);
    await workspaceReady(page);
    assert.equal(loginPosts, 1, 'Recovery should reuse the existing session');
    assert.equal(pptRequests, 0, 'PPT export code should not load during startup');
    assert.deepEqual([...blockedOrigins], []);
  } finally {
    release();
  }
}

async function run() {
  const server = spawn(process.env.PYTHON || 'python', ['tests/web_fixture.py'], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const done = once(server, 'exit');
  let browser;
  try {
    const [line] = await Promise.race([once(server.stdout, 'data'), done]);
    assert.equal(line?.toString().trim(), 'READY', 'Could not start the local fixture on port 18996');
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    await check(browser);
    console.log('PASS Login during delayed loading, workspace recovery and session retry.');
  } finally {
    if (server.exitCode === null) server.stdin.end('stop\n');
    if (browser) await browser.close();
    await done;
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
