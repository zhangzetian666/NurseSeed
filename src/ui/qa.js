// Executed by the Windows host only in an isolated, disposable self-test profile.
async function selfTest() {
  const log = (text) => host('qa', { text }),
    assert = (ok, msg) => {
      if (!ok) throw Error(msg);
    },
    snap = async (name) => {
      await new Promise((r) => setTimeout(r, 240));
      await host('snap', { name });
    };
  await log('Start UI and export checks');
  await snap('home');
  actions.resource('mini');
  await snap('buddy');
  assert(buddyItems.length === 52, 'resources');
  await actions.buddyWord('nb001');
  await actions.buddyWord('nb001');
  actions.star('nb001');
  go('favorites');
  actions.likedDocs();
  assert(document.querySelectorAll('#buddyList section').length === 1, 'buddy favorites');
  actions.buddyType('全部');
  actions.buddyQR();
  await snap('mini');
  if (miniSource()) await actions.saveQR('mini');
  closeModal();
  actions.resource('yixiao');
  await actions.saveQR('yixiao');
  await actions.resourceLink('yixiao');
  $('toast').className = '';
  actions.resource('gallery');
  await snap('gallery');
  assert(deckTemplates.length === 120 && new Set(deckTemplates.map((t) => t.id)).size === 120, 'templates');
  for (const t of deckTemplates) {
    let result = makeDeck(t, t.name, false);
    assert(
      result.length === 8 &&
        result.every((s) => s.t && s.b && s.n) &&
        slideScene(result[0], 0, 8, deckDesign(t)).some((x) => x.type === 'image'),
      'template content',
    );
  }
  actions.star('deck-0-0');
  go('favorites');
  assert($('view').textContent.includes('跌倒风险'), 'favorite');
  actions.chooseDeck('deck-0-0');
  await snap('preview');
  actions.turnDeck('deck-0-0|1');
  await snap('inside');
  actions.useDeck('deck-0-0');
  p.topic += ' · 护理查房';
  assert(p.slides.length === 8, 'template selection');
  await actions.exportSlides();
  actions.startAI();
  $('userOutline').value = '质量改进 | 目标\n讨论 | 追踪';
  actions.composeLocal('deck-2-0');
  actions.confirm();
  actions.confirm();
  assert(p.slides.length === 3, 'outline');
  S.projects = [];
  S.active = '';
  p = null;
  go('home');
  await log('120 templates, QR, favorites and outlines PASS');
  start();
  await snap('wizard');
  for (let i = 1; i <= 5; i++) actions.step(i);
  actions.step(6);
  assert(p.topic, 'wizard');
  await snap('card');
  go('topic');
  actions.savePico('');
  await snap('topic');
  go('chat');
  actions.prompt('如何检索文献？');
  actions.answer('');
  assert(p.chat.length === 1, 'chat');
  S.library = [
    { title: '资料测试', source: '本地', body: '仅本地摘录', use: false },
    { title: '资料测试', source: '内部', body: '已过期摘录', use: true, expire: '1999-01-01' },
    { title: '资料测试', source: '授权', body: '有效摘录', use: true },
  ];
  actions.prompt('资料测试');
  actions.answer('');
  assert(p.chat.at(-1).a.includes('仅本地摘录'), 'local excerpt');
  actions.prompt('资料测试');
  actions.answer('ai');
  assert(
    val('preview').includes('有效摘录') &&
      !val('preview').includes('仅本地摘录') &&
      !val('preview').includes('已过期摘录'),
    'authorized context only',
  );
  closeModal();
  S.library = [];
  await log('Knowledge authorization PASS');
  for (let a of Object.keys(pages)) {
    go(a);
    assert($('view').textContent.length > 10, 'empty page ' + a);
    if (document.querySelector('#view [data-lucide]:not(svg)'))
      await log(
        'Missing icon ' + a + ' ' + document.querySelector('#view [data-lucide]:not(svg)').dataset.lucide,
      );
  }
  for (let i = 0; i < kits.length; i++) {
    actions.kit(i);
    storeDraft();
  }
  go('lit');
  for (const db of Object.keys(cnSources)) {
    actions.cnPick(db);
    await actions.cnVisit();
    actions.cnImport();
    await actions.refSelect();
    actions.cnRefSave();
  }
  assert(
    p.papers.length === 1 && p.importDuplicates === 3 && p.papers[0].source.includes('中华医学会'),
    'Chinese reference import',
  );
  await log('Chinese references PASS');
  go('write');
  await actions.pack();
  go('stats');
  await actions.load();
  assert(dataset().n === 4, 'csv');
  actions.demoData();
  actions.run();
  await snap('stats');
  actions.keepStats();
  await actions.chart('stats|PNG');
  await actions.chart('stats|SVG');
  await actions.chart('stats|PDF');
  go('qc');
  for (let i of [1, 2]) {
    actions.qcTab(i);
    actions.qcSample();
    actions.drawQC();
    await actions.chart('qc|SVG');
  }
  go('learn');
  actions.lt(1);
  document.querySelectorAll('input[value="0"]').forEach((x) => (x.checked = true));
  actions.grade('', document.querySelector('button[data-a="grade"]'));
  assert(S.quiz.length === 12, 'quiz');
  go('write');
  await actions.docExport();
  docIndex = 1;
  render();
  await actions.docExport();
  go('ppt');
  p.slides = newSlides();
  render();
  await snap('slides');
  await actions.exportSlides();
  await persist('self-test');
  let stored = JSON.parse((await host('init')).state);
  assert(stored.active === p.id && stored.projects[0].slides.length === 7, 'persistence');
  await log('Offline PASS');
  if (location.search.includes('net')) {
    let query = '"pressure injury" AND nursing';
    let rows = await Promise.allSettled(
      ['PubMed', 'Europe PMC'].map((source) => host('search', { source, query })),
    );
    for (let r of rows) {
      if (r.status === 'fulfilled') {
        let n = mergePapers(p.papers, r.value, query);
        await log((r.value[0]?.source || 'empty') + ' ' + r.value.length + ' hits, ' + n + ' duplicates');
      } else await log('API failed ' + r.reason.message);
    }
    go('lit');
    $('toast').className = '';
    await snap('literature');
    let x = p.papers.find((x) => x.doi);
    if (x) {
      try {
        let r = await host('verify', { doi: x.doi });
        await log('Crossref match ' + (normalize(x.title) === normalize(r.title)));
      } catch (e) {
        await log('Crossref ' + e.message);
      }
    }
  }
  await host('finish', { text: 'PASS' });
}
