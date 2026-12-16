// node tests/buddy-literature.cjs
// Add --live for a separate Edge CORS check using fixed public bibliographic terms.
const assert = require('node:assert/strict');
const { search } = require('../nursebuddy/lib/literature.js');
const cross = 'api.crossref.org';
const europe = 'www.ebi.ac.uk';
const doi = '10.1234/Journal.1';
const work = {
  title: ['Nursing &amp; care'], DOI: doi, author: [{ given: 'Linda H.', family: 'Aiken' }],
  'container-title': ['Journal of testing'], issued: { 'date-parts': [[2020]] },
  URL: 'https://other.invalid/a',
};
const abstract = 'Evidence for nursing. '.repeat(120).trim();
const paper = {
  title: 'Nursing & care.', authorString: 'Aiken LH.', pmid: '33780438', doi: doi.toLowerCase(),
  pmcid: 'PMC12345', pubYear: '2020', journalInfo: { journal: { title: 'Journal of testing' } },
  abstractText: '<h4>Introduction</h4><p>' + abstract + '</p>', fullTextUrlList: ['https://other.invalid'],
};
const call = ({ url, method, timeout }) => {
  const dest = new URL(url);
  assert.equal(method, 'GET');
  assert([cross, europe].includes(dest.host) && dest.protocol === 'https:');
  assert(timeout > 0 && timeout <= 30000);
  return dest;
};
const response = (data, statusCode = 200) => ({ data, statusCode });
const one = (...items) => response({ message: { items } });
const two = (...result) => response({ resultList: { result } });
const noop = () => {};

