// Build and exercise the actual standalone preview. The local library works offline.
// Literature requests are intercepted and use generated fixtures in this test.
// Run with Node, Playwright and Edge. Set BROWSER_CHANNEL to use another Chromium channel.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { quizzes } = require('../nursebuddy/lib/library');
require('../scripts/buddy-preview.cjs');

const root = path.resolve(__dirname, '..');
const url = pathToFileURL(path.join(root, '交付', 'nursebuddy-交互预览.html')).href;
const output = path.join(root, 'build', 'buddy-preview');
fs.mkdirSync(output, { recursive: true });

async function check(browser, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 375, height: 812 } : { width: 1280, height: 980 },
    isMobile: mobile,
    hasTouch: mobile,
    offline: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (request) => {
    const resource = new URL(request.url());
    if (resource.protocol === 'file:' && resource.pathname === new URL(url).pathname) return;
    if (!['blob:', 'data:'].includes(resource.protocol)) errors.push(resource.protocol);
  });
  page.setDefaultTimeout(5000);
  const app = page.locator('#app');
  const action = (name, selector = '') => app.locator('[data-wx-tap="' + name + '"]' + selector).first();
  const input = (name, selector = '') => app.locator('[data-wx-input="' + name + '"]' + selector).first();
  const tap = (name, selector) => mobile ? action(name, selector).tap() : action(name, selector).click();
  const tab = (n) => tap('go', '[data-tab="' + n + '"]');
  async function inspect(screen) {
    await page.locator('#preview-message').waitFor({ state: 'hidden' });
    await page.locator('#phone').screenshot({
      path: path.join(output, (mobile ? 'mobile-' : 'desktop-') + screen + '.png'),
    });
    const layout = await app.evaluate((el) => ({
      width: el.clientWidth,
      overflow: el.scrollWidth - el.clientWidth,
      images: [...el.querySelectorAll('img')].filter((img) => !img.naturalWidth).length,
      broken: /\[object Object\]|undefined/.test(el.innerText),
    }));
    assert.equal(layout.width, mobile ? 375 : 390);
    assert(layout.overflow <= 1, screen + ' horizontal overflow ' + layout.overflow);
    assert.equal(layout.images, 0, screen + ' missing images');
    assert(!layout.broken, screen + ' unbound expression');
    assert.deepEqual(errors, []);
  }
  await page.goto(url);
  await inspect('home');
  await tap('showLiterature');
  await inspect('literature');
  assert.match(await app.innerText(), /检索词会发送至 Crossref 或 Europe PMC/);
  await tap('fillPaperExample', '[data-index="2"]');
  assert.equal(await input('paperInput').inputValue(), 'Aiken LH');
  await tap('clearPapers');
  await tap('close');
  const search = input('search');
  await search.pressSequentially('ICU', { delay: 25 });
  assert(await search.evaluate((el) => el === document.activeElement));
  assert.equal(await search.inputValue(), 'ICU');
  const icu = '[data-id="nb003"]';
  await action('select', icu).waitFor();
  await tap('toggle', icu);
  await page.reload();
  await tab(3);
  await tab(2);
  assert.equal(await app.locator('[data-wx-tap="select"]').count(), 1);
  await tap('select', icu);
  await inspect('document');
  for (let n = 0; n < 2; n++) {
    const [file] = await Promise.all([page.waitForEvent('download'), tap('download')]);
    assert.deepEqual(fs.readFileSync(await file.path()), fs.readFileSync(path.join(root, 'nursebuddy/resources/nb003.docx')));
  }
  await tap('close');
  await tab(3);
  await inspect('profile');
  await action('select', icu).waitFor();
  await tap('history', '[data-key="recent"]');
  await action('select', icu).waitFor();
  await tap('clearHistory');
  await page.locator('#preview-cancel').click();
  await action('select', icu).waitFor();
  await tap('clearHistory');
  await page.locator('#preview-ok').click();
  assert.equal(await action('select', icu).count(), 0);
  await tab(2);
  await action('select', icu).waitFor();
  await tab(0);

  await tap('shortcut', '[data-kind="term"]');
  const terms = input('filterTerms');
  await terms.fill('PICO');
  await action('select', '[data-id="nb045"]').waitFor();
  await inspect('terms');
  await tap('select', '[data-id="nb045"]');
  await tap('close');
  assert.equal(await terms.inputValue(), 'PICO');
  await tap('close');
  await tap('showTool');
  await tap('useExample');
  const field = input('fill', '[data-i="0"]');
  const typed = '研究对象 <img id="never-markup">';
  await field.fill(typed);
  await tap('savePico');
  await page.reload();
  await tap('showTool');
  assert.equal(await field.inputValue(), typed);
  await tap('generate');
  await action('copy').waitFor();
  assert((await app.innerText()).includes(typed));
  assert.equal(await app.locator('#never-markup').count(), 0);
  await tap('clearPico');
  await page.locator('#preview-ok').click();
  assert.equal(await field.inputValue(), '');
  await tap('useExample');
  await tap('generate');
  await inspect('pico');
  await tap('close');

  await tap('shortcut', '[data-kind="quiz"]');
  await tap('select', '[data-id="nb037"]');
  await tap('beginQuiz');
  for (const [i, item] of quizzes.nb037.entries()) {
    const answer = i ? item.correct : (item.correct + 1) % item.choices.length;
    await tap('answer', '[data-choice="' + answer + '"]');
    assert((await app.innerText()).includes(item.why));
    if (!i) await inspect('quiz');
    await tap('nextQuiz');
  }
  assert.match(await app.innerText(), /答对 2 \/ 3 题/);
  await tap('readAnswers');
  assert((await app.innerText()).includes(quizzes.nb037[0].why));
  await tap('close');
  await tap('category', '[data-category="全部"]');
  await inspect('catalog');
  assert.equal(await app.locator('[data-wx-tap="select"]').count(), require('../nursebuddy/lib/library').combined.length);
  await app.evaluate((el) => { el.scrollTop = 900; });
  await page.waitForFunction(() => document.querySelector('#app').scrollTop === 900);
  const visible = await app.evaluate((el) => {
    const top = el.getBoundingClientRect().top;
    return [...el.querySelectorAll('[data-wx-tap="select"]')].find((row) => {
      const box = row.getBoundingClientRect();
      return box.top > top + 12 && box.bottom < top + el.clientHeight - 125;
    })?.dataset.id;
  });
  assert(visible);
  await tap('select', '[data-id="' + visible + '"]');
  await action('download').waitFor();
  assert.equal(await app.evaluate((el) => el.scrollTop), 0);
  await tap('close');
  assert.equal(await app.evaluate((el) => el.scrollTop), 900);
  await page.goto(url + '?id=nb016');
  await action('download').waitFor();
  assert((await app.innerText()).includes('科研项目申请书'));
  assert.deepEqual(errors, []);
  await context.close();
}

