// Run node tests/deck-studio.cjs with Playwright installed. No server, network or login required.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const ui = path.join(root, 'src/ui');
const output = path.join(root, 'build/studio-qa');
const origin = 'https://deck-test.invalid/';

async function setup(browser, errors) {
  const page = await browser.newPage({
    offline: true, serviceWorkers: 'block', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  // Serve only the production styles, scripts and licensed local photo manifest.
  const html = fs.readFileSync(path.join(ui, 'index.html'), 'utf8');
  const files = new Map();
  const tags = [];
  for (const [tag, name] of html.matchAll(/<link rel="stylesheet" href="([\w-]+\.css)"\s*\/?>/g)) {
    files.set(name, path.join(ui, name));
    tags.push(tag);
  }
  assert(files.has('resources.css'), 'Slide styles not found');
  tags.push('<div id="board" style="width:1280px"></div><div id="view"></div>');
  for (const [tag, name] of html.matchAll(/<script src="([\w-]+\.js)"><\/script>/g)) {
    if (['qa.js', 'boot.js', 'android.js', 'mobile.js'].includes(name)) continue;
    const file = [ui, path.join(root, 'src/vendor'), path.join(root, 'nursebuddy/lib')]
      .map((dir) => path.join(dir, name))
      .find((file) => fs.existsSync(file));
    assert(file, 'Missing script ' + name);
    files.set(name, file);
    tags.push(tag);
  }
  const manifest = fs.readFileSync(path.join(root, 'src/DeckPhotos.props'), 'utf8');
  for (const name of manifest.match(/photo-[a-z0-9_-]+\.jpg/g) || []) files.set(name, path.join(ui, name));
  for (const file of files.values()) assert(fs.statSync(file).isFile(), 'Missing ' + file);
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url === origin) {
      const body = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="icon" href="data:,">' +
        tags.join('\n') + '</html>';
      return route.fulfill({ contentType: 'text/html', body });
    }
    const file = url.startsWith(origin) && files.get(url.slice(origin.length));
    if (file) return route.fulfill({ path: file });
    errors.push('Unexpected request ' + url);
    return route.abort();
  });
  await page.addInitScript(() => {
    window.chrome.webview = {
      addEventListener() {},
      postMessage() { throw Error('Unexpected host message'); },
    };
  });
  await page.goto(origin);
  assert.deepEqual(errors, []);
  return page;
}

