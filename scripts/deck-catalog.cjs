// node scripts/deck-catalog.cjs build/deck-17 build/catalog-qa/index.html
// Offline preview. Distribute the generated file alongside the manifest's original export/ directory.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { gzipSync } = require('node:zlib');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'),
  ui = path.join(root, 'src/ui');
const read = (file) => fs.readFileSync(file, 'utf8');
const photos = [...new Set(read(path.join(root, 'src/DeckPhotos.props')).match(/photo-[a-z0-9_-]+\.jpg/g))];

function readPackages(dir) {
  const rows = JSON.parse(read(path.join(dir, 'manifest.json')).replace(/^\uFEFF/, ''));
  assert(
    rows.length && new Set(rows.map((row) => row.id)).size === rows.length,
    'Empty or duplicate template IDs',
  );
  for (const row of rows) {
    assert(/^export\/\d{2}-[^/\\]+\/\d{2}-[^/\\]+\.pptx$/.test(row.path), 'Invalid package path');
    const file = fs.readFileSync(path.join(dir, row.path));
    assert.equal(
      createHash('sha256').update(file).digest('hex'),
      row.sha256,
      row.path + ' does not match manifest',
    );
  }
  return rows.sort((a, b) => a.topicIndex - b.topicIndex || a.series - b.series);
}

// Run the local renderer once during generation. The delivered page does not load the application,
// require an account, connect to a server, or read the PPTX files to render their previews.
async function render(rows) {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    headless: true,
  });
  try {
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('request', (request) => errors.push('Unexpected request ' + request.url()));
    await page.setContent('<main id="view"></main>');
    await page.evaluate(() => {
      window.chrome.webview = {
        addEventListener() {},
        postMessage() {
          throw Error('Unexpected host message');
        },
      };
    });
    for (const [, name] of read(path.join(ui, 'index.html')).matchAll(
      /<script src="([\w-]+\.js)"><\/script>/g,
    )) {
      if (['qa.js', 'boot.js', 'android.js', 'mobile.js'].includes(name)) continue;
      const file = [ui, path.join(root, 'src/vendor'), path.join(root, 'nursebuddy/lib')]
        .map((folder) => path.join(folder, name))
        .find((file) => fs.existsSync(file));
      assert(file, 'Missing source ' + name);
      await page.addScriptTag({ path: file });
    }
    const data = [];
    for (let i = 0; i < rows.length; i += 12) {
      const batch = await page.evaluate(
        (entries) =>
          entries.map(({ id, name, category, path, pages }) => {
            const t = findDeck(id);
            const slides = makeDeck(t, t.name, false),
              design = { ...deckDesign(t), topic: t.name, slides };
            if (
              t.name !== name ||
              category !== t.category ||
              slides.length !== pages ||
              !slides.every((s) => s.n)
            )
              throw Error('Export differs from source or missing notes ' + id);
            const keywords = [
              ...t.titles,
              colorNames[t.theme],
              coverOptions[design.coverMode],
              ...slides.flatMap((s) => [s.b, layoutOptions[s.kind]]),
            ].join(' ');
            return {
              id,
              name,
              category,
              path,
              keywords,
              example: !!slides[0].example,
              slides: slides.map((s, j) => ({
                title: s.t,
                note: s.n,
                html: slideHtml(s, j, slides.length, design),
              })),
            };
          }),
        rows.slice(i, i + 12),
      );
      for (const deck of batch)
        for (const slide of deck.slides) {
          for (const [, name] of slide.html.matchAll(/src="([^"]+)"/g))
            assert(photos.includes(name), 'Unbundled photo ' + name);
        }
      data.push(...batch);
    }
    assert.deepEqual(errors, []);
    return { data, price: await page.evaluate(() => priceLabel()) };
  } finally {
    await browser.close();
  }
}

