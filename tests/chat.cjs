// Exercise local answers, public excerpts, private knowledge isolation and explicit literature queries.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const elements = {};
const context = vm.createContext({
  URL, crypto,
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
for (const file of ["buddy-data","retrieval","clinical-library","clinical-more","clinical-scales","clinical-forms","clinical","library"])
  run(fs.readFileSync(path.join(__dirname, '../nursebuddy/lib/'+file+'.js'), 'utf8'));
run("S = initial(); persist=()=>{}; toast=()=>{};");
run(`
  const network = [];
  let dialog = '';
  modal = (title, body) => { dialog = body; };
  actions.onlineQuery = (word) => network.push(word);
  host = () => { throw Error('Unexpected host access'); };
`);

for (const [question, id, phrase] of [
  ['ICU 谵妄筛查如何选题？', 'nb003', '谵妄筛查'],
  ['做一份护理查房 PPT', 'nb025', '查房目标'],
  ['什么是 PICO？', 'nb045', '研究对象'],
  ['如何做文献检索？', 'nb042', '检索式'],
  ['科研项目申请书怎么写？', 'nb016', '科学问题'],
  ['如何写申请书预算？', 'nb016', '预算'],
  ['统计自测', 'nb039', '参考答案'],
]) {
  elements.q = { value: question };
  run("actions.answer('')");
  const answer = run('chatList().at(-1)');
  assert(answer.readings.includes(id), question);
  assert(answer.a.includes(phrase), answer.a);
  assert(answer.a.includes('nursebuddy 教学资料'));
  assert(run("pages.chat()").includes('data-x="' + id + '"'));
  for (const row of run("buddyMatches(val('q'))")) {
    const source = run('nursingLibrary.combined').find((record) => record.id === row.id);
    assert(row.excerpt.startsWith(source.lines[row.section - 1]));
  }
}
for(const [q,id] of [['什么是心理弹性？','cc01'],['舒适理论怎么用？','ct12'],['PHQ-9 如何计分','cs01']]){
  elements.q={value:q};
  run("actions.answer('')");
  const answer=run("chatList().at(-1)");
  assert.equal(answer.readings[0],id,q);
  assert.match(answer.a,/出处　.*\nhttps:\/\//);
  assert(run("pages.chat()").includes('data-x="'+id+'"'));
}
assert.equal(run("buddyMatches('XYZZY').length"), 0);
assert.equal(run("chatReadingLinks({q:'旧版问题'})"), '');
assert.equal(run('network.length'), 0);

run(`
  p = project({ topic: '跌倒风险', papers: [{ title: '模拟题录', status: '纳入' }] });
  S.library = [
    { title: '检索资料', source: '科室', body: '私有片段', use: false },
    { title: '检索资料', source: '内部', body: '过期片段', use: true, expire: '1990-01-01' },
    { title: '检索资料', source: '授权', body: '许可片段', use: true },
  ];
  actions.prompt('如何检索文献？');
  actions.answer('');
`);
const local = run('p.chat.at(-1).a');
assert(local.includes('私有片段') && local.includes('许可片段') && !local.includes('过期片段'));
assert(local.includes('Accidental Falls') && local.includes('检索与筛选记录表'));
run("actions.answer('ai')");
const preview = run('dialog');
assert(preview.includes('许可片段') && preview.includes('检索与筛选记录表'));
assert(!preview.includes('私有片段') && !preview.includes('过期片段'));
run("actions.chatLookup(chatLookupTerm('仅供个人查阅的跌倒问题'))");
assert(!run('dialog').includes('仅供个人查阅'));
assert(run('dialog').includes('跌倒'));
assert.equal(run('network.length'), 0);
elements.chatKeyword = { value: '' };
assert.throws(() => run('actions.chatSearch()'), /输入检索词/);
elements.chatKeyword.value = '手机号 13900000000';
assert.throws(() => run('actions.chatSearch()'), /身份信息/);
assert.equal(run('network.length'), 0);
elements.chatKeyword.value = 'pressure injury';
run('actions.chatSearch(); actions.chatLibrary()');
assert.deepEqual(Array.from(run('network')), ['pressure injury', undefined]);
console.log('PASS nursebuddy chat matches, direct reading links, model preview privacy and explicit search terms.');
