// Real browser, cookie-protected HTTPS API, isolated data and predictable literature providers.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const zip = require('../src/vendor/jszip.js');
const url = 'https://127.0.0.1:18996/app/';
const folder = path.resolve('build/web-check');
fs.mkdirSync(folder, { recursive: true });

async function run() {
  const server = spawn(process.env.PYTHON || 'python', ['tests/web_fixture.py'], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const done = once(server, 'exit');
  let browser;
  try {
    assert.equal((await Promise.race([once(server.stdout, 'data'), done]))[0]?.toString().trim(), 'READY');
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const errors = [];
    async function tab(width, height) {
      const page = await browser.newPage({
        ignoreHTTPSErrors: true,
        viewport: { width, height },
        isMobile: width < 600,
        hasTouch: width < 600,
      });
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && !/status of (401|409)/.test(m.text())) errors.push(m.text());
      });
      page.on('request', (r) => {
        if (r.url().startsWith('https:')) {
          assert.equal(new URL(r.url()).origin, new URL(url).origin);
          assert(!r.postData()?.includes('老年住院患者跌倒预防'));
        }
      });
      page.setDefaultTimeout(7500);
      await page.goto(url);
      await page.waitForSelector('#signIn:enabled');
      return page;
    }
    async function snap(page, name) {
      await page.waitForTimeout(180);
      await page.screenshot({ path: path.join(folder, name + '.png') });
      const over = await page.evaluate(() =>
        [...document.querySelectorAll('#access,#root,main,#view,#bar,#frame,#mobileTabs,dialog[open]')]
          .filter((x) => x.scrollWidth - x.clientWidth > 3)
          .map((x) => [x.id || x.tagName, x.clientWidth, x.scrollWidth]),
      );
      assert.deepEqual(over, [], name + ' ' + JSON.stringify(over));
    }
    async function enter(pg, phone = '13900000000') {
      await pg.fill('#account', phone);
      await pg.click('#signIn');
      await pg.waitForSelector('#root:visible');
    }
    const pc = await tab(1376, 858);
    await snap(pc, 'login');
    await pc.fill('#account', '13900000002');
    await pc.click('#signIn');
    await pc.getByText(/手机号未授权/).waitFor();
    await enter(pc);
    const cookie = (await pc.context().cookies()).find((x) => x.name === '__Host-nurse-web');
    assert(cookie?.httpOnly && cookie.secure && cookie.sameSite === 'Strict');
    assert(!(await pc.evaluate(() => document.cookie.includes('nurse-web'))));
    await snap(pc, 'home');
    assert(await pc.evaluate(() => !window.JSZip && !window.jStat && !window.PptxGenJS));
    const report = pc.waitForEvent('download');
    await pc.evaluate(() => word('测试文稿', '文档下载测试'));
    const doc = await zip.loadAsync(fs.readFileSync(await (await report).path()));
    assert((await doc.file('word/document.xml').async('string')).includes('文档下载测试'));
    await pc.click('.resourceOpen[data-x="mini"]');
    await pc.fill('#buddySearch', 'ＰＨＱ－９');
    assert.equal(await pc.locator('[data-a=buddyView]').first().getAttribute('data-x'),'cs01');
    await pc.fill('#buddySearch', '出院准备度');
    await pc.click('[data-a="buddyView"][data-x="cc25"]');
    assert((await pc.innerText('#readingId')).includes('RHDS'));
    await pc.click('#modal [data-a="showSources"]');
    assert(await pc.locator('.readerRef [data-a="onlineQuery"]').count());
    await pc.click('#modal [data-a="buddyRelated"]');
    await pc.click('#modal [data-a="buddyPrevious"]');
    assert.equal(await pc.getAttribute('#readingId','data-id'),'cc25');
    await pc.click('#modal [data-a="close"]');
    await pc.fill('#buddySearch', '18332052');
    await pc.click('[data-a="buddyView"][data-x="nb043"]');
    assert((await pc.locator('#modal').innerText()).includes('PMC2287238'));
    assert.equal(await pc.locator('#modal [data-a="open"]').count(), 4);
    await pc.click('#modal [data-a="onlineQuery"]');
    await pc.waitForSelector('#searchMsg b');
    await pc.waitForSelector('#searchMsg .searchProgress', {state: 'detached'});
    assert.equal(await pc.inputValue('#searchField'), 'doi');
    assert.equal(await pc.evaluate('p.papers.length'), 0);
    await pc.fill('#query', 'https://pubmed.ncbi.nlm.nih.gov/999999999/');
    await pc.click('#searchStart');
    await pc.waitForSelector('.searchPaper [data-x="https://pubmed.ncbi.nlm.nih.gov/999999999/"]');
    assert.equal(await pc.inputValue('#query'), '999999999[uid]');
    assert.equal(await pc.evaluate('p.papers.length'), 0);
    await pc.selectOption('#source','Europe PMC');
    await pc.fill('#query','nursing education');
    await pc.click('#searchStart');
    await pc.waitForSelector('[data-a=moreSearch]');
    await pc.locator('.searchPaper details summary').first().click();
    const firstChecked=await pc.locator('.searchPaper input').first().isChecked();
    await pc.click('[data-a=moreSearch]');
    await pc.getByText('Teaching case',{exact:true}).waitFor();
    assert.equal(await pc.locator('.searchPaper').count(),2);
    assert(firstChecked && await pc.locator('.searchPaper input').first().isChecked());
    assert.equal(await pc.locator('.searchPaper details[open]').count(),0);
    assert.equal(await pc.locator('[data-a=moreSearch]').count(),0);
    assert.equal(await pc.evaluate('p.papers.length'),0);
    await pc.selectOption('#source','auto');
    await pc.fill('#query', '护理交接班');
    await pc.click('#searchStart');
    await pc.waitForSelector('#searchKeep:enabled');
    await pc.getByText('护理交接班记录质量评价（测试文献）', { exact: true }).first().waitFor();
    await pc.click('#searchKeep');
    await pc.click('[data-a="verify"]');
    await pc.getByText('题名核验 · 题名匹配').waitFor();
    await pc.click('[data-a="close"]');
    await snap(pc, 'literature');
    await pc.click('#side [data-x="stats"]');
    const choose = pc.waitForEvent('filechooser');
    await pc.click('[data-a="load"]');
    await (
      await choose
    ).setFiles({
      name: 'sample.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('group,score\nA,10\nB,12\nA,18\nB,17'),
    });
    await pc.click('[data-a="run"]');
    await pc.waitForSelector('#chart-stats');
    await pc.evaluate('persist()');
    await pc.reload();
    await pc.waitForSelector('#root:visible');
    assert.deepEqual(await pc.evaluate('[S.projects.length,p.papers.length,p.papers[0].verified]'), [
      1,
      1,
      '题名匹配',
    ]);
    const mobile = await tab(390, 844);
    await snap(mobile, 'phone-login');
    await enter(mobile);
    await snap(mobile, 'phone-home');
    await mobile.click('.hubHero [data-a="onlineQuery"]');
    await mobile.click('[data-x="pressure injury nursing"]');
    await mobile.waitForSelector('#searchKeep:enabled');
    await mobile.waitForSelector('#searchMsg .searchProgress', { state: 'detached' });
    await snap(mobile, 'phone-search');
    await mobile.evaluate("go('home')");
    await mobile.click('#mobileTabs [data-x="gallery"]');
    await mobile.locator('.deckOpen').first().click();
    await snap(mobile, 'phone-ppt');
    await mobile.click('[data-a="useDeck"]');
    const downloading = mobile.waitForEvent('download', { timeout: 20000 });
    await mobile.evaluate('actions.exportSlides()');
    const deck = await zip.loadAsync(fs.readFileSync(await (await downloading).path()));
    assert(deck.file('ppt/slides/slide14.xml'));
    const third = await tab(1024, 750);
    await third.fill('#account', '13900000000');
    await third.click('#signIn');
    await third.getByText(/已绑定 2 台设备/).waitFor();
    await pc.setViewportSize({ width: 380, height: 750 });
    await pc.waitForSelector('#mobileMenu');
    await pc.click('#mobileTabs [data-x="projects"]');
    await pc.setViewportSize({ width: 1300, height: 808 });
    await pc.click('#side [data-x="settings"]');
    await snap(pc, 'settings');
    await pc.click('[data-a="logout"]');
    await pc.click('[data-a="confirm"]');
    await pc.waitForSelector('#signIn:enabled');
    await enter(pc, '13900000001');
    assert.equal(await pc.evaluate('S.projects.length'), 0);
    await pc.evaluate("go('settings')");
    await pc.click('[data-a="logout"]');
    await pc.click('[data-a="confirm"]');
    await pc.waitForSelector('#signIn:enabled');
    await enter(pc);
    assert.equal(await pc.evaluate('S.projects.length'), 1);
    assert.deepEqual(errors, []);
    console.log(
      'PASS Web authorization, two slots, persistence, account isolation, search, verify, CSV, chart and PPTX.',
    );
  } finally {
    if (browser) await browser.close();
    if (server.exitCode === null) server.stdin.end('stop\n');
    await done;
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