async function fixtures() {
  let calls = [];
  global.wx = { request(options) { calls.push(options); } };
  for (const value of [
    '', '住院号 A109', '138 0000 0000', '手机号１３８００００００００', 'abc@example.test',
    '31000019991212000X', '姓名：王某', '病历：咳嗽', 'https://example.test/?q=护理', 'doi:10.42/',
    'PMID: 123A', 'https://pubmed.ncbi.nlm.nih.gov.other.invalid/33780438/', 'a'.repeat(350),
  ]) {
    const refused = await search(value, 'any');
    assert.equal(refused.rows.length, 0);
    assert.equal(refused.errors.length, 1);
  }
  assert.equal(calls.length, 0);

  const snapshots = [];
  const task = search('Aiken LH', 'author', (event) => snapshots.push(event));
  assert.deepEqual(calls.map((o) => call(o).host), [cross, europe]);
  assert.equal(call(calls[0]).searchParams.get('query.author'), 'Aiken LH');
  assert.equal(call(calls[1]).searchParams.get('query'), 'AUTH:"Aiken LH"');
  calls[0].success(one(work, work));
  await Promise.resolve();
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0].rows.length, 1);
  const first = snapshots[0].rows[0];
  assert.equal(first.title, 'Nursing & care');
  assert.equal(first.summary, '');
  assert.equal(first.full, '');
  assert.equal(first.link, 'https://doi.org/' + doi);
  calls[1].success(two(paper));
  const done = await task;
  assert.equal(done.rows.length, 1);
  const result = done.rows[0];
  assert.equal(result.summary, 'Introduction ' + abstract);
  assert.equal(result.full, 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12345/');
  assert.equal(result.pmid, paper.pmid);
  assert(!first.pmid && !first.summary);
  assert(result.source.includes('Europe PMC') && result.source.includes('Crossref'));
  assert.deepEqual(Object.keys(result).sort(), ['authors', 'doi', 'full', 'journal', 'link', 'pmid', 'source', 'summary', 'title', 'year']);
  assert(Object.values(result).every((v) => typeof v === 'string'));
  assert.deepEqual(snapshots[1], done);

  const direct = search('https://doi.org/10.1234%2FJournal.1?ref=private#frag', 'any');
  assert(!calls.slice(2).some((o) => o.url.includes('private')));
  assert.equal(decodeURIComponent(call(calls[2]).pathname), '/works/' + doi);
  assert.equal(call(calls[3]).searchParams.get('query'), 'DOI:"' + doi + '"');
  calls[3].success(two({ ...paper, doi: '10.1234/no' }));
  calls[2].success(response(JSON.stringify({ message: work })));
  assert.deepEqual((await direct).rows, [first]);

  for (const value of ['PMID: 33780438', 'https://pubmed.ncbi.nlm.nih.gov/33780438/?ref=private', '33780438']) {
    calls = [];
    const pmid = search(value);
    assert.equal(calls.length, 1);
    assert.equal(call(calls[0]).host, europe);
    assert(call(calls[0]).searchParams.get('query').includes('EXT_ID:33780438'));
    calls[0].success(two(paper, { ...paper, pmid: '10000000' }));
    const response = await pmid;
    assert.equal(response.rows.length, 1);
    assert.equal(response.rows[0].link, 'https://pubmed.ncbi.nlm.nih.gov/33780438/');
  }

  calls = [];
  const chinese = search('王芳', 'author');
  calls[0].success(one(work, { ...work, title: ['护理'], author: [{ family: '王', given: '芳' }] }));
  assert.equal((await chinese).rows[0].authors, '王芳');
  const partial = search('Nursing', 'title');
  assert.equal(call(calls[1]).searchParams.get('query.title'), 'Nursing');
  calls[1].success(one(work));
  calls[2].fail({ errMsg: 'request:fail timeout' });
  calls[2].success(two(paper));
  const missed = await partial;
  assert.equal(missed.rows.length, 1);
  assert.match(missed.errors[0], /Europe PMC.*超时/);
  const invalid = search('nursing');
  calls[3].success(response(null, 429));
  calls[4].success(response('<html>'));
  assert.equal((await invalid).errors.length, 2);
  const untrusted = search('nursing');
  calls[5].success(one({ ...work, DOI: 'https://other.invalid/' }));
  calls[6].success(two({ title: 'A', id: '../a', source: 'MED', pmcid: 'PMC3?z=1' }));
  assert.deepEqual((await untrusted).rows, []);

  calls = [];
  const person = search('作者：Ａｉｋｅｎ，　Ｌ．Ｈ．');
  assert.equal(call(calls[0]).searchParams.get('query.author'), 'Aiken,　L.H.');
  calls[0].success(one(
    work,
    { ...work, DOI: '10.1234/wrong', author: [{ family: 'Aikens', given: 'LH' }] },
    { ...work, DOI: '10.1234/wrong2', author: [{ family: 'Aiken', given: 'A' }, { family: 'Smith', given: 'LH' }] },
  ));
  calls[1].success(two({ ...paper, authorList: { author: [{ lastName: 'Aiken', firstName: 'Linda H' }] } }));
  const personResult = await person;
  assert.equal(personResult.rows.length, 1);
  assert(personResult.rows[0].source.includes('Europe PMC'));

  const title = search('题名：《跌倒风险》');
  assert.equal(call(calls[2]).searchParams.get('query.title'), '跌倒风险');
  calls[2].success(one(
    { ...work, 'original-title': ['老年患者跌倒风险'] },
    { ...work, DOI: '10.1234/other', subtitle: ['跌倒风险评估'] },
    { ...work, DOI: '10.1234/other2', title: ['跌倒患者的风险'] },
  ));
  assert.equal((await title).rows.length, 2);

  const keywords = search('老年患者跌倒');
  calls[3].success(one(
    { ...work, title: ['社区老年住院患者跌倒风险评估与预防护理'] },
    { ...work, DOI: '10.1234/other', title: ['老年患者跌倒风险'] },
    { ...work, DOI: '10.1234/other2', title: ['老年患者心理康复'] },
  ));
  assert.deepEqual((await keywords).rows.map(r => r.title), ['老年患者跌倒风险', '社区老年住院患者跌倒风险评估与预防护理']);

  for (const value of ['PMID：３３７８０４３８。', '(PMID:33780438).', 'https://europepmc.org/article/MED/33780438']) {
    calls = [];
    const pending = search(value);
    assert.equal(calls.length, 1);
    assert.equal(call(calls[0]).searchParams.get('query'), 'EXT_ID:33780438 AND SRC:MED');
    calls[0].success(two({ ...paper, pmid: '', source: 'MED', id: '33780438' }));
    assert.equal((await pending).rows[0].pmid, '33780438');
  }
  for (const value of ['PMCID：ＰＭＣ１２３４５', 'PMC12345', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12345/?ref=private#title']) {
    calls = [];
    const pending = search(value, 'doi');
    assert.equal(calls.length, 1);
    assert.equal(call(calls[0]).searchParams.get('query'), 'PMCID:PMC12345');
    calls[0].success(two({ ...paper, pmcid: 'PMC12344' }, paper));
    const result = await pending;
    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].full, 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12345/');
    assert.equal(result.hasMore, false);
  }
  for (const [value, id] of [
    ['ＤＯＩ：１０．１２３４／Ｊｏｕｒｎａｌ．１。', doi],
    ['(doi: 10.1234/Journal.1).', doi],
    ['doi 10.1234/Journal(1).', '10.1234/Journal(1)'],
    ['https://doi.org/10.1234/Journal(1)).', '10.1234/Journal(1)'],
  ]) {
    calls = [];
    const pending = search(value);
    assert.equal(calls.length, 2);
    assert.equal(decodeURIComponent(call(calls[0]).pathname), '/works/' + id);
    calls[0].success(response(null, 404));
    calls[1].success(response({hitCount:0}));
    const result = await pending;
    assert.deepEqual(result.rows, []);
    assert.deepEqual(result.errors, []);
    assert(!result.hasMore);
  }

  // Keep every Crossref result, advance by raw items (not visible deduplicated
  // rows), encode opaque cursors once, and leave earlier snapshots unchanged.
  calls = [];
  const pages = search('Nursing', 'title');
  const results = Array.from({ length: 20 }, (_, i) => ({ ...work, DOI: '10.1234/id.' + i }));
  const crossPage = (items, total) => response({ message: { items, 'total-results': total } });
  const euroPage = (rows, total, nextCursorMark) =>
    response({ hitCount: total, resultList: { result: rows }, nextCursorMark });
  calls[0].success(crossPage(results, 22));
  calls[1].success(euroPage([{ ...paper, doi: results[0].DOI }], 2, 'opaque/+=&?'));
  const firstPage = await pages;
  assert.equal(firstPage.rows.length, 20);
  assert(firstPage.hasMore && !firstPage.capped && !firstPage.retry);
  const secondRequest = firstPage.more();
  assert.equal(firstPage.more(), secondRequest);
  assert.equal(calls.length, 4);
  assert.equal(call(calls[2]).searchParams.get('offset'), '20');
  assert.equal(call(calls[3]).searchParams.get('cursorMark'), 'opaque/+=&?');
  calls[2].success(crossPage([results[0], work], 22));
  calls[3].fail({ errMsg: 'request:fail timeout' });
  const secondPage = await secondRequest;
  assert.equal(firstPage.rows.length, 20);
  assert.equal(secondPage.rows.length, 21);
  assert(secondPage.hasMore && secondPage.retry && !secondPage.canSkip);
  const retried = secondPage.more();
  assert.equal(calls.length, 5);
  assert.equal(calls[4].url, calls[3].url);
  calls[4].success(euroPage([{ ...paper, pmid:'33780439' }], 2, 'end'));
  const complete = await retried;
  assert.equal(complete.rows.length, 21);
  assert.equal(complete.rows[20].pmid, '33780439');
  assert(!complete.hasMore && !complete.retry);
  await complete.more();
  assert.equal(calls.length, 5);

  calls = [];
  const skipped = search('Nursing', 'title');
  calls[0].success(crossPage([{...work, title: ['Excluded']}], 2));
  calls[1].success(response(null, 429));
  const some = await skipped;
  assert.equal(some.rows.length, 0);
  assert(some.canSkip && some.hasMore && some.retry);
  const next = some.more(null, true);
  assert.equal(calls.length, 3);
  assert.equal(call(calls[2]).searchParams.get('offset'), '1');
  calls[2].success(crossPage([work], 2));
  const partialResult = await next;
  assert(partialResult.retry && !partialResult.canSkip);
  assert.equal(partialResult.rows.length, 1);

  calls = [];
  let capped = search('护理');
  for (let i=0; i < 10; i++) {
    calls[i].success(crossPage([{ ...work, title: ['护理'], DOI: '10.1234/page.' + i }], 30));
    const page = await capped;
    assert.equal(page.capped, i === 9);
    assert.equal(page.hasMore, i < 9);
    capped = page.more();
  }
  assert.equal((await capped).rows.length, 10);
  assert.equal(calls.length, 10);

  const timer = global.setTimeout;
  let aborted = false;
  try {
    global.setTimeout = (fn) => timer(fn, 0);
    global.wx = { request() { return { abort() { aborted = true; } }; } };
    const hung = await search('老年患者跌倒', 'any', noop);
    assert.match(hung.errors[0], /超时/);
    assert(aborted);
  } finally {
    global.setTimeout = timer;
    delete global.wx;
  }
  console.log('PASS nursebuddy DOI/PMID/PMCID, author/title/Chinese matching, privacy, pagination, retries and deduplication.');
}

