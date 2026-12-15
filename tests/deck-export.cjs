// Run from the repo root with Node + Playwright. --first (default), --all or --id deck-5-0.
// This isolated browser only serves sources on disk. It does not boot the client or ask for a login.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'build/deck-17');
const ui = path.join(root, 'src/ui');
const origin = 'https://deck-test.invalid/';
const mode = process.argv[2] || '--first';
const selected = process.argv[3];
const serial = (i) => String(i + 1).padStart(2, '0');

async function setup(browser) {
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const files = new Map();
  const html = fs.readFileSync(path.join(ui, 'index.html'), 'utf8');
  const scripts = [];
  for (const [, name] of html.matchAll(/<script src="([\w-]+\.js)"><\/script>/g)) {
    if (['qa.js', 'boot.js', 'android.js', 'mobile.js'].includes(name)) continue;
    const source = [ui, path.join(root, 'src/vendor'), path.join(root, 'nursebuddy/lib')]
      .map((folder) => path.join(folder, name))
      .find((file) => fs.existsSync(file));
    assert(source, 'Missing script ' + name);
    files.set(name, source);
    scripts.push('<script src="' + name + '"></script>');
  }
  const manifest = fs.readFileSync(path.join(root, 'src/DeckPhotos.props'), 'utf8');
  for (const name of manifest.match(/photo-[a-z0-9_-]+\.jpg/g) || []) {
    const file = path.join(ui, name);
    assert(fs.lstatSync(file).isFile(), 'Missing photo ' + name);
    files.set(name, file);
  }
  const fixture = path.join(output, 'preview.html');
  fs.writeFileSync(
    fixture,
    '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">' +
      '<main id="view"></main><a id="download" download="deck.pptx">PPTX</a>\n' +
      scripts.join('\n'),
  );
  files.set('preview.html', fixture);
  await page.route('**/*', (route) => {
    const url = route.request().url();
    const file = url.startsWith(origin) && files.get(url.slice(origin.length));
    if (!file) {
      errors.push('Unexpected request ' + url);
      return route.abort();
    }
    return route.fulfill({ path: file });
  });
  await page.addInitScript(() => {
    window.chrome.webview = {
      addEventListener() {},
      postMessage() {
        throw Error('Unexpected host message');
      },
    };
  });
  await page.goto(origin + 'preview.html');
  assert.deepEqual(errors, []);
  return { page, errors };
}