async function checkLiterature(browser) {
  const page = await browser.newPage({ viewport: { width: 320, height: 690 } });
  page.setDefaultTimeout(4500);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (value) => { window.lastCopied = value; },
    } });
  });
  const requests = [], problems = [];
  const article = { title: 'Care study', DOI: '10.1234/test.1' };
  const abstract = 'Test abstract. '.repeat(80) + 'Final sentence.';
  let release, late;
  const second = new Promise((resolve) => { release = resolve; });
  const previous = new Promise((resolve) => { late = resolve; });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.route(/^https?:/, async (route) => {
    const req = route.request();
    const target = new URL(req.url());
    requests.push(target);
    if (target.protocol !== 'https:' || req.method() !== 'GET' || req.headers().referer || req.headers().cookie) {
      problems.push('Unexpected request properties');
    }
    const reply = (json) => route.fulfill({ json, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (target.searchParams.get('query.bibliographic') === '护理教学') {
      const secondPage=target.searchParams.get('offset')==='1';
      const records=secondPage?[{title:['护理教学第二条'],DOI:'10.1234/item2'}]:[{title:['护理教学第一条'],DOI:'10.1234/item1'}];
      return reply({message:{'total-results':2,items:records}});
    }
    if (target.hostname === 'www.ebi.ac.uk') {
      await second;
      return reply({ resultList: { result: [{ title: article.title, doi: article.DOI,
        pmcid: 'PMC45678', pmid: '23456789', abstractText: abstract }] } });
    }
    if (target.hostname !== 'api.crossref.org') {
      problems.push(target.hostname);
      return route.abort();
    }
    if (target.searchParams.get('query.bibliographic') === '超时检索') {
      await previous;
      return reply({ message: { items: [{ title: ['超时检索'], DOI: article.DOI }] } });
    }
    if (target.searchParams.get('query.bibliographic') === '护理') {
      return route.fulfill({ status: 429, headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    return reply({ message: { items: [{ title: [article.title], DOI: article.DOI, URL: 'https://other.invalid' }] } });
  });
  try {
    await page.goto(url + '?tool=literature');
    const input = page.locator('[data-wx-input="paperInput"]');
    const submit = page.locator('[data-wx-tap="findPapers"]');
    await input.fill('13800000000');
    await submit.click();
    await page.getByText(/请移除可能的身份信息/).waitFor();
    assert.equal(requests.length, 0);
    await input.fill('超时检索');
    const lateResponse = page.waitForResponse((response) =>
      new URL(response.url()).searchParams.get('query.bibliographic') === '超时检索');
    await Promise.all([page.waitForRequest(/api\.crossref\.org/), submit.click()]);
    await input.fill('Care study');
    await page.click('[data-wx-tap=choosePaperField][data-index="1"]');
    await input.press('Enter');
    await page.getByText(article.title, { exact: true }).waitFor();
    assert(await submit.isDisabled());
    await page.click('.cite-actions [data-wx-tap="togglePaper"]');
    release();
    await page.getByText(/Final sentence/).waitFor();
    late();
    await lateResponse;
    await page.waitForFunction(() => !document.querySelector('[data-wx-tap="findPapers"]').disabled);
    assert.equal(await page.locator('.citation').count(), 1);
    assert.equal(await page.locator('.cite-title').textContent(), article.title);
    assert.equal(await page.locator('.abstract').textContent(), abstract);
    assert(requests.some((q) => q.searchParams.get('query.title') === article.title));
    assert(requests.some((q) => q.searchParams.get('query') === 'TITLE:"Care study"'));
    assert(await page.locator('#app').evaluate((app) => app.scrollWidth <= app.clientWidth));
    await page.click('[data-wx-tap="copyPaper"][data-kind="link"]');
    assert.equal(await page.evaluate(() => window.lastCopied), 'https://doi.org/10.1234/test.1');
    await page.click('[data-wx-tap="copyPaper"][data-kind="full"]');
    assert.equal(await page.evaluate(() => window.lastCopied), 'https://pmc.ncbi.nlm.nih.gov/articles/PMC45678/');
    await page.click('.cite-actions [data-wx-tap="togglePaper"]');
    assert(!(await page.locator('.abstract').textContent()).includes('Final sentence.'));
    await page.click('[data-wx-tap="choosePaperField"][data-index="0"]');
    await input.fill('护理');
    await submit.click();
    await page.getByText(/访问频率受限/).waitFor();
    await page.getByText('重试失败的来源').waitFor();
    await input.fill('老年患者跌倒');
    const sent=requests.length;
    await page.click('[data-wx-tap=fillEnglish]');
    assert.equal(await input.inputValue(),'fall prevention older adults');
    assert.equal(requests.length,sent);
    await input.fill('护理教学');
    await submit.click();
    await page.getByText('护理教学第一条',{exact:true}).waitFor();
    await page.click('[data-wx-tap=morePapers]');
    await page.getByText('护理教学第二条',{exact:true}).waitFor();
    assert.equal(await page.locator('.citation').count(),2);
    assert.equal(await page.locator('[data-wx-tap=morePapers]').count(),0);
    await page.click('[data-wx-tap="close"]');
    assert(!await page.evaluate(() => JSON.stringify(localStorage).includes('Care study')));
    assert.deepEqual(problems, []);
  } finally {
    release();
    late();
    await page.close();
  }
}

async function run() {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    headless: true,
  });
  try {
    await check(browser, false);
    await check(browser, true);
    await checkLiterature(browser);
    console.log('PASS Interactive literature search, privacy checks, late replies, abstracts, article URLs and errors.');
    console.log('PASS Offline nursebuddy desktop and mobile previews, search, favorites, documents, history, terms, PICO and quiz.');
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
