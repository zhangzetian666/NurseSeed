// Run with Node 22+. Add --browser for Edge / Playwright with an entirely local fixture.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ui = path.resolve(__dirname, '../src/ui');
const scripts = [
  'core',
  'catalog',
  'research',
  'quality',
  'outputs',
  'templates',
  'deck-credits',
  'deck-content',
  'deck-figures',
  'deck-render',
  'deck-studio',
];
const env = vm.createContext({
  window: { nurseWeb: {} },
  document: { addEventListener() {} },
  crypto,
  URL,
});
const run = (script) => vm.runInContext(script, env);
for (const name of scripts) run(fs.readFileSync(path.join(ui, name + '.js'), 'utf8'));
const { t, fromOutline, composeSample, readModelDeck, deckDesign, slideScene, slideHtml } = run(
  '({t:findDeck("deck-2-0"), fromOutline, composeSample, readModelDeck, deckDesign, slideScene, slideHtml})',
);
const local = (raw) => fromOutline({ t, topic: '护理工作', raw });
const kinds = (slides) => Array.from(slides, (s) => s.kind);
const sample = local(composeSample);
assert.deepEqual(kinds(sample), ['cover', 'spotlight', 'table', 'chart']);
assert(sample[0].example && sample[3].n.includes('抽查数量'));
for (let mode = 6; mode <= 11; mode++) {
  const design = { ...deckDesign(t), coverMode: mode, slides: sample };
  sample.forEach((s, i) => {
    const parts = slideScene(s, i, sample.length, design);
    if (i <= 1) assert(parts.some((o) => o.type === 'image'));
    else assert(parts.some((o) => o.type === s.kind));
    for (const { x, y, w, h } of parts)
      assert(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1280.01 && y + h <= 720.01);
  });
}
const compact = local('质量改进 | 目标\n讨论 ｜ 追踪');
assert.equal(compact.length, 3);
assert.equal(compact[1].b, '目标');
assert.equal(compact[2].b, '追踪');
assert(local('研究背景')[1].scaffold);
assert.equal(local('').length, 14);
assert.equal(local('第一段正文。第二段正文。')[1].b, '第一段正文。\n第二段正文。');
assert.equal(local('姓名\t编号\n甲\t三\n乙\t二')[1].kind, 'table');
assert.equal(local('# 分析\n范围：护理组\n时段：本月')[1].kind, 'brief');
assert.equal(local('# [时间轴] 计划\n一月|初评\n二月|访谈\n三月|回访')[1].kind, 'timeline');
const matrix = local('# 抽查量\n|月份|次数|\n|:---|---:|\n|一月|3|\n|二月|5|\n讲稿：口径保持一致。');
assert.equal(matrix[1].kind, 'table');
assert.equal(matrix[1].b, '月份|次数\n一月|3\n二月|5');
assert.equal(matrix[1].n, '口径保持一致。');
assert.deepEqual(kinds(local('# 记录\n抽查记录。\n|时点|份数|\n|---|---|\n|周一|3|\n待复核。')), [
  'cover',
  'text',
  'table',
  'text',
]);
const chart = local('# [图表] 趋势\n月份|次数\n一月|1\n二月|3')[1];
assert.equal(chart.kind, 'chart');
assert(chart.b.startsWith('项目|次数') && chart.n.includes('月份'));
assert.equal(local('# 抽查量\n一月|2\n二月|4')[1].kind, 'chart');
assert.throws(() => local('# [图表] 核对\n一月|两份\n二月|3'), /格式/);
assert.throws(() => local('A'.repeat(8501)), /8500/);
assert.throws(() => local('标题 | 说明\n'.repeat(61)), /60/);
assert.throws(() => local('# ' + '甲'.repeat(121) + '\n说明'), /120/);
const raw = '这是讲者提供的多段正文。'.repeat(80);
const pages = local(raw);
assert(pages.length > 2);
assert.equal(
  pages
    .slice(1)
    .map((s) => s.b)
    .join('')
    .replace(/\n/g, ''),
  raw,
);
const cover = { t: '测试', b: '护理团队', n: '开场' };
const page = { t: '对照', kind: 'table', b: '列一|列二\n甲|乙', n: '说明' };
const model = JSON.stringify([cover, page, chart]);
const result = readModelDeck('~~~json\n'.replace('~~~', '\x60\x60\x60') + model + '\n\x60\x60\x60');
assert(result[0].generated);
assert.deepEqual(kinds(result), ['cover', 'table', 'chart']);
assert.deepEqual(kinds(readModelDeck(JSON.stringify([cover, cover]))), ['cover', 'text']);
for (const bad of [
  { kind: 'constructor' },
  { kind: 'cover' },
  { kind: 'chart' },
  { b: '空行' },
  { n: ' ' },
  { t: '姓名：示例' },
  { t: '测试'.repeat(80) },
  { b: '甲'.repeat(3201) },
  { n: '乙'.repeat(1601) },
])
  assert.throws(() => readModelDeck(JSON.stringify([cover, { ...page, ...bad }])));