async function live() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const p = await browser.newPage();
    await p.goto('data:text/html,<meta charset="utf-8">');
    global.wx = {
      request(options) {
        const dest = call(options);
        p.evaluate(async ({ url, timeout }) => {
          const r = await fetch(url, {
            credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(timeout),
          });
          return { statusCode: r.status, data: await r.text() };
        }, { url: dest.href, timeout: options.timeout }).then(options.success, () => options.fail({}));
      },
    };
    const hosts = new Set();
    p.on('response', (r) => { if (r.status() === 200 && r.headers()['access-control-allow-origin']) hosts.add(new URL(r.url()).host); });
    let failed = 0;
    for (const [query, field] of [['老年患者跌倒', 'any'], ['pressure injury', 'title'],
      ['Aiken LH', 'author'], ['https://doi.org/10.1136/bmj.n71', 'doi'], ['PMID:33780438', 'any'],
      ['PMID:17474940','doi'], ['PMID:5197607','doi'], ['PMID:12964174','doi'], ['PMCID:PMC8005924','doi']]) {
      let results = await search(query, field);
      if (results.retry && !results.rows.length && results.errors.some(e => /超时|连接失败/.test(e))) {
        console.log(query, 'Retry after transient failure:', results.errors.join(' '));
        await p.waitForTimeout(1800);
        results = await results.more();
      }
      if (!results.rows.length) failed++;
      console.log(query, results.rows.length, results.rows[0]?.link || '', results.errors.join(' '));
      await p.waitForTimeout(1500);
    }
    assert.deepEqual(hosts, new Set([cross, europe]));
    assert.equal(failed, 0, 'At least one live query failed. Check the index status and network.');
  } finally {
    delete global.wx;
    await browser.close();
  }
}

fixtures().then(() => process.argv.includes('--live') ? live() : null).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