async function inspectDeck(id) {
  const template = findDeck(id);
  const slides = makeDeck(template, template.name, false);
  const design = { ...deckDesign(template), slides };
  const board = document.getElementById('board');
  board.innerHTML = slides.map((s, i) => slideHtml(s, i, slides.length, design)).join('');
  await Promise.all(Array.from(board.querySelectorAll('img'), (img) => img.decode().catch(() => {})));
  await document.fonts.ready;

  const result = {
    id, name: template.name, series: template.series, sample: topicOrder(template) === 0,
    kinds: slides.map((s) => s.kind), pages: board.children.length,
    texts: 0, cells: 0, images: 0, issues: [], screenshots: [],
  };
  if (result.pages !== 14 || result.pages !== slides.length) result.issues.push({ problem: 'Slide count' });
  slides.forEach((s, i) => {
    const scene = board.children[i];
    const add = (problem, data = {}) => result.issues.push({ page: i + 1, kind: s.kind, problem, ...data });
    if (!scene?.matches('.scene')) return add('Missing scene');
    const bounds = scene.getBoundingClientRect();
    if (bounds.width !== 1280 || bounds.height !== 720)
      add('Scene size', { width: bounds.width, height: bounds.height });
    if (/undefined|NaN|\[object Object\]/.test(scene.innerHTML)) add('Invalid value');
    const images = scene.querySelectorAll('img');
    const expected = slideScene(s, i, slides.length, design).filter((obj) => obj.type === 'image').length;
    if (images.length !== expected || (s.kind === 'cover' && !images.length)) add('Missing photo');
    for (const img of images) {
      result.images++;
      if (!img.complete || !img.naturalWidth || !img.naturalHeight || !img.clientWidth || !img.clientHeight)
        add('Broken photo', { src: img.getAttribute('src') });
    }
    if (s.kind === 'table' && scene.querySelectorAll('.deckCell').length !== splitDeckRows(s.b).flat().length)
      add('Missing table cells');
    if (s.kind === 'chart' && !scene.querySelector('svg text')) add('Missing chart');
    const links = scene.querySelectorAll('.slideJump');
    if (s.kind === 'contents' && links.length !== 4) add('Missing section links');
    for (const link of links) {
      const destination = slides[Number(link.dataset.jump) - 1];
      if (!destination || (s.kind === 'contents' && destination.kind !== 'divider')) add('Invalid section link');
    }
    for (const el of scene.querySelectorAll(':scope > span, .deckCell')) {
      const cell = el.classList.contains('deckCell');
      if (el.childElementCount || (!cell && !el.textContent.trim())) continue;
      if (cell) result.cells++;
      else result.texts++;
      const text = el.textContent;
      const dx = el.scrollWidth - el.clientWidth;
      const dy = el.scrollHeight - el.clientHeight;
      // client/scroll metrics round independently to whole CSS pixels.
      if (dx > 1 || dy > 1) add(cell ? 'Cell overflow' : 'Text overflow', { text, dx, dy });
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height || box.left < bounds.left - 1 || box.top < bounds.top - 1 ||
          box.right > bounds.right + 1 || box.bottom > bounds.bottom + 1)
        add('Text outside slide', { text });
    }
    // Very thin SVG viewports can round to zero, hiding horizontal fishbone lines.
    for (const svg of scene.querySelectorAll('svg')) {
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) add('Collapsed SVG', { viewBox: svg.getAttribute('viewBox') });
    }
    for (const label of scene.querySelectorAll('svg text')) {
      const box = label.getBoundingClientRect();
      const svg = label.ownerSVGElement.getBoundingClientRect();
      if (box.left < svg.left - 1 || box.top < svg.top - 1 || box.right > svg.right + 1 || box.bottom > svg.bottom + 1)
        add('Chart label outside SVG', { text: label.textContent });
    }
  });
  return result;
}

function selectedPages(deck) {
  if (!deck.sample) return [];
  if (deck.series === 0) return deck.kinds.map((_, i) => i);
  const charts = ['chart', 'fishbone', 'gantt'].map((kind) => deck.kinds.indexOf(kind)).filter((i) => i >= 0);
  if (charts.length) return [0, ...charts];
  const figure = ['timeline', 'compare', 'spotlight', 'table', 'brief']
    .map((kind) => deck.kinds.indexOf(kind)).find((index) => index >= 0);
  assert(figure > 0, 'No representative page in ' + deck.id);
  return [0, figure];
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  });
  try {
    const errors = [];
    const page = await setup(browser, errors);
    const ids = await page.evaluate(() => deckTemplates.map((t) => t.id));
    assert.equal(ids.length, 120);
    assert.equal(new Set(ids).size, ids.length);
    const decks = [];
    for (const id of ids) {
      const deck = await page.evaluate(inspectDeck, id);
      for (const index of selectedPages(deck)) {
        const name = id + '-' + (index + 1) + '.png';
        await page.locator('#board .scene').nth(index).screenshot({
          path: path.join(output, name), animations: 'disabled', timeout: 5000,
        });
        deck.screenshots.push(name);
      }
      decks.push(deck);
    }
    const totals = { decks: decks.length, errors: errors.length };
    for (const key of ['pages', 'texts', 'cells', 'images', 'screenshots', 'issues'])
      totals[key] = decks.reduce((sum, d) => sum + (Array.isArray(d[key]) ? d[key].length : d[key]), 0);
    const report = path.join(output, 'report.json');
    fs.writeFileSync(report, JSON.stringify({ totals, errors, decks }, null, 2));
    console.log(totals, report);
    assert.equal(new Set(decks.filter((d) => d.sample).map((d) => d.series)).size, 12);
    if (totals.issues || errors.length) {
      console.error(errors.slice(0, 5), decks.flatMap((d) => d.issues.map((issue) => ({ id: d.id, ...issue }))).slice(0, 10));
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
