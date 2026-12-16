// Run with Node.js 22+ on any host. The Windows smoke test exercises WebView2 and Office files.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
process.chdir(path.resolve(__dirname, '..'));
const env = vm.createContext({
  window: { chrome: { webview: { addEventListener() {} } } },
  document: { addEventListener() {} },
  crypto,
  URL,
  jStat: require('../src/vendor/jstat.js').jStat,
});
for (let file of [
  'core',
  'catalog',
  'research',
  'quality',
  'learn',
  'outputs',
  'evidence',
  'imports',
  'data',
  'templates',
  'deck-credits',
  'deck-content',
  'deck-figures',
  'deck-render',
  'deck-studio',
  'search',
])
  vm.runInContext(fs.readFileSync('src/ui/' + file + '.js', 'utf8'), env, { filename: file });
const run = (code) => vm.runInContext(code, env);
const {
  parseReferences,
  mergePapers,
  readModelDeck,
  scan,
  analyze,
  pareto,
  gantt,
  deckTemplates,
  makeDeck,
  slideScene,
  deckDesign,
  slideHtml,
  glossary,
  csvText,
} = run(
  '({parseReferences,mergePapers,readModelDeck,scan,analyze,pareto,gantt,deckTemplates,makeDeck,slideScene,deckDesign,slideHtml,glossary,csvText})',
);
assert.ok(Object.keys(glossary).length >= 200);
const { searchParams, searchScope, projectMatches } = run('({searchParams, searchScope, projectMatches})');
assert.deepEqual([...searchScope('住院患者跌倒', 'auto', 'title')], ['OpenAlex', 'Crossref']);
assert.deepEqual(
  [...searchScope('pressure injury', 'auto', 'title')],
  ['PubMed', 'Europe PMC', 'Crossref', 'OpenAlex'],
);
assert.equal(searchParams('作者：李小妹', 'auto', 'any').field, 'author');
assert.equal(searchParams('title: Pressure injury', 'auto', 'any').field, 'title');
assert.equal(searchParams('https://doi.org/10.1000/a%2Fb', 'auto', 'any').query, '10.1000/a/b');
assert.throws(() => searchParams('https://example.org/publication', 'auto', 'any'));
assert.throws(() => searchParams('10.1234', 'auto', 'doi'));
const { paperLinks } = run('({paperLinks})');
assert.equal(searchParams('PMID: 18332052', 'auto', 'any').query, '18332052[uid]');
assert.equal(searchParams('https://pubmed.ncbi.nlm.nih.gov/18332052/?ref=test', 'auto', 'any').query, '18332052[uid]');
assert.equal(searchParams('DOI：10.1136/bmj.n71。', 'auto', 'any').query, '10.1136/bmj.n71');
assert.deepEqual([...searchScope('18332052[uid]', 'auto', 'any')], ['PubMed','Europe PMC']);
const article = parseReferences('TI  - 题1\nUR  - https://pubmed.ncbi.nlm.nih.gov/18332052/', '知网')[0];
assert.equal(article.pmid, '18332052');
const encoded = parseReferences('TI  - 题2\nUR  - https://doi.org/10.1111/a%23b%3Fc', '万方')[0];
assert.equal(encoded.doi, '10.1111/a#b?c');
assert.equal(encoded.link, 'https://doi.org/10.1111/a%23b%3Fc');
const urls = paperLinks({ ...article, doi: encoded.doi, full: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2287238/',
  link: 'https://pubmed.ncbi.nlm.nih.gov/1234/' });
