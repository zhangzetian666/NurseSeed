// Offline catalogue checks. Validate citation identifiers and routing, not remote availability.
const assert = require('node:assert/strict');
const clinical = require('../nursebuddy/lib/clinical');
const library = require('../nursebuddy/lib/library');
const ids = rows => rows.map(x => x.id);
const types = {
  concept: ['cc', 32, 4], theory: ['ct', 16, 6], scale: ['cs', 8, 4],
  form: ['cf', 10, 3], journal: ['cj', 6, 2],
};
const scales = ['PHQ-9', 'GAD-7', 'PSQI', 'Barthel', 'Braden', 'Morse', 'NRS', 'WHO-5'];
const refCounts = {};
let fieldCount = 0;
const text = (s, where) => {
  assert.equal(typeof s, 'string', where);
  assert(s.trim().length && !/\uFFFD|\bundefined\b|\[object Object\]/.test(s), where);
};
const unique = (values, where) => assert.equal(new Set(values).size, values.length, where);
const find = (row, term) => assert(
  ids(clinical.search(row.type, term)).includes(row.id), row.id + ' 无法按“' + term + '”检索',
);

function groups(type, mode) {
  const cards = clinical.records.filter(x => x.type === type);
  const grouped = clinical.listGroups(type, mode);
  unique(grouped.map(x => x.name), type);
  assert.equal(grouped.reduce((total, g) => total + g.count, 0), cards.length);
  for (const g of grouped) {
    text(g.name, type + ' 分组');
    const expected = ids(cards.filter(x => x[mode] === g.name));
    assert.equal(g.count, expected.length);
    assert.deepEqual(ids(clinical.search(type, '', g.name, mode)), expected);
  }
}

function references(row) {
  const refs = clinical.provenance(row);
  assert(refs.length > 0, row.id + ' 缺少来源');
  assert.equal(refs.length, row.refs.length);
  unique(refs.map(r => r.url), row.id + ' 引用重复');
  refs.forEach((r, i) => {
    const where = row.id + ' 来源 ' + i;
    assert.equal(r.index, i, where);
    assert.equal(r.title, row.refs[i].title);
    assert.equal(r.url, row.refs[i].url);
    text(r.title, where);
    assert.doesNotMatch(r.url, /\s/, where);
    const url = new URL(r.url);
    assert.equal(url.protocol, 'https:', where);
    assert(!url.username && !url.password && url.pathname !== '/', where);
    refCounts[r.label] = (refCounts[r.label] || 0) + 1;
    if (url.hostname === 'pubmed.ncbi.nlm.nih.gov') {
      assert.match(url.pathname, /^\/[1-9]\d*\/?$/, where);
      const pmid = url.pathname.split('/')[1];
      assert(r.title.includes(pmid), where);
      assert.equal(r.label, 'PubMed 题录');
      assert.equal(r.query, 'PMID: ' + pmid);
    } else if (url.hostname === 'doi.org') {
      const doi = decodeURIComponent(url.pathname.slice(1));
      assert.match(doi, /^10\.\d{4,9}\/\S+$/, where);
      assert(r.title.toLowerCase().includes(doi.toLowerCase()), where);
      assert.equal(r.label, 'DOI 出版页');
      assert.equal(r.query, doi);
    } else {
      assert.equal(r.query, url.hostname === 'pmc.ncbi.nlm.nih.gov' ? url.pathname.split('/')[2] : '', where);
      if (url.hostname === 'pmc.ncbi.nlm.nih.gov') {
        assert.match(url.pathname, /^\/articles\/PMC\d+\/?$/, where);
        assert.equal(r.label, '开放全文');
      } else {
        assert.equal(r.label, /\.pdf$/i.test(url.pathname) ? 'PDF 资料' : '来源页面');
      }
    }
    if (r.query) find(row, r.query);
  });
}