const xss = local('# <img onerror=alert(1)>\n<script>alert(1)</script>');
const html = slideHtml(xss[1], 1, 2, { ...deckDesign(t), slides: xss });
assert(html.includes('&lt;script&gt;') && !html.includes('<img onerror='));
console.log(
  'PASS deck composition, six styles, chart/table markup, notes, escaping, validation and length limits.',
);

async function checkBrowser() {
  const browser = await require('playwright').chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  });
  try {
    for (const width of [375, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 840 } });
      const p = await context.newPage();
      p.setDefaultTimeout(4000);
      const errors = [];
      p.on('pageerror', (error) => errors.push(error.message));
      await p.route('**/*', (route) => {
        const url = new URL(route.request().url());
        const file = url.pathname.slice(1);
        if (url.host !== 'studio.test' || !/^photo-[a-z]+\.jpg$/.test(file)) {
          errors.push('Unexpected request');
          return route.abort();
        }
        return route.fulfill({ path: path.join(ui, file) });
      });
      await p.setContent(
        '<base href="https://studio.test/"><dialog id="modal"></dialog><div id="toast"></div>',
      );
      for (const name of ['style', 'mobile', 'deck-studio'])
        await p.addStyleTag({ path: path.join(ui, name + '.css') });
      await p.evaluate((mock) => {
        window.lucide = { createIcons() {} };
        window.calls = [];
        window.nurseWeb = {
          async request(op, fields) {
            window.calls.push({ op, fields });
            return mock;
          },
        };
      }, model);
      for (const name of scripts) await p.addScriptTag({ path: path.join(ui, name + '.js') });
      await p.evaluate(() => {
        S = initial();
        p = { topic: '临床带教', slides: [{ t: '原文', b: '保留' }] };
        activate = (x) => {
          p = x;
          closeModal();
        };
        actions.startAI();
      });
      const tap = (action) => p.locator('[data-a="' + action + '"]').click();
      const fit = async () =>
        assert(await p.locator('#modal').evaluate((m) => m.scrollWidth <= m.clientWidth + 1));
      assert.equal(await p.locator('[data-a="composeAI"]').count(), 0);
      assert.equal(await p.locator('#composeMode option').count(), 6);
      await p.selectOption('#composeMode', '11');
      await tap('fillDeckExample');
      await fit();
      await tap('composeLocal');
      assert.equal(await p.locator('.composeReview .scene').count(), 4);
      assert.equal(await p.locator('.composeReview .deckCell').count(), 12);
      await fit();
      await p.locator('#reviseDeck').click();
      assert.equal(await p.inputValue('#composeMode'), '11');
      assert.equal(await p.inputValue('#userOutline'), composeSample);
      await p.fill('#userOutline', '质量改进 | 目标\n讨论 | 追踪');
      await tap('composeLocal');
      await tap('confirm');
      assert.equal(await p.evaluate(() => p.slides[0].t), '原文');
      await tap('confirm');
      assert.deepEqual(await p.evaluate(() => [p.slides.length, p.coverMode, window.calls.length]), [3, 11, 0]);
      await p.evaluate(() => {
        S.url = 'https://invalid.test';
        S.model = 'fixture';
        actions.startAI();
      });
      await p.fill('#userOutline', '病历号：123');
      await tap('composeAI');
      assert((await p.innerText('#modalError')).includes('身份'));
      await p.fill('#userOutline', '复核材料');
      await tap('composeAI');
      assert.equal(await p.evaluate(() => window.calls.length), 0);
      assert((await p.inputValue('#deckPrompt')).includes('复核材料'));
      await tap('confirm');
      await p.locator('.composeReview').waitFor();
      assert.equal(await p.evaluate(() => window.calls.length), 1);
      assert.equal(await p.locator('.composeReview .scene').count(), 3);
      assert.equal(await p.evaluate(() => p.slides[1].t), '质量改进');
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log(
      'PASS desktop and mobile dialogs, edit/review, model consent, separate replacement confirmation.',
    );
  } finally {
    await browser.close();
  }
}
if (process.argv.includes('--browser'))
  checkBrowser().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