const css = String.raw`
:root{--ink:#14353e;--muted:#637981;--accent:#087365;--line:#dce6e6;--mint:#e3f5ee;color:var(--ink);background:#f5f8f8;font:15px/1.5 system-ui,"Microsoft YaHei",sans-serif}
*{box-sizing:border-box}
body,h1,h2,h3,p,figure,dialog{margin:0}
button,input,select,a{font:inherit;color:inherit}
a{text-decoration:none}
button,select,a{cursor:pointer}
button{border:0;background:none;padding:0}
button:disabled{opacity:.35;cursor:default}
[hidden]{display:none!important}
:focus-visible{outline:3px solid #28a78c;outline-offset:3px}
.shell{width:min(1320px,92%);margin-inline:auto}
header{background:white;border-bottom:1px solid var(--line)}
.bar,.brand,.credit,.category,.tools,.foot,.modalTitle,.controls,.docActions,.search,.metadata,.caption,.button{display:flex;align-items:center}
.bar,.tools,.foot,.modalTitle,.controls,.caption{justify-content:space-between}
.bar{height:66px;gap:18px}
.brand{gap:10px;font-size:19px;font-weight:750;letter-spacing:.05em}
.brand img{width:36px}
.brand span{font-size:14px;letter-spacing:.02em;font-weight:550;color:var(--muted);border-left:1px solid var(--line);margin-left:5px;padding-left:16px}
.credit{gap:6px;color:#576a70;font-size:14px}
.credit b{font-size:20px;color:#a95c26;font-variant-numeric:tabular-nums}
.hero{position:relative;isolation:isolate;background:#e3f4f0;overflow:hidden}
.hero:before{content:"";position:absolute;inset:0 0 0 33%;background:linear-gradient(90deg,#e3f4f0 2%,#e3f4f0e3 24%,#dfefec44 76%),var(--hero) center 40% / cover;z-index:-1}
.hero .shell{padding-block:34px 38px}
.hero h1{font-size:clamp(27px,3.1vw,42px);line-height:1.27;letter-spacing:.015em}
.hero h1 span{color:var(--accent)}
.hero p{margin:8px 0 22px;color:#3b6263;letter-spacing:.03em}
.search{background:white;border-radius:12px;box-shadow:0 4px 22px #1c534912;width:min(100%,600px);padding-inline:18px;gap:12px;min-height:52px}
.search:focus-within{box-shadow:0 0 0 2px var(--accent)}
.search svg{width:22px;color:var(--accent)}
.search input{width:100%;min-width:0;border:none;outline:none;line-height:2.5;background:none}
.search input::placeholder{color:#788c92}
.category{gap:5px 7px;flex-wrap:wrap;padding:22px 0 17px;border-bottom:1px solid var(--line)}
.category button,.tools button{border-radius:8px;padding:8px 13px;font-size:14px;color:#405d65}
.category button:hover,.tools button:hover,.outline button:hover{background:#e7f1ee}
.category button[aria-pressed=true]{background:var(--accent);color:white;font-weight:600}
.tools{gap:12px;margin:17px 0 15px;flex-wrap:wrap}
.tabs{display:flex;gap:6px;flex-wrap:wrap}
.tabs button{font-size:15px}
.tabs button[aria-pressed=true]{color:var(--accent);background:#dcf1eb;font-weight:700}
.tabs small{margin-left:7px;opacity:.85;font-weight:500}
#status{font-size:14px;color:var(--muted)}
#cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}
.card{border-radius:15px;overflow:hidden;background:white;box-shadow:0 2px 6px #223e4b07;border:1px solid #dbe5e5;transition:box-shadow .18s,border-color .18s}
.card:hover{border-color:#98c9c0;box-shadow:0 8px 26px #1a514717}
.art{position:relative;display:block;cursor:zoom-in;outline-offset:-3px}
.art .scene{pointer-events:none}
.film{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:4px;background:#ecf1f0}
.view{position:absolute;top:12px;right:12px;padding:6px 12px;font-size:13px;font-weight:600;color:white;background:#10343dde;opacity:0;transition:opacity .18s;border-radius:20px}
.art:hover .view,.art:focus .view{opacity:1}
.foot{padding:14px 16px 16px;gap:6px}
.foot h3{font-size:17px;line-height:1.4;font-weight:650;overflow-wrap:anywhere}
.foot h3 button{text-align:left}
.foot h3 button:hover{color:var(--accent)}
.metadata{margin-top:7px;gap:8px;flex-wrap:wrap;color:var(--muted);font-size:12px}
.label{padding:2px 6px;display:inline-block;background:#edf2f7;color:#526980;border-radius:4px}
.featured{background:#fff1db;color:#96511e}
.button{justify-content:center;flex:none;font-size:14px;font-weight:600;gap:6px;padding:10px 15px;background:var(--accent);border-radius:9px;color:white}
.button:hover{background:#005f55}
.button svg{width:17px;height:17px}
.foot .button{background:#ebf7f3;color:var(--accent);padding:9px 11px;font-size:13px}
.foot .button:hover{background:var(--accent);color:white}
#more,#clear{margin:24px auto 0;min-width:150px}
#empty{text-align:center;padding:56px 10px}
footer{font-size:13px;text-align:center;color:var(--muted);padding:32px 0}

body:has(dialog[open]){overflow:hidden}
#reader{width:min(1160px,96vw);height:94vh;height:94dvh;max-width:none;max-height:none;margin:auto;border:0;padding:0;border-radius:18px;box-shadow:0 15px 65px #081d2355;color:var(--ink)}
#reader[open]{display:grid;grid-template-rows:auto minmax(0,1fr)}
#reader::backdrop{background:#081f2bcc}
.modalTitle{gap:12px;padding:16px 20px;border-bottom:1px solid var(--line)}
.modalTitle h2{font-size:20px}
.modalTitle p{font-size:13px;margin-top:2px;color:var(--muted)}
.docActions{gap:18px}
#close{font-size:28px;color:var(--muted);width:32px;border-radius:8px}
#close:hover{color:var(--ink);background:#e9efef}
.workspace{display:grid;grid-template-columns:235px minmax(0,1fr);min-height:0}
.outline{position:relative;border-right:1px solid var(--line);padding:14px 12px;overflow:auto;overscroll-behavior:contain}
.outline button{display:flex;align-items:center;width:100%;text-align:left;gap:10px;border-radius:6px;padding:10px 9px;margin-bottom:3px;font-size:13px;line-height:1.55}
.outline button small{opacity:.65;align-self:flex-start;font-size:13px;font-variant-numeric:tabular-nums}
.outline button[aria-current=page]{background:var(--mint);color:var(--accent);font-weight:650}
.content{display:grid;grid-template-rows:auto minmax(0,1fr);min-height:0}
.controls{border-bottom:1px solid var(--line);padding:8px 21px 8px 12px;font-size:14px;gap:8px}
.controls button{color:var(--accent);padding:7px 9px}
.controls label{display:flex;align-items:center;gap:6px}
.controls input{accent-color:var(--accent);width:16px;height:16px}
#position{font-variant-numeric:tabular-nums;font-size:13px;margin:0 6px}
#pages{overflow:auto;overscroll-behavior:contain;background:#e7edee;padding:0 22px 26px}
#pages figure{padding-top:20px}
#pages figure:last-child{min-height:100%}
#pages .scene{box-shadow:0 2px 12px #0c323b12}
#pages figcaption{background:white;padding:15px 18px 17px;font-size:14px;color:#3c565c;line-height:1.85;border-top:1px solid var(--line);border-radius:0 0 9px 9px;white-space:pre-wrap;overflow-wrap:anywhere}
#pages figcaption b{color:var(--accent);margin-right:12px}
#pages.plain figcaption{display:none}
@media(max-width:1100px){
 #cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
 .workspace{grid-template-columns:200px minmax(0,1fr)}
 .hero:before{left:22%}
}
@media(max-width:760px){
 .brand span,.outline{display:none}
 .bar{height:56px}.brand{font-size:17px}.brand img{width:30px}
 .credit{font-size:12px}.credit b{font-size:17px}
 .hero .shell{padding-block:28px}
 .hero p{font-size:13px;margin-bottom:18px}
 .hero:before{left:20%;opacity:.45}
 .search{padding-inline:12px;min-height:46px;font-size:14px}
 .category{gap:5px 6px;padding-block:14px}
 .category button,.tabs button{font-size:14px;padding:7px 8px}
 .tabs{gap:3px}.tabs small{margin-left:4px}
 .tools{margin:12px 0;gap:8px}
 #status{font-size:12px}
 .foot{padding:11px}.foot h3{font-size:16px}
 .foot .button{padding:8px 9px}
 .metadata{gap:5px}
 #reader{height:100vh;height:100dvh;width:100%;border-radius:0}
 .modalTitle{padding:12px 10px}
 .modalTitle h2{font-size:16px}
 .modalTitle p{font-size:12px}
 .docActions{gap:6px}
 .docActions .button{padding:8px 10px;font-size:13px}
 .workspace{grid-template-columns:1fr}
 .controls{font-size:13px;padding:5px 10px 5px 3px}
 #pages{padding:0 7px 18px}
 #pages figure{padding-top:10px}
 #pages figcaption{padding:11px 13px;font-size:13px}
}
@media(max-width:660px){
 #cards{grid-template-columns:minmax(0,1fr)}
 .foot{padding:13px 14px}
 .tools{display:block}
 #status{display:block;margin:9px 0 0 7px}
 .category{display:grid;grid-template-columns:repeat(4,1fr);gap:3px 1px}
 .category button{padding:8px 0;font-size:13px}
 .category button:first-child{grid-column:span 4;text-align:left;padding-left:11px}
 .category button:first-child[aria-pressed=true]{background:transparent;color:var(--accent)}
}
`;