function form(row) {
  assert.deepEqual(row.sections.map(s => s.title), ['记录要点', '模拟案例', '交接范例']);
  assert(row.fields.length >= 6, row.id);
  unique(row.fields.map(f => f.label), row.id + ' 字段重复');
  for (const field of row.fields) {
    text(field.label, row.id);
    find(row, field.label);
    assert(field.options.length >= 2, field.label);
    unique(field.options, row.id + ' ' + field.label);
    for (const option of field.options) {
      text(option, field.label);
      find(row, option);
    }
    fieldCount++;
  }
}

const cards = clinical.records;
unique(ids(cards), '资料编号重复');
unique(cards.map(x => x.name), '标题重复');
assert.deepEqual(ids(cards).sort(), Object.keys(clinical.byId).sort());
assert.deepEqual(ids(clinical.search('', '  ')), ids(cards));
assert.deepEqual(clinical.tabs.map(t => t.key).sort(), Object.keys(types).sort());
for (const tab of clinical.tabs) {
  const [prefix, count] = types[tab.key];
  assert.equal(tab.name, clinical.labels[tab.key]);
  assert.equal(tab.count, count);
  const expected = Array.from({ length: count }, (_, i) => prefix + String(i + 1).padStart(2, '0'));
  assert.deepEqual(ids(clinical.search(tab.key, '', '全部')).sort(), expected);
  groups(tab.key, 'group');
}
groups('scale', 'scene');
for (const row of cards) {
  assert.equal(clinical.byId[row.id], row);
  assert.equal(library.lookup(row.id), row);
  assert.equal(row.category, clinical.labels[row.type]);
  assert.equal(row.name, row.title);
  assert.equal(row.intro, row.summary);
  for (const key of ['name', 'intro', 'abbr', 'group']) text(row[key], row.id + ' ' + key);
  find(row, row.name);
  find(row, row.abbr);
  const brief = clinical.brief(row);
  assert.equal(brief.id, row.id);
  assert.equal(brief.name, row.name);
  assert(!brief.searchText && !brief.sections && !brief.refs);
  assert(row.sections.length >= types[row.type][2], row.id);
  unique(row.sections.map(s => s.title), row.id);
  unique(row.sections.map(s => s.body), row.id);
  const paragraphs = library.paragraphs(row);
  assert.equal(paragraphs.length, row.sections.length);
  row.sections.forEach((s, i) => {
    text(s.title, row.id);
    text(s.body, row.id);
    assert(s.body.trim().length >= 30, row.id + ' 正文过短 ' + s.title);
    assert.deepEqual(paragraphs[i], { n: i + 1, title: s.title, body: s.body });
    find(row, s.title);
  });
  references(row);
  unique(row.links, row.id + ' 重复关联');
  assert(!row.links.includes(row.id));
  if (row.type !== 'journal') assert(row.links.length >= 2, row.id);
  assert.deepEqual(ids(clinical.neighbors(row)), row.links, row.id + ' 存在失效的关联编号');
  if (row.type === 'theory') {
    assert.equal(row.model.length, 3);
    assert(row.links.includes(row.contrast));
    assert.equal(clinical.byId[row.contrast].type, 'theory');
    assert(row.sections.some(s => s.body.includes(row.model.join(' → '))));
    assert(row.sections.some(s => s.title.includes('写法示例') && s.body.includes(row.name)));
  }
  if (row.type === 'scale') {
    assert.equal(row.abbr, scales[Number(row.id.slice(2)) - 1]);
    find(row, row.scene);
  }
  if (row.type === 'form') form(row);
}

// Search across titles, aliases, abstracts, sources and form fields. All tokens must match.
for (const [type, term, first] of [
  ['concept', '复原力', 'cc01'], ['concept', '心理弹性 CD-RISC', 'cc01'],
  ['concept', '同情疲劳', 'cc17'], ['concept', '共情疲劳', 'cc17'],
  ['concept', '压疮', 'cc05'], ['theory', 'Orem 自护', 'ct01'],
  ['scale', '  phq9  ', 'cs01'], ['form', '事件见证 发现地点', 'cf01'],
  ['journal', 'bmc nursing', 'cj04'],
]) assert.equal(clinical.search(type, term)[0]?.id, first, term);
assert.deepEqual(ids(clinical.search('scale', '', '情绪评估', 'scene')).sort(), ['cs01', 'cs02']);
assert.deepEqual(clinical.search('scale', 'PHQ-9', '皮肤护理', 'scene'), []);
assert.deepEqual(clinical.search('', '复原力 zz_no_such_term'), []);
assert.deepEqual(ids(clinical.neighbors(clinical.byId.cc05)).slice(0, 2), ['cs05', 'cf02']);

