// Rebuild the standalone, offline resource pack using only NurseSeed's own catalog.
const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
process.chdir(path.resolve(__dirname, '..'));
const sandbox = vm.createContext({
  window: { chrome: { webview: { addEventListener() {} } } },
  document: { addEventListener() {} },
  JSZip: require('../src/vendor/jszip.js'),
  crypto,
});
for (let file of ['core', 'catalog', 'research', 'quality', 'learn', 'outputs', 'templates'])
  vm.runInContext(fs.readFileSync('src/ui/' + file + '.js', 'utf8'), sandbox, { filename: file });
const { scenes, kits, glossary, questions, deckSeries, qcSteps, qcHints, docFile } = vm.runInContext(
  '({scenes,kits,glossary,questions,deckSeries,qcSteps,qcHints,docFile})',
  sandbox,
);
const items = [];
function add(category, title, summary, lines) {
  const id = 'nb' + String(items.length + 1).padStart(3, '0');
  items.push({ id, category, title, summary, lines });
}
for (const [dept, list] of Object.entries(scenes))
  add('选题库', dept + ' · 十个研究方向', '从科室问题出发，选一项填写研究问题和可行性记录。', [
    ...list.split('|').map((t, i) => `${i + 1}. ${t}`),
    '拟研究的对象及场景　________',
    '拟比较的措施或暴露　________',
    '主要评价指标、分母与时间窗　________',
    '现有证据及待补充的信息　________',
    '资料使用许可与伦理确认　________',
  ]);
for (const [category, title, , fields, summary] of kits)
  add(
    '文书模板',
    title,
    summary,
    fields.split('|').map((s, i) => `${i + 1}. ${s}\n填写区　________________________________`),
  );
for (const [label, , titles, hints, topics] of deckSeries)
  add('汇报提纲', label + ' · 八页提纲', '封面写明主题、科室和汇报日期。每页只围绕一个问题展开。', [
    '01　封面 · 参考主题「' + topics.split('|')[0] + '」',
    ...titles.split('|').map((s, i) => '0' + (i + 2) + '　' + s + '\n' + hints.split('|')[i]),
    '08　资料来源、局限与交流',
  ]);
for (const c of [...new Set(questions.map((q) => q[0]))])
  add(
    '自测',
    c + ' · 三题自测',
    '请先独立作答，再核对每道题的解析。',
    questions
      .filter((q) => q[0] === c)
      .map(
        ([, q, opts, k, ex], i) =>
          `${i + 1}. ${q}\n${opts.map((s, j) => 'ABC'[j] + '. ' + s).join('\n')}\n参考答案 ${'ABC'[k]}　${ex}`,
      ),
  );
add(
  '科研工具',
  '品管圈十步工作表',
  '使用同一口径比较基线和后续测量，保留相关证明。',
  qcSteps.map((s, i) => `${i + 1}. ${s}\n${qcHints[i]}　________`),
);
add(
  '科研工具',
  '检索与筛选记录表',
  '每次检索单独记录，在全文筛选时保留排除原因。',
  [
    '数据库与检索日期',
    '主题词、自由词与完整检索式',
    '检索范围、语言和时间限制',
    '命中数、导出数及去重数',
    '标题摘要筛选标准和入选数',
    '全文排除原因与最终纳入数',
    '复核人和争议处理记录',
  ].map((s) => s + '　________'),
);
add(
  '科研工具',
  '证据提取与复核清单',
  '每篇纳入文献独立填写，明确记录论文原始页码。',
  [
    '题名、作者与来源',
    'DOI 或 PMID',
    '研究对象和样本量',
    '设计和时间窗',
    '干预、暴露与比较组',
    '结局指标、估计值和置信区间',
    '偏倚、局限和资助来源',
    '引用原文与所在页码',
    '复核记录',
  ].map((s) => s + '　________'),
);
add('科研工具', 'PICO 选题练习', '示例仅说明如何构建问题，不能据此推断干预效果。', [
  'P　研究对象与场景，例如老年住院患者。',
  'I　需要评估的措施，例如宣教后复述确认。',
  'C　对照条件，例如病区常规宣教。',
  'O　结局与时间，例如住院期每千患者日跌倒次数。',
  '请用自己的资料写出问题　________',
  '还需确认的资料与审批　________',
]);
// Each resource carries its own worked example. IDs stay stable across upgrades.
const topics = require('./buddy-topics.cjs');
const { forms, talks, tools } = require('./buddy-examples.cjs');
function expand(offset, rows, kind) {
  rows.forEach((answers, i) => {
    const record = items[offset + i];
    if (answers.length !== (kind === 'topic' ? 10 : record.lines.length)) throw Error(record.id);
    const prompts = record.lines.slice(0, answers.length);
    record.lines = prompts.map((prompt, j) => {
      const heading = prompt.split('\n')[0].replace(/　_*$/u, '');
      if (answers[j].length < 40) throw Error(record.id + ' missing example');
      return heading + '\n' + answers[j];
    });
    record.summary = kind === 'topic' ? '十个方向各附一个研究设计示例，含观察对象、数据来源与比较方法。'
      : kind === 'talk' ? '八页教学示例，含每页讲述内容。模拟情境仅供练习。'
      : '教学示例，供理解写法和结构。模拟情境不代表个人经历或真实研究结果。';
  });
}
expand(0, topics, 'topic');
expand(12, forms, 'form');
expand(24, talks, 'talk');
expand(40, tools, 'tool');
const terms = Object.entries(glossary);
for (let i = 0; i < terms.length; i += 30)
  add(
    '术语卡',
    '护理科研术语 · 第 ' + (i / 30 + 1) + ' 辑',
    '快速定位术语含义，正式研究请查核对应方法学原文。',
    terms.slice(i, i + 30).map(([k, v]) => k + '　' + v),
  );
async function build() {
  const wordData = {};
  let md =
    '# nursebuddy 护理科研资料\n\n点击下方文档即可获取 Word 版。可反复下载，应用不设次数限制。仅用于科研学习与教学准备，内容须经专业复核。请勿填写身份信息。\n';
  let last = '';
  for (let x of items) {
    if (last !== x.category) {
      last = x.category;
      md += '\n## ' + last + '\n\n';
    }
    md += `- [${x.title}](https://raw.githubusercontent.com/zhangzetian666/NurseSeed/main/nursebuddy/resources/${x.id}.docx)\n`;
    let blob = await docFile(
      'nursebuddy · ' + x.title,
      [x.summary, '', ...x.lines, '', '仅用于研究教学，请复核内容与授权，避免使用可识别患者的信息。'].join(
        '\n',
      ),
    );
    const bytes = Buffer.from(await blob.arrayBuffer());
    fs.writeFileSync('nursebuddy/resources/' + x.id + '.docx', bytes);
    wordData[x.id] = bytes.toString('base64');
  }
  fs.writeFileSync(
    'nursebuddy/lib/word-data.js',
    '// Generated by scripts/resources.cjs\nmodule.exports=' + JSON.stringify(wordData, null, 2) + ';\n',
  );
  fs.writeFileSync('nursebuddy/resources/README.md', md);
  fs.writeFileSync(
    'nursebuddy/lib/buddy-data.js',
    '// Generated by scripts/resources.cjs\nconst buddyItems = ' +
      JSON.stringify(items, null, 2) +
      ";\nif(typeof module!=='undefined')module.exports=buddyItems;\n",
  );
  console.log(items.length, 'resources');
}
build().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
