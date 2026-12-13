// Offline checks for the common Windows, Android and browser writing engine.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const JSZip = require('../src/vendor/jszip.js');
const elements = {};
const context = vm.createContext({
  URL, crypto, JSZip,
  window: { chrome: { webview: { addEventListener() {} } } },
  document: {
    addEventListener() {},
    getElementById(id) { return elements[id] ??= { value: '' }; },
  },
});
const run = (code) => vm.runInContext(code, context);
for (const name of ['core', 'catalog', 'research', 'quality', 'learn', 'outputs', 'evidence', 'data', 'templates', 'search']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/ui', name + '.js'), 'utf8'), context, { filename: name });
}
run(fs.readFileSync(path.join(__dirname, '../nursebuddy/lib/buddy-data.js'), 'utf8'));
run(`S = initial();
  p = project({
    topic: '老年住院患者跌倒预防',
    pico: ['研究对象甲', '复述沟通', '常规沟通', '事件发生率'],
    searches: ['检索日志甲'],
    papers: [
      { status: '纳入', title: '测试题录甲', summary: '背景文字。方法采用观察设计。结果尚无差异证据。', year: '2008', pmid: '18332052' },
      { status: '纳入', title: '测试题录乙', fields: ['对象甲', '方法乙', '', '', '记录缺失', ''] },
      { status: '排除', title: '已排除的题录' },
      { status: '待筛选', title: '待筛选的题录' },
    ],
  });
  page='kit';
  persist=()=>{};
  toast=()=>{};
  closeModal=()=>{};`);
async function verify() {
  for (let i = 0; i < 12; i++) {
    run('kitIndex=' + i);
    const draft = run('makeDraft()');
    const example = run('kitExample()');
    assert(draft.includes('老年住院患者跌倒预防'));
    assert(!draft.includes('〔待补充〕'));
    assert(example.includes('独立教学范文'));
    assert(example.length > 260);
    assert(!run('sensitive(makeDraft())'));
    const paragraphs = draft.split(/^## /m).slice(1, 1 + run("kits[kitIndex][3].split('|').length"));
    assert(paragraphs.every((part) => part.split('\n')[1].length > 20));
    assert(!draft.includes(example.split('\n')[3]));
    assert(run("editor().includes('阅读完整范文')"));
    run(`p.docs[docKey()] = '上次保存的原稿';
      $('draft').value = '我刚改过的旧稿';
      $('kit0').value = '我的首段';
      actions.generate();`);
    assert(run("$('draft').value.includes('我的首段')"));
    assert(run("p.versions.some((row) => row.key === docKey() && row.text === '上次保存的原稿')"));
    run('actions.undoDraft()');
    assert.equal(run("p.docs[docKey()]"), '我刚改过的旧稿');
    run('actions.restore(1)');
    assert(run("$('draft').value.includes('我的首段')"));
  }

  run("page='write'");
  for (let i = 0; i < 3; i++) {
    run('p.chosen=' + i);
    for (const review of [true, false]) {
      const doc = run('paperDraft(' + review + ')');
      assert(doc.length > 650);
      for (const part of ['跌倒风险', '复述沟通', '方法采用观察设计', '结果尚无差异证据', '记录缺失', 'PubMed', '检索日志甲', '参考记录'])
        assert(doc.includes(part), part);
      assert(!/已排除的题录|待筛选的题录|undefined|〔待补充〕/.test(doc));
    }
  }
  const blob = await run("docFile('测试', paperDraft(true))");
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert(xml.includes('方法采用观察设计') && xml.includes('记录缺失'));
  if (run("typeof paperLinks === 'function'")) {
    const relationships = await zip.file('word/_rels/document.xml.rels').async('string');
    assert(relationships.includes('pubmed.ncbi.nlm.nih.gov/18332052'));
  }
  run("p.papers=[];p.pico=[];p.topic='没有匹配选题的自定义问题';p.analysis='已保存的统计摘要';");
  assert(run("paperDraft(false).includes(p.analysis) && !paperDraft(false).includes('跌倒风险')"));
  run("delete p.analysis");
  assert(run("paperDraft(false).includes('尚未保存项目统计摘要')"));
  console.log('PASS 12 project drafts, separate examples, undo, paper and review evidence, Word export.');
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