// Saved IDs are shared across the old catalogue and the new cards. Reject invalid storage entries.
const saved = ['nb001', 'cc05', 'cs01', 'ct07', 'cf01', 'cj04'];
const invalid = [null, 1, true, ['nb001'], {}, '__proto__', 'constructor', 'nb999', 'cc99', 'cf01\n'];
for (const id of invalid) assert.equal(library.lookup(id), undefined);
assert.deepEqual(library.validIds(saved.concat(invalid, saved)), saved);
assert.deepEqual(library.validIds('nb001'), []);
assert.deepEqual(ids(library.items(saved, '', '', saved)), saved);
for (const [q, id] of [['phq9', 'cs01'], ['压疮', 'cc05'], ['事件见证', 'cf01']]) {
  const hits = library.items(saved, '', q, [id]);
  assert(hits.some(x => x.id === id && x.kind === 'book' && x.liked), q);
  assert(hits.every(x => saved.includes(x.id) && x.liked === (x.id === id)));
}
assert.deepEqual(library.items([], '', 'PHQ-9', []), []);
assert.equal(library.items(null, '', 'PHQ-9', [])[0].id, 'cs01');
assert.equal(library.items(null, '全部', 'PHQ-9', [])[0].id, 'cs01');
assert.equal(library.items(null,'全部','',[]).length,library.all.length+cards.length);
// Every bundled title and every supported source ID/URL must lead back to the
// original item, regardless of which of the two main search boxes was used.
let checkedQueries = 0;
for (const row of library.combined) {
  const links = row.refs ? clinical.provenance(row).filter(r => r.query).flatMap(r => [r.query, r.url]) : [];
  for (const q of [row.title, ...links]) {
    const catalog = ids(library.items(null, '全部', q, []));
    assert(catalog.includes(row.id), row.id + ' missing from ' + q);
    assert.deepEqual(ids(library.items(null, null, q, [])), catalog, q);
    checkedQueries++;
  }
}
console.log('PASS library and home search for', checkedQueries, 'titles, identifiers and links');
for(const [term,id] of [
  ['作者：Bandura','ct09'],['Title: Resilience a concept analysis','cc01'],['自我效能感','cc02'],
  ['压力性损伤 OR 压疮','cc05'],['跌倒 AND Morse','cs06'],['ＰＨＱ－９','cs01'],
  ['奥瑞姆 自我护理','ct01'],['照顾者负担','cc03'],['PMID: 17474940','cc01'],
  ['https://doi.org/10.1037%2F0033-295X.84.2.191','cc02']
]){
  const hits=library.items(null,'全部',term,[]);
  assert.equal(hits[0]?.id,id,term);
  assert.deepEqual(ids(hits),ids(library.items(null,null,term,[])));
}
assert.equal(library.items(null,'全部','10.1037/0033-295X.84.2.19',[]).length,0);
assert.equal(library.items(null,'全部','PMID 1747494',[]).length,0);
assert.equal(library.items(null, '', '', []).length, 52);
assert.deepEqual(library.validIds(ids(library.all)), ids(library.all));
for (const g of library.groups) {
  const items = library.items(null, g.name, '', []);
  assert.equal(items.length, g.count);
  assert(items.every(x => x.kind === g.kind && x.category === g.name));
}
assert.equal(library.terms('').length, 222);
assert(library.terms('pico').some(t => t.term === 'PICO' && t.definition.includes('结局')));
assert.equal(Object.keys(library.quizzes).length, 4);
for (const quiz of Object.values(library.quizzes)) {
  assert(quiz.length > 0);
  for (const item of quiz) assert(item.question && item.why && item.choices[item.correct]);
}
console.log('PASS nursebuddy clinical:', cards.length, 'cards,', fieldCount, 'form fields,', refCounts);