assert.deepEqual(Array.from(urls, (item) => item.url), [
  'https://pmc.ncbi.nlm.nih.gov/articles/PMC2287238/', 'https://pubmed.ncbi.nlm.nih.gov/18332052/',
  'https://europepmc.org/article/MED/18332052', encoded.link,
]);
for (const bad of ['https://name@www.cnki.net/abc', 'https://www.cnki.net:88/a', 'javascript:alert(1)',
  'https://openalex.org.fake.example/W123', 'https://pubmed.ncbi.nlm.nih.gov/bad/', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2/more'])
  assert.equal(paperLinks({ link: bad, full: bad }).length, 0);
const imported = { source: '万方、知网', title: '护理教学方法', authors: '模拟作者', doi: '10.1000/ABC' };
assert.equal(searchScope('模拟作者', '知网', 'author').length, 0);
assert.ok(projectMatches(imported, searchParams('模拟', '万方', 'author')));
assert.ok(projectMatches(imported, searchParams('护理教', '知网', 'title')));
assert.ok(projectMatches(imported, searchParams('10.1000/abc', '项目题录', 'any')));
assert.ok(!projectMatches(imported, searchParams('模拟', '知网', 'title')));
assert.ok(!projectMatches(imported, searchParams('模拟', '维普网', 'author')));
const samples = [
  [
    '万方',
    'TY  - JOUR\nAU  - 甲\nAU  - 乙\nTI  - 题名测试\nJO  - 刊名\nPY  - 2020/01/01\nAB  - 第一行\n  第二行\nDO  - 10.1234/ab\nER  -',
  ],
  [
    '知网',
    'SrcDatabase-来源库: 期刊\nTitle-题名: 题名测试\nAuthor-作者: 甲\nSource-文献来源: 刊名\nYear-年: 2020\nDOI-DOI: 10.1234/AB',
  ],
  ['维普网', '%0 Journal Article\n%T 题名测试\n%A 甲\n%J 刊名\n%D 2020\n%R https://doi.org/10.1234/ab'],
  ['中华医学会', 'RT Journal Article\nA1 甲\nT1 题名测试\nJF 刊名\nYR 2020\nDO 10.1234/ab'],
  [
    '万方',
    '{Reference Type}: Journal Article\n{Title}: 题名测试\n{Author}: 甲\n{Journal}: 刊名\n{Year}: 2020\n{DOI}: 10.1234/ab',
  ],
  ['知网', '[1] 甲.题名测试[J].刊名,2020,5(3):1-2. DOI:10.1234/ab.'],
  ['维普网', '题名\t作者\t年份\t刊名\tDOI\n题名测试\t甲\t2020\t刊名\t10.1234/ab'],
  [
    '中华医学会',
    '"Title","Year","Journal","DOI","Author","Abstract"\n"题名测试",2020,"刊名",10.1234/ab,甲,"摘要,第二行\n第三行"',
  ],
];
const library = [];
for (let [db, text] of samples) {
  const items = parseReferences(text, db);
  assert.equal(items.length, 1);
  const x = items[0];
  assert.equal(x.title, '题名测试');
  assert.equal(x.journal, '刊名');
  assert.equal(x.year, '2020');
  assert.equal(x.doi.toLowerCase(), '10.1234/ab');
  assert.equal(mergePapers(library, items), library.length === 1 && library[0].notes ? 1 : 0);
  library[0].notes = '保留笔记';
}
assert.equal(library.length, 1);
assert.equal(library[0].summary, '第一行 第二行');
assert.equal(library[0].source, '万方、知网、维普网、中华医学会');
assert.equal(library[0].notes, '保留笔记');
assert.equal(mergePapers(library, [{ ...library[0], doi: '10.5678/y' }]), 0);
assert.equal(
  parseReferences('TI  - 题1\nUR  - https://www.cnki.net.example.org/\nER  -\nTI  - 题2', '知网')[0].link,
  '',
);
assert.equal(parseReferences('TI  - 题1\nER  -\nTI  - 题2', '知网').length, 2);
assert.throws(() => parseReferences('无题录', '知网'));
assert.throws(() => parseReferences('TI  - 题\nER  -\n'.repeat(501), '知网'));
assert.ok(csvText([['=1+1']]).includes("'=1+1"));
console.log('8 citation formats, limits, origin validation and deduplication passed');
assert.equal(
  scan([
    ['姓名', '组别'],
    ['甲', '1'],
  ]).bad[0],
  0,
);
function stats(rows, method) {
  return analyze({ ...scan([['x', 'y'], ...rows.map((r) => r.map(String))]), x: 0, y: 1, method }).text;
}
assert.match(
  stats(
    [
      ['甲', 1],
      ['甲', 2],
      ['乙', 3],
      ['乙', 4],
    ],
    1,
  ),
  /P = 0.1056/,
);
assert.match(
  stats(
    [
      [1, 2],
      [2, 4],
      [3, 6],
    ],
    4,
  ),
  /R² = 1/,
);
assert.match(
  stats(
    [
      ['A', 'B'],
      ['B', 'A'],
    ],
    3,
  ),
  /期望数偏小/,
);
assert.equal(pareto('A,5\nB,2\nB,4')[0][1], 6);
assert.throws(() => gantt('A,1,3\nB,3,1,1'));
assert.equal(gantt('A,1,3\nB,4,1,1').length, 2);
assert.equal(deckTemplates.length, 120);
const photos = fs.readFileSync('src/DeckPhotos.props', 'utf8').match(/photo-[a-z0-9_-]+\.jpg/g) || [];
assert.deepEqual(photos.sort(), Object.keys(run('deckCredits')).map(id => 'photo-' + id + '.jpg').sort());
for (const photo of photos) assert.ok(fs.lstatSync('src/ui/' + photo).isFile(), photo);
let n = 0;
for (const t of deckTemplates) {
  let design = deckDesign(t);
  let slides = makeDeck(t, t.name, false);
  assert.equal(slides.length, 14);
  for (let [i, s] of slides.entries()) {
    n++;
    assert.ok(s.n && s.t && s.b);
    assert.doesNotMatch(s.b, /undefined|\[object Object\]/);
    const parts = slideScene(s, i, slides.length, { ...design, slides });
    for (const image of parts.filter(o => o.type === 'image' && o.src.startsWith('photo-')))
      assert.ok(photos.includes(image.src), t.id + ' missing packaged photo ' + image.src);
    if (s.kind && !['cover', 'divider', 'closing'].includes(s.kind))
      assert.ok(run('deckFits')(s.kind, run('splitDeckRows')(s.b)), t.id + ' ' + s.t + ' ' + s.kind);
    for (const { x, y, w, h } of parts)
      assert.ok(
        x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1280.001 && y + h <= 720.001,
        `${t.id} page ${i + 1} out of bounds`,
      );
  }
}
assert.ok(slideHtml({ t: '<div>', b: '&' }, 0, 8, {}).includes('&lt;div&gt;'));
const item = { t: '页', b: '正文', n: '备注' };
assert.equal(readModelDeck(JSON.stringify([item, item])).length, 2);
assert.throws(() => readModelDeck('[{}]'));
assert.throws(() => readModelDeck('not JSON'));
console.log(`Statistics, charts, ${n} slide layouts, escaping and model output validation passed`);
const storage = {},
  local = {};
let app,
  opens = 0;
global.Page = (obj) => {
  app = obj;
};
global.wx = {
  env: { USER_DATA_PATH: '/mock' },
  getStorageSync: (k) => storage[k],
  setStorageSync: (k, v) => (storage[k] = v),
  pageScrollTo() {},
  getFileSystemManager: () => ({
    writeFile({ filePath, data, encoding, success }) {
      local[filePath] = Buffer.from(data, encoding);
      success();
    },
  }),
  openDocument({ filePath, showMenu, success }) {
    assert.ok(showMenu);
    assert.deepEqual(local[filePath], fs.readFileSync('nursebuddy/resources/' + path.basename(filePath)));
    opens++;
    success();
  },
};
require('../nursebuddy/pages/index/index.js');
app.setData = function (vals) {
  for (const [k, v] of Object.entries(vals)) {
    let m = k.match(/^pico\[(\d)\]$/);
    if (m) this.data.pico[+m[1]] = v;
    else this.data[k] = v;
  }
};
app.onLoad();
assert.equal(app.data.items.length, 52);
const event = (dataset) => ({ currentTarget: { dataset } });
for (const { id } of app.data.items) {
  app.select(event({ id }));
  app.download();
  app.download();
  app.close();
}
assert.equal(opens, 104);
assert.equal(storage.recent.length, 52);
app.toggle(event({ id: 'nb001' }));
app.go(event({ tab: 2 }));
assert.equal(app.data.items.length, 1);
app.go(event({ tab: 0 }));
app.search({ detail: { value: 'PICO' } });
assert.ok(app.data.items.length > 0 && app.data.items.length < 52);
['甲', '乙', '丙', '丁'].forEach((value, i) => app.fill({ ...event({ i }), detail: { value } }));
app.generate();
assert.equal(app.data.result, '在甲中，乙与丙相比，丁有何差异？');
console.log(
  `nursebuddy simulated WeChat storage and openDocument passed (${opens} exact document matches), favorites, search and PICO passed`,
);