const body = String.raw`
<header><div class="bar shell">
 <div class="brand"><img alt="" src="ICON_DATA">护研智核<span>离线模板库</span></div>
 <div class="credit">试用价 <b>DISPLAY_PRICE</b> / 套</div>
</div></header>
<main>
 <section class="hero"><div class="shell">
   <h1>医护汇报 <span>PPT 模板库</span></h1>
   <p id="stats">正在载入模板…</p>
   <label class="search">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 6 6"/></svg>
    <input type="search" id="search" placeholder="搜索主题、科室或版式，如 跌倒、鱼骨图" aria-label="搜索模板">
   </label>
 </div></section>
 <div class="shell">
  <nav id="category" class="category" aria-label="按系列筛选"></nav>
  <div class="tools"><div id="tabs" class="tabs" role="group" aria-label="按内容筛选"></div><span id="status" role="status"></span></div>
  <section id="cards" aria-label="模板"></section>
  <button class="button" id="more" hidden>加载更多模板</button>
  <div id="empty" hidden><h3>没有找到符合条件的模板</h3><button class="button" id="clear">清空筛选</button></div>
  <noscript>请用启用 JavaScript 的浏览器打开本页。</noscript>
  <footer>请先解压整个资料包，并将本页与 export 文件夹放在同一目录。<br>示例仅供教学与排版参考，使用时请替换为经核实的脱敏资料。</footer>
 </div>
</main>
<dialog id="reader" aria-labelledby="subject">
 <div class="modalTitle">
  <div><h2 id="subject"></h2><p id="detail"></p></div>
  <div class="docActions"><a class="button" id="download" download></a><button id="close" aria-label="关闭预览" autofocus>×</button></div>
 </div>
 <div class="workspace">
  <nav class="outline" id="outline" aria-label="幻灯片目录"></nav>
  <div class="content">
   <div class="controls">
    <div><button id="previous">‹ 上一页</button><span id="position"></span><button id="next">下一页 ›</button></div>
    <label><input type="checkbox" id="notes" checked>显示讲稿</label>
   </div>
   <div id="pages" tabindex="0" role="region" aria-label="连续预览"></div>
  </div>
 </div>
</dialog>
`;