// Run the production exporter, then compare its actual OOXML with the editor scene.
// No rendering stubs, flattened slide images or template-specific adjustments.
async function generate(id) {
  let location = id;
  function check(ok, reason) {
    if (!ok) throw Error(location + ' ' + reason);
  }
  const t = findDeck(id);
  const slides = makeDeck(t, t.name, false);
  p = { ...deckDesign(t), topic: t.name, slides };
  const file = await slidesFile();
  const archive = await JSZip.loadAsync(await file.arrayBuffer(), { checkCRC32: true });
  const all = (doc, tag) => Array.from(doc.getElementsByTagName(tag));
  const normalize = (s) => String(s).replace(/\s+/gu, '');
  const words = (doc) =>
    normalize(
      all(doc, 'a:t')
        .map((x) => x.textContent)
        .join(''),
    );
  const xml = async (name) => {
    const part = archive.file(name);
    check(part, 'missing ' + name);
    const doc = new DOMParser().parseFromString(await part.async('string'), 'application/xml');
    check(!doc.querySelector('parsererror'), 'invalid XML ' + name);
    return doc;
  };
  async function relationships(name) {
    const rels = await xml(name.replace(/([^/]+)$/, '_rels/$1.rels'));
    const targets = new Map();
    for (const r of all(rels, 'Relationship')) {
      if (r.getAttribute('TargetMode') === 'External') continue;
      const target = new URL(r.getAttribute('Target'), 'https://local.invalid/' + name).pathname.slice(1);
      check(archive.file(target), 'missing relationship target ' + target);
      targets.set(r.getAttribute('Id'), target);
    }
    return targets;
  }
  const presentation = await xml('ppt/presentation.xml');
  const mainRels = await relationships('ppt/presentation.xml');
  const slideIds = all(presentation, 'p:sldId');
  check(slides.length === 14 && slideIds.length === 14, 'expected 14 slides');
  check(archive.file(/^ppt\/slides\/slide\d+\.xml$/).length === 14, 'extra or missing slides');
  check(archive.file(/^ppt\/notesSlides\/notesSlide\d+\.xml$/).length === 14, 'extra or missing notes');
  let links = 0,
    photos = 0,
    charts = 0,
    tables = 0;
  for (const [i, source] of slides.entries()) {
    location = id + ' slide ' + (i + 1);
    const expected = slideScene(source, i, slides.length, p);
    const byType = (type) => expected.filter((o) => o.type === type);
    const filename = 'ppt/slides/slide' + (i + 1) + '.xml';
    check(mainRels.get(slideIds[i].getAttribute('r:id')) === filename, 'incorrect page order');
    const doc = await xml(filename);
    const rels = await relationships(filename);
    const text = words(doc);
    const written = expected.flatMap((o) =>
      o.type === 'text' ? [o.value] : o.type === 'table' ? o.rows.flat() : [],
    );
    check(written.length && text === normalize(written.join('')), 'preview and exported text differ');
    check(text.includes(normalize(source.t)), 'missing title ' + source.t);
    // Gantt start weeks are encoded by position. Chart labels live in the chart part below.
    if (source.kind !== 'chart') {
      for (const row of splitDeckRows(source.b)) {
        const fields = source.kind === 'gantt' ? [row[0], row[2] + ' 周', row[3]] : row;
        for (const field of fields) check(text.includes(normalize(field)), 'missing text ' + field);
      }
    }
    check(!/undefined|NaN|\[objectObject\]/.test(text), 'unexpected placeholder');
    check(all(doc, 'a:tbl').length === byType('table').length, 'native table missing');
    tables += byType('table').length;
    const note = 'ppt/notesSlides/notesSlide' + (i + 1) + '.xml';
    check([...rels.values()].includes(note), 'missing notes link');
    const noteText = words(await xml(note));
    check(source.n && noteText.includes(normalize(source.n)), 'missing speaker notes');
    const jumps = all(doc, 'a:hlinkClick').map((x) => rels.get(x.getAttribute('r:id')));
    const expectedJumps = byType('jump').map((x) => 'ppt/slides/slide' + x.to + '.xml');
    check(JSON.stringify(jumps.sort()) === JSON.stringify(expectedJumps.sort()), 'bad internal links');
    if (source.kind === 'contents') check(jumps.length === 4, 'incomplete contents links');
    links += jumps.length;
    const images = all(doc, 'a:blip');
    check(images.length === byType('image').length, 'missing photo');
    for (const [n, image] of images.entries()) {
      const ref = rels.get(image.getAttribute('r:embed'));
      check(ref?.startsWith('ppt/media/'), 'missing media relationship');
      const bytes = await archive.file(ref).async('uint8array');
      check(
        bytes.length > 64 && ((bytes[0] === 255 && bytes[1] === 216) || bytes[0] === 137),
        'invalid picture',
      );
      const credit = deckCredits[byType('image')[n].id];
      check(credit && noteText.includes(normalize(credit)), 'missing photo credit');
      photos++;
    }
    const graphs = all(doc, 'c:chart');
    check(graphs.length === byType('chart').length, 'missing native chart');
    for (const [n, graph] of graphs.entries()) {
      const ref = rels.get(graph.getAttribute('r:id'));
      const chart = await xml(ref);
      const chartRels = await relationships(ref);
      check(
        [...chartRels.values()].some((s) => s.endsWith('.xlsx')),
        'missing editable chart data',
      );
      const values = all(chart, 'c:v').map((v) => v.textContent);
      for (const s of byType('chart')[n].data)
        for (const v of [s.name, ...s.labels, ...s.values])
          check(values.includes(String(v)), 'missing chart value ' + v);
      charts++;
    }
  }
  check(links && photos, 'deck has no internal links or images');
  const anchor = document.getElementById('download');
  if (anchor.href) URL.revokeObjectURL(anchor.href);
  anchor.href = URL.createObjectURL(file);
  return { pages: slides.length, links, photos, charts, tables, bytes: file.size };
}

async function run() {
  assert(['--first', '--all', '--id'].includes(mode), 'Use --first, --all or --id deck-0-0');
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    headless: true,
  });
  try {
    const { page, errors } = await setup(browser);
    const items = await page.evaluate(() =>
      deckTemplates.map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        series: t.series,
        topicIndex: topicOrder(t),
      })),
    );
    const targets = items
      .filter((t) => (mode === '--id' ? t.id === selected : mode === '--all' || t.topicIndex === 0))
      .sort((a, b) => a.series - b.series || a.topicIndex - b.topicIndex);
    assert.equal(targets.length, mode === '--all' ? 120 : mode === '--first' ? 12 : 1);
    const manifest = [];
    for (const t of targets) {
      const folder = serial(t.series) + '-' + t.category;
      const filename = serial(t.topicIndex) + '-' + t.name + '.pptx';
      assert(!/[\\/:*?"<>|\x00-\x1f]/.test(folder + filename));
      const relative = path.posix.join('export', folder, filename);
      const dest = path.join(output, relative);
      const stats = await page.evaluate(generate, t.id);
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      await download.saveAs(dest);
      await download.delete();
      const bytes = fs.readFileSync(dest);
      assert.equal(bytes.length, stats.bytes);
      assert.deepEqual(errors, []);
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      manifest.push({ ...t, path: relative, ...stats, sha256 });
      console.log(manifest.length + '/' + targets.length, t.id, relative, bytes.length);
    }
    assert.equal(new Set(manifest.map((x) => x.path)).size, manifest.length);
    fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    console.log('PASS', manifest.length, 'PPTX files:', path.join(output, 'manifest.json'));
  } finally {
    await browser.close();
  }
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
