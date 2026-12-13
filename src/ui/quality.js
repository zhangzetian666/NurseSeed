const qcSteps = [
  '主题选定',
  '拟订计划',
  '现状把握',
  '目标设定',
  '原因解析',
  '对策拟订',
  '实施与检讨',
  '效果确认',
  '标准化',
  '检讨与改进',
];
const qcHints = [
  '明确问题、重要性及活动范围',
  '确定分工、依赖和时间节点',
  '填写基线分子、分母、时间、来源',
  '基线、目标值和计算依据',
  '按人、机、料、法、环分析并验证真因',
  '逐项写明真因、对策和负责人',
  '记录执行日期、覆盖率和偏差',
  '用一致口径比较前后，检查平衡指标',
  '修订流程、确认负责人和培训安排',
  '复核未解决的问题与下周期计划',
];
let qcTab = 0;
const samplePareto = '交接遗漏,28\n记录延迟,18\n标准不清,10\n信息重复,6\n其他,3',
  sampleGantt = '现状调查,1,4,\n原因解析,5,3,1\n实施对策,8,7,2\n效果评估,15,4,3\n结题,19,0,4';
function parseQC(s) {
  return s
    .trim()
    .split(/\r?\n/)
    .filter((x) => x.trim())
    .map((x) => x.split(/[，,\t]/).map((y) => y.trim()));
}
function pareto(s) {
  let counts = new Map();
  for (let a of parseQC(s)) {
    let [k, v] = a;
    if (a.length !== 2 || !k || !/^\d+$/.test(v)) throw Error('每行填写“原因,非负整数频数”。');
    counts.set(k, (counts.get(k) || 0) + Number(v));
  }
  let total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (!total || !Number.isSafeInteger(total) || counts.size > 35)
    throw Error('总频数需为正整数，最多 35 类。');
  let n = 0;
  return [...counts].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v, ((n += v) / total) * 100]);
}
function gantt(s) {
  let rows = parseQC(s);
  if (!rows.length || rows.length > 50) throw Error('请填写 1 至 50 个任务。');
  return rows.map((r, i) => {
    let [name, day, len, dep] = r;
    if (
      r.length < 3 ||
      r.length > 4 ||
      !name ||
      !/^\d+$/.test(day) ||
      !/^\d+$/.test(len) ||
      +day < 1 ||
      +day + +len > 10000
    )
      throw Error(`第 ${i + 1} 行的名称、开始日或工期无效。`);
    if (dep) {
      if (!/^[1-9]\d*$/.test(dep) || +dep > i) throw Error(`第 ${i + 1} 行的前置任务必须是已列出的行号。`);
      let [, start, dur] = rows[dep - 1];
      if (+day < +start + +dur) throw Error(`第 ${i + 1} 行开始时，前置任务尚未完成。`);
    }
    return [name, +day, +len, dep || '—'];
  });
}
function scheduleSvg(r) {
  let last = Math.max(...r.map((a) => a[1] + Math.max(a[2] - 1, 0))),
    u = 620 / last,
    h = 115 + 40 * r.length;
  let g = `<svg xmlns="http://www.w3.org/2000/svg" width="920" height="${h}" viewBox="0 0 920 ${h}" font-family="Microsoft YaHei" font-size="14" fill="#224459"><metadata>NurseSeed · AI 辅助制图</metadata><rect width="100%" height="100%" fill="white"/><text x="22" y="28" font-size="17">活动进度 · 按天</text>`;
  for (let i = 0; i < last; i += Math.ceil(last / 18)) {
    let x = 190 + u * i;
    g += `<text x="${x}" y="52">${i + 1}</text><path d="M${x} 58v${40 * r.length}" stroke="#e5ecec"/>`;
  }
  r.forEach(([s, d, l], i) => {
    let x = 190 + u * (d - 1),
      y = i * 40 + 83;
    g += `<text x="20" y="${y}">${i + 1}　${esc(s.slice(0, 9))}</text>${l ? `<rect x="${x}" y="${y - 16}" width="${Math.max(2, l * u)}" height="19" rx="4" fill="#10a18c"/>` : `<path d="M${x} ${y - 16}l10 10-10 10-10-10Z" fill="#e29841"/>`}<text x="835" y="${y}">${l ? l + ' 天' : '里程碑'}</text>`;
  });
  return (
    g +
    `<text x="20" y="${h - 12}" fill="#628596" font-size="12">护研智核 · AI 辅助制图　橙色菱形为里程碑</text></svg>`
  );
}
function qcReport() {
  return (
    qcSteps.map((k, i) => i + 1 + '　' + k + '\n' + (p.qc?.[i] || '待填写 · ' + qcHints[i])).join('\n\n') +
    ['甘特图计划', '柏拉图频数']
      .map((k, i) => (p['qcInput' + (i + 1)] ? '\n\n' + k + '\n' + p['qcInput' + (i + 1)] : ''))
      .join('')
  );
}
pages.qc = () => {
  let s = p['qcInput' + qcTab];
  return (
    title('品管圈与质量改善', p.topic, btn('导出报告', 'qcWord', '', 'download')) +
    `<div class="stack"><div class="pillset">${['十步向导', '甘特图', '柏拉图'].map((x, i) => btn(x, 'qcTab', i, '', 'chip ' + (qcTab === i ? 'active' : ''))).join('')}</div>${qcTab === 0 ? `<section class="card stack">${note('从主题到改进，每一步都可以独立保存。图表只采用你确认的数据。')}<div class="duo">${qcSteps.map((k, i) => field(i + 1 + '　' + k, area('qc' + i, p.qc?.[i] || '', qcHints[i], 3))).join('')}</div><div class="end">${primary('保存进度', 'saveQC', '', 'save')}</div></section>` : `<section class="card stack">${note(qcTab === 1 ? '每行填写任务、开始日、工期、前置行号，用逗号分隔。第一天填 1，里程碑工期填 0。前置任务需排在本行之前。' : '每行填写原因和频数，用逗号分隔。自动合并同名原因、降序排列并计算累计百分比。')} ${area('qcInput', s || '', qcTab === 1 ? sampleGantt : samplePareto, 6)}<div class="between">${btn('填入示例', 'qcSample', '', 'flask-conical')}${primary('校验并生成', 'drawQC', '', 'chart-column')}</div></section><div id="qcOutput">${s ? qcChart(s) : ''}</div>`}</div>`
  );
};
function qcChart(s) {
  let a = qcTab === 1 ? gantt(s) : pareto(s),
    svg = qcTab === 1 ? scheduleSvg(a) : plot('问题频数及累计占比', a, 'pareto');
  return (
    chartBox(svg, 'qc') +
    `<div class="card mt">${table(
      qcTab === 1 ? ['任务', '开始日', '工期', '前置行号'] : ['原因', '频数', '累计占比'],
      a.map((row) => row.map((s, i) => (qcTab === 2 && i === 2 ? fmt(s) + '%' : esc(s)))),
    )}</div>`
  );
}
actions.qcTab = (n) => {
  qcTab = +n;
  render();
};
actions.qcSample = () => {
  $('qcInput').value = qcTab === 1 ? sampleGantt : samplePareto;
  inputs.qcInput();
};
inputs.qcInput = () => {
  $('qcOutput').innerHTML = '';
};
actions.drawQC = () => {
  let s = validate(val('qcInput'));
  $('qcOutput').innerHTML = qcChart(s);
  p['qcInput' + qcTab] = s;
  persist('质量改进图表校验', true);
  icons();
};
actions.saveQC = () => {
  p.qc = qcSteps.map((_, i) => validate(val('qc' + i)));
  persist('保存品管圈进度', true);
  toast('已保存十步记录');
};
actions.qcWord = () => {
  if (!qcTab) actions.saveQC();
  return word(p.topic + ' · 品管圈报告', qcReport());
};