// Runs directly from file://. Each image is decoded once and shared across all slide previews.
async function start() {
  const $ = (id) => document.getElementById(id);
  const decode = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
  const stream = new Blob([decode($('decks').textContent)])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  const decks = await new Response(stream).json();
  const photos = JSON.parse($('photos').textContent);
  for (const name in photos)
    photos[name] = URL.createObjectURL(new Blob([decode(photos[name])], { type: 'image/jpeg' }));
  document.documentElement.style.setProperty('--hero', 'url("' + photos['photo-tower.jpg'] + '")');
  $('photos').remove();
  $('decks').remove();

  const esc = (value) =>
    String(value).replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]);
  const serial = (i) => String(i + 1).padStart(2, '0');
  const slide = (s) =>
    s.html.replace(/src="(photo-[\w-]+\.jpg)"/g, (_, name) => 'src="' + photos[name] + '"');
  const label = (d) => (d.example ? '完整教学示例' : '可编辑框架');
  const download =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>PPTX';
  const href = (d) => d.path.split('/').map(encodeURIComponent).join('/');
  const categories = ['全部系列', ...new Set(decks.map((d) => d.category))];
  const examples = decks.filter((d) => d.example).length;
  const types = ['全部', '完整教学示例', '可编辑框架'];
  const counts = [decks.length, examples, decks.length - examples];
  const keys = decks.map((d) =>
    [d.name, d.category, label(d), d.keywords, ...d.slides.flatMap((s) => [s.title, s.note])]
      .join(' ')
      .toLowerCase(),
  );
  let category = 0,
    filter = 0,
    results = [],
    shown = 0;

  $('stats').textContent =
    categories.length - 1 + ' 个系列　' + decks.length + ' 套模板　' + examples + ' 套完整教学示例';
  $('category').innerHTML = categories
    .map((name, i) => '<button data-key="' + i + '">' + esc(name) + '</button>')
    .join('');
  $('tabs').innerHTML = types
    .map((name, i) =>
      counts[i] ? '<button data-key="' + i + '">' + name + '<small>' + counts[i] + '</small></button>' : '',
    )
    .join('');

  function card(d) {
    const open = 'data-id="' + esc(d.id) + '" aria-label="预览' + esc(d.name) + '"';
    return (
      '<article class="card"><div class="art" role="button" tabindex="0" ' +
      open +
      '>' +
      '<div aria-hidden="true">' +
      slide(d.slides[0]) +
      '<div class="film">' +
      [3, 6, 10].map((i) => slide(d.slides[i])).join('') +
      '</div></div>' +
      '<span class="view">预览全套</span></div>' +
      '<div class="foot"><div><h3><button ' +
      open +
      ' tabindex="-1">' +
      esc(d.name) +
      '</button></h3>' +
      '<div class="metadata"><span class="label ' +
      (d.example ? 'featured' : '') +
      '">' +
      label(d) +
      '</span>' +
      esc(d.category) +
      ' · ' +
      d.slides.length +
      ' 页</div></div>' +
      '<a class="button" download href="' +
      href(d) +
      '" aria-label="下载' +
      esc(d.name) +
      ' PPTX">' +
      download +
      '</a></div></article>'
    );
  }
  function more() {
    const batch = results.slice(shown, shown + 12);
    $('cards').insertAdjacentHTML('beforeend', batch.map(card).join(''));
    shown += batch.length;
    $('more').hidden = shown >= results.length;
    $('more').textContent = '加载更多模板（剩余 ' + (results.length - shown) + ' 套）';
  }
  function refresh() {
    const tokens = $('search').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    results = decks.filter(
      (d, i) =>
        (!category || d.category === categories[category]) &&
        (!filter || d.example === (filter === 1)) &&
        tokens.every((token) => keys[i].includes(token)),
    );
    for (const [container, current] of [
      ['category', category],
      ['tabs', filter],
    ])
      for (const el of $(container).children)
        el.setAttribute('aria-pressed', String(+el.dataset.key === current));
    $('status').textContent = results.length + ' 套模板 · 点击封面查看全套与讲稿';
    $('empty').hidden = !!results.length;
    $('cards').replaceChildren();
    shown = 0;
    more();
  }
  for (const id of ['tabs', 'category'])
    $(id).onclick = (e) => {
      const button = e.target.closest('[data-key]');
      if (!button) return;
      if (id === 'tabs') filter = +button.dataset.key;
      else category = +button.dataset.key;
      refresh();
    };
  $('clear').onclick = () => {
    category = filter = 0;
    $('search').value = '';
    refresh();
    $('search').focus();
  };
  $('search').oninput = refresh;
  $('more').onclick = more;
  refresh();

  const reader = $('reader'),
    pages = $('pages'),
    outline = $('outline');
  let active = -1;
  function highlight(i) {
    if (i === active) return;
    active = i;
    $('position').textContent = serial(i) + ' / ' + pages.children.length;
    $('previous').disabled = i === 0;
    $('next').disabled = i === pages.children.length - 1;
    for (const button of outline.children) button.removeAttribute('aria-current');
    const button = outline.children[i];
    button.setAttribute('aria-current', 'page');
    if (
      button.offsetTop < outline.scrollTop ||
      button.offsetTop + button.offsetHeight > outline.scrollTop + outline.clientHeight
    )
      outline.scrollTop = button.offsetTop - outline.clientHeight / 2;
  }
  function jump(i) {
    if (!pages.children[i]) return;
    const offset = pages.children[i].getBoundingClientRect().top - pages.getBoundingClientRect().top;
    pages.scrollTop += offset;
    highlight(i);
  }
  pages.onscroll = () => {
    if (!reader.open || !pages.children.length) return;
    const top =
      pages.getBoundingClientRect().top +
      Math.min(pages.clientHeight, pages.firstElementChild.offsetHeight) * 0.38;
    const bottom = pages.scrollHeight - pages.scrollTop - pages.clientHeight <= 2;
    let i = pages.children.length - 1;
    if (!bottom) while (i > 0 && pages.children[i].getBoundingClientRect().top > top) i--;
    highlight(i);
  };
  $('notes').onchange = () => {
    pages.classList.toggle('plain', !$('notes').checked);
    jump(active);
  };
  $('previous').onclick = () => jump(active - 1);
  $('next').onclick = () => jump(active + 1);
  outline.onclick = pages.onclick = (e) => {
    const el = e.target.closest('[data-jump]');
    if (el) jump(+el.dataset.jump - 1);
  };
  reader.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      jump(active + (e.key === 'ArrowRight' ? 1 : -1));
    }
  };
  $('close').onclick = () => reader.close();
  reader.onclick = (e) => {
    if (e.target !== reader) return;
    const r = reader.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      reader.close();
  };
  reader.onclose = () => {
    pages.replaceChildren();
    outline.replaceChildren();
  };
  function show(id) {
    const deck = decks.find((d) => d.id === id);
    $('subject').textContent = deck.name;
    $('detail').textContent = deck.category + ' · ' + label(deck);
    $('download').href = href(deck);
    $('download').innerHTML = download;
    $('download').setAttribute('aria-label', '下载' + deck.name + ' PPTX');
    outline.innerHTML = deck.slides
      .map(
        (s, i) =>
          '<button data-jump="' + (i + 1) + '"><small>' + serial(i) + '</small>' + esc(s.title) + '</button>',
      )
      .join('');
    pages.innerHTML = deck.slides
      .map(
        (s, i) =>
          '<figure aria-label="第 ' +
          (i + 1) +
          ' 页">' +
          slide(s) +
          '<figcaption><b>' +
          serial(i) +
          ' 讲稿</b>' +
          esc(s.note) +
          '</figcaption></figure>',
      )
      .join('');
    active = -1;
    reader.showModal();
    outline.scrollTop = 0;
    jump(0);
  }
  $('cards').onclick = (e) => {
    const item = e.target.closest('[data-id]');
    if (item) show(item.dataset.id);
  };
  $('cards').onkeydown = (e) => {
    if (e.target.matches('.art') && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      show(e.target.dataset.id);
    }
  };
}

async function run() {
  const [dir, out] = process.argv.slice(2);
  assert(
    dir && out && /\.html$/i.test(out),
    'Usage: node scripts/deck-catalog.cjs build/deck-17 build/catalog-qa/index.html',
  );
  const { data, price } = await render(readPackages(dir));
  const images = Object.fromEntries(
    photos.map((name) => [name, fs.readFileSync(path.join(ui, name)).toString('base64')]),
  );
  const mark = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ui, 'mark.svg')).toString('base64');
  const scene = read(path.join(ui, 'resources.css'))
    .match(/^\.scene[^{]*\{[^}]*\}/gm)
    .join('\n');
  const packed = gzipSync(JSON.stringify(data), { level: 7 }).toString('base64');
  const script = (
    '(' +
    start.toString() +
    ")().catch(error=>{console.error(error);document.getElementById('stats').textContent='无法载入预览，请用新版 Edge、Chrome 或 Safari 打开本页。';});"
  ).replace(/\r\n/g, '\n');
  const hash = createHash('sha256').update(script).digest('base64');
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'">
<title>医护汇报 PPT 模板库 · 护研智核</title>
<link rel="icon" href="${mark}">
<style>${css}\n${scene}</style></head>
<body>${body.replace('ICON_DATA', mark).replace('DISPLAY_PRICE', price)}
<script type="application/json" id="photos">${JSON.stringify(images)}</script>
<script type="application/octet-stream" id="decks">${packed}</script>
<script>${script}</script></body></html>\n`;
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(
    data.length +
      ' templates, ' +
      data.filter((d) => d.example).length +
      ' examples, ' +
      photos.length +
      ' photos, ' +
      Math.ceil(Buffer.byteLength(html) / 1024) +
      ' KiB → ' +
      out,
  );
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
