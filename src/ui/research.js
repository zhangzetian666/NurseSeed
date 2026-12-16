let w,
  step = 0,
  after = '',
  editing = false;
function start(task = -1, dest = '') {
  step = 0;
  editing = false;
  after = dest;
  w = project({ task: Math.max(task, 0), role: S.role });
  go('wizard');
}
actions.start = () => start();
actions.editCard = () => {
  w = structuredClone(p);
  step = 0;
  editing = true;
  after = '';
  go('wizard');
};
const steps = ['我的角色', '选择任务', '科室与主题', '现有材料', '目标与时间', '任务卡'];
const why = [
  '选择角色能帮助调整讲解深度，所有版本使用相同证据标准。',
  '一次先完成一件事，之后仍可以在项目里使用其他工具。',
  '科室影响数据来源，方向决定检索范围。只需描述常见现象。',
  '只有想法也能从证据梳理开始。请勿上传可识别患者的信息。',
  '时间决定研究范围。周期较短时，先把问题缩小到一个可检查的指标。',
];
function options(list, key) {
  return `<div class="duo fieldGroup">${list.map(([s, i, d], n) => `<button class="option ${(key === 'materials' ? w[key].includes(n) : w[key] === n) ? 'selected' : ''}" ${act('pick', key + '|' + n)}>${badge(i, n)}<div class="grow"><h3>${s}</h3><p class="muted small">${d}</p></div>${icon((key === 'materials' ? w[key].includes(n) : w[key] === n) ? 'circle-check' : 'circle')}</button>`).join('')}</div>`;
}
function wizardBody() {
  switch (step) {
    case 0:
      return options(
        roles.map((s, i) => [
          s,
          ['stethoscope', 'graduation-cap', 'clipboard-check', 'compass'][i],
          [
            '从日常护理中发现研究问题',
            '准备开题、毕业论文或投稿',
            '开展教学、培训与质量改进',
            '制定课题方案，协调团队研究',
          ][i],
        ]),
        'role',
      );
    case 1:
      return options(tasks, 'task');
    case 2:
      return `<div class="stack fieldGroup">${field('所在科室', sel('dept', Object.keys(scenes), w.dept))}${field('研究方向 · 不确定时可以直接选下方示例', inp('topic', w.topic, '例如，老年患者跌倒风险', ''))}<div class="pillset">${scenes[
        w.dept
      ]
        .split('|')
        .map((s) => btn(s, 'example', s, '', 'chip'))
        .join(
          '',
        )}</div><details><summary>我还不知道怎么选题</summary><p>回顾一件经常发生、可以观察或记录、也有机会改善的问题。比如交接单是否完整，用完整份数和抽查总份数就能描述现状。</p></details></div>`;
    case 3:
      return options(
        materials.map((s, i) => [
          s,
          ['cloud', 'folders', 'list-checks', 'files', 'file-pen-line'][i],
          [
            '没有现成的数据或论文',
            '已获得授权的脱敏数据表',
            '调查条目、评分或回收结果',
            '文献题录或阅读笔记',
            '准备修改，补充证据和排版',
          ][i],
        ]),
        'materials',
      );
    case 4:
      return `<div class="stack fieldGroup"><div class="duo">${field('成果用途', sel('purpose', purposes, w.purpose))}${field('期望交付时间', sel('term', terms, w.term))}</div>${field('还有哪些限制？（选填）', area('limit', w.limit, '如只能使用既有的匿名汇总数据，暂无经费。', 4, 'maxlength="400"'))}</div>`;
    default:
      return cardBody(w);
  }
}
pages.wizard = () =>
  `<div class="wizard">${title(editing ? '编辑任务' : '新建科研任务', '跟着问题走，随时可以返回修改。', btn('退出引导', 'go', 'home', 'x', 'plain'))}<div class="steps">${steps.map((s, n) => `<button class="${n === step ? 'current' : n < step ? 'done' : ''}" ${n < step ? act('step', n) : 'disabled'} style="opacity:1"><b>${n + 1}</b>${s}</button>`).join('<i></i>')}</div><div class="card"><h2>${['你现在的角色更接近哪一种？', '这次想先完成哪件事？', '你在哪个科室，想研究什么？', '手头有哪些材料？（可多选）', '这次研究是为了什么？', '你的科研任务卡已生成'][step]}</h2>${wizardBody()}${step < 5 ? note('为什么这样问？ ' + why[step]) : ''}<div class="between buttons">${step ? btn('上一步', 'step', step - 1, 'arrow-left') : btn('使用默认角色，跳过', 'step', 1, '', 'link')}<div class="row">${step === 5 ? btn('重新填写', 'start') : ''}${primary(step === 5 ? '保存并继续' : step === 4 ? '生成任务卡' : '下一步', 'step', step + 1, 'arrow-right')}</div></div></div></div>`;
actions.pick = (s) => {
  let [k, i] = s.split('|');
  i = +i;
  if (k !== 'materials') w[k] = i;
  else {
    let m = new Set(w.materials);
    if (!i) m.clear();
    else {
      m.delete(0);
      m.has(i) ? m.delete(i) : m.add(i);
    }
    w.materials = m.size ? [...m] : [0];
  }
  render();
};
changes.dept = (d) => {
  w.dept = d;
  w.topic = val('topic');
  render();
};
actions.example = (s) => ($('topic').value = s);
actions.step = (x) => {
  x = +x;
  if (step === 2) {
    w.topic = validate(val('topic')).slice(0, 100);
    if (!w.topic && x > step) w.topic = scenes[w.dept].split('|')[0];
  }
  if (step === 4) {
    for (let k of ['term', 'purpose', 'limit']) w[k] = validate(val(k));
  }
  if (x < 6) {
    step = x;
    render();
    return;
  }
  if (S.auto) S.level = [1, 2, 2, 4][w.role];
  S.role = w.role;
  if (editing) {
    Object.assign(
      p,
      Object.fromEntries(
        ['topic', 'role', 'dept', 'task', 'materials', 'purpose', 'term', 'limit'].map((k) => [k, w[k]]),
      ),
    );
    activate(p);
  } else {
    S.projects.push(w);
    activate(
      w,
      after && (!tasks.some((t) => t[3] === after) || tasks[w.task][3] === after) ? after : 'card',
    );
  }
};
function plan(x) {
  let has = x.materials.some((n) => [1, 2].includes(n));
  return [
    x.term === terms[0]
      ? '限定一个病区和一个主要指标，先交付检索记录与提纲。'
      : `聚焦${x.dept}的「${x.topic}」，明确观察人群、比较对象和时间窗。`,
    has
      ? '确认既有资料的授权范围、缺失记录和指标口径。'
      : '先查相近研究，列出需收集的字段。暂无数据时不作实证推断。',
    [
      '比较三个候选题目，填写 PICO 或 PECO。',
      '核对题名与摘要，记录纳排理由，导出证据表。',
      '导入脱敏表格，检查异常后再选分析方法。',
      '按证据矩阵写提纲，标注所有待补充项。',
      '整理背景、方法、结果和来源，补充讲者备注。',
    ][x.task],
  ];
}
function cardBody(x) {
  let fields = [
    ['研究方向', x.topic],
    ['当前任务', tasks[x.task][0]],
    ['科室', x.dept],
    ['角色', roles[x.role]],
    ['手头材料', x.materials.map((i) => materials[i]).join('、')],
    ['交付安排', x.purpose + ' · ' + x.term],
  ];
  return `<div class="duo mt">${fields.map(([s, v]) => `<div><small>${s}</small><h3 class="text">${esc(v)}</h3></div>`).join('')}</div>${x.limit ? `<p class="text mt">限制　${esc(x.limit)}</p>` : ''}<hr><h3>建议的下一步</h3><div class="timeline mt">${plan(
    x,
  )
    .map((s) => `<div class="text">${esc(s)}</div>`)
    .join(
      '',
    )}</div>${note(x.materials.includes(1) ? '较高隐私风险 · 先核准数据使用范围及伦理要求，去除直接和间接身份标识。' : '请在采集数据前确认机构审批、知情同意及授权要求。', x.materials.includes(1))}`;
}
pages.card = () =>
  `<div class="narrow">${title('科研任务卡', `${p.demo ? '示例项目 · ' : ''}创建于 ${p.created}`, btn('编辑', 'editCard', '', 'pencil') + btn('导出 Word', 'cardWord', '', 'download'))}<div class="card">${cardBody(p)}<div class="end mt">${goBtn('继续提问', 'chat', 'messages-square')}${goBtn('开始' + tasks[p.task][0], tasks[p.task][3], 'arrow-right', 'primary')}</div></div><div class="sectionTitle"><h2>其他研究步骤</h2></div><div class="pillset">${tasks.map(([s, i, , a]) => goBtn(s, a, i)).join('')}${goBtn('品管圈', 'qc', 'chart-no-axes-combined')}${goBtn('成果工具箱', 'tools', 'blocks')}</div></div>`;
actions.cardWord = () =>
  word(
    p.topic + ' · 科研任务卡',
    `${roles[p.role]}　${p.dept}　${tasks[p.task][0]}\n${p.materials.map((i) => materials[i]).join('、')}\n${p.purpose} · ${p.term}\n${p.limit}\n\n${plan(p).join('\n')}\n研究前请核对伦理与授权要求。`,
  );
function candidates(x) {
  const has = x.materials.some((i) => i === 1 || i === 2),
    t = x.topic,
    d = x.dept;
  return [
    [`${t}的护理研究进展与证据缺口`, '范围综述', '界定人群与场景，梳理研究设计和结局口径。'],
    [
      `${d}${t}的现状与相关因素`,
      has ? '观察性研究' : '横断面调查方案',
      has ? '先确认变量和时间先后，关联不能直接解释因果。' : '先拟定调查工具和招募计划，获批后再收集。',
    ],
    [`${d}${t}的流程优化与效果评价`, '质量改进', '定义过程与平衡指标，比较前后趋势并排查同期改变。'],
  ];
}
const chosen = () => candidates(p)[p.chosen][0];
function defaults() {
  let t = p.topic;
  return [
    /(护士|护理人员|交接班)/.test(t)
      ? p.dept + '护理人员'
      : p.dept + (/老年/.test(t) ? '老年' : '') + '患者',
    p.chosen === 1 ? '与' + t + '相关的暴露因素' : '围绕' + t + '的结构化护理方案',
    p.chosen === 1 ? '未暴露或低暴露组' : '原有护理流程',
    /跌倒/.test(t)
      ? '每千患者日跌倒次数'
      : /压力性损伤/.test(t)
        ? '观察期内新发压力性损伤人数占风险人群比例'
        : t + '的主要评价指标（请细化单位与时间窗）',
  ];
}
function scores() {
  const used = p.papers.filter((x) => x.status === '纳入').length,
    has = p.materials.some((i) => i === 1 || i === 2);
  return [
    ['聚焦程度', p.pico.length === 4 ? 5 : 2, '以是否写清四项要素计'],
    ['资料基础', p.chosen === 0 ? (used ? 4 : 2) : has ? 4 : 1, '按题型与已有材料估算'],
    ['证据准备', Math.min(5, used), '每纳入一篇计 1 分，仍需评价质量'],
    [
      '时间匹配',
      p.term === terms[0] ? (p.chosen ? 1 : 3) : p.term === terms[1] ? 3 : 4,
      '短周期优先完成证据与提纲',
    ],
    ['伦理准备', p.chosen === 0 ? 4 : p.materials.includes(1) ? 1 : 2, '涉及个体信息须先复核授权与审批'],
  ];
}
pages.topic = () =>
  title(
    '选题设计',
    p.dept + ' · ' + p.topic,
    goBtn('任务卡', 'card', 'clipboard-list') + btn('样本量初估', 'sampleSize', '', 'calculator'),
  ) +
  `<div class="trio">${candidates(p)
    .map(
      ([s, k, d], i) =>
        `<button class="task option ${i === p.chosen ? 'selected' : ''}" ${act('candidate', i)}><div class="between" style="width:100%">${tag(k, i === p.chosen ? 'green' : '')}${icon(i === p.chosen ? 'circle-check' : 'circle')}</div><h3 class="text">${esc(s)}</h3><p class="muted">${d}</p></button>`,
    )
    .join(
      '',
    )}</div><div class="projects mt top"><div class="card stack"><div class="between"><h2><span class="term" title="${glossary.PICO}">PICO</span> / <span class="term" title="${glossary.PECO}">PECO</span> 研究问题</h2>${btn('看个例子', 'picoHelp', '', 'circle-help', 'link')}</div>${picoFields.map((s, i) => field(s, inp('pico' + i, p.pico[i] || defaults()[i]))).join('')}<div class="end wrap">${btn('保存要素', 'savePico')}${primary('查相近研究', 'savePico', 'lit', 'search')}</div></div><div class="card stack"><h3>选题准备度 ${tag('规则估算', 'green')}</h3>${scores()
    .map(
      ([s, n, r]) =>
        `<div><div class="between mb" style="margin-bottom:6px"><b>${s}</b><small>${n} / 5</small></div>${track(n * 20)}<small>${r}</small></div>`,
    )
    .join('')}${note('评分仅反映材料准备情况。创新性须比较原文，伦理风险须由机构评估。')}</div></div>`;
actions.candidate = (n) => {
  p.chosen = +n;
  p.pico = [];
  persist('切换选题', true);
  render();
};
actions.savePico = (to) => {
  const a = picoFields.map((_, i) => validate(val('pico' + i)));
  if (a.includes('')) throw Error('请补齐四项研究要素');
  p.pico = a;
  persist('保存研究问题', true);
  if (to) go(to);
  else {
    render();
    toast('研究问题已保存');
  }
};
actions.sampleSize = () =>
  modal(
    '两独立组均值比较 · 样本量初估',
    note('等比例分组、双侧 α = 0.05、把握度 80%，采用正态近似。不适用于配对、聚类或二分类结局。') +
      field('预期均值差 Δ', inp('diff', '', '请查预试验或相近研究')) +
      field('共同标准差 σ', inp('sd')) +
      field('预计失访比例（%）', inp('loss', '10')) +
      field('参数依据', inp('basis', p.size?.basis || '', '如预试验或文献编号')) +
      `<div id="sizeResult" class="text">${esc(p.size?.result)}</div>`,
    primary('计算并记录', 'sizeCalc'),
  );
actions.sizeCalc = () => {
  const [d, s, l] = ['diff', 'sd', 'loss'].map((k) => (val(k) ? Number(val(k)) : NaN)),
    basis = validate(val('basis'));
  if (![d, s, l].every(Number.isFinite) || !(d > 0 && s > 0 && l >= 0 && l < 100 && basis))
    throw Error('请填写正数、0 至小于 100 的失访率，并记录参数来源。');
  let n = Math.ceil((2 * (1.96 + 0.8416) ** 2 * (s / d) ** 2) / (1 - l / 100));
  if (n < 2 || !Number.isSafeInteger(n)) throw Error('超出近似公式的合理范围。');
  let result = `Δ=${d}，σ=${s}，失访 ${l}%\n每组约 ${n} 人，共 ${2 * n} 人。\n每组 n = 2 × (1.96 + 0.8416)² × (σ/Δ)² ÷ 留存率，向上取整。正式方案需统计人员复核。`;
  p.size = { basis, result };
  persist('估算样本量', true);
  $('sizeResult').textContent = result;
};
function infer(q) {
  let signals = [
      /什么是|看不懂|零基础|啥意思|不懂/,
      /怎么|如何|帮我|先做/,
      /PICO|PECO|问卷|回归|队列|统计|量表/i,
      /偏倚|异质性|敏感性分析|亚组|样本量|前沿|模型/,
      /多中心|国自然|团队分工|基金|首席/,
    ],
    i = signals.findLastIndex((r) => r.test(q));
  if (signals[0].test(q)) i = 0;
  return [i < 0 ? S.level : i, i < 0 ? '低' : q.length > 8 ? '较高' : '中'];
}
const chatList = () => (p ? p.chat : S.messages);
// Work only with local text. Never forward a whole question to a literature index.
function questionTerms(q) {
  const tokens = new Set();
  for (const w of q.toLowerCase().match(/[a-z][a-z0-9]{1,}|[\u4e00-\u9fff]{2,}/g) || []) {
    if (/^[a-z]/.test(w)) tokens.add(w);
    else for (let i = 0; i < w.length - 1; i++) tokens.add(w.slice(i, i + 2));
  }
  for (const filler of '怎么 什么 如何 问题 研究 可以 护理 是否 需要 哪些 一个 进行 这个 帮我 有哪 我想 怎样 给我 拟写 一下 科研 的是 解释 资料'.split(' '))
    tokens.delete(filler);
  return [...tokens];
}
function buddyMatches(q) {
  if (typeof buddyItems === 'undefined') return [];
  const tokens = questionTerms(q), text = q.toLowerCase();
  if (!tokens.length) return [];
  const intent = /ppt|汇报|演讲|讲稿|查房|答辩/i.test(q) ? '汇报提纲'
    : /申请书|模板|晋升|投稿|进修计划|审稿|伦理申请|讲义|登记|分镜/.test(q) ? '文书模板'
      : /自测|考题|出题/.test(q) ? '自测'
        : /选题|研究方向|设计课题/.test(q) ? '选题库'
          : /检索|筛选|证据提取|品管圈|pico/i.test(q) ? '科研工具' : '';
  // Common prompts use different words from the exercise titles. Select a useful
  // worked paragraph when a question names a whole tool rather than one section.
  const suggested = [
    [/检索|查文献|文献筛选/, 'nb042', 1],
    [/提取证据|证据提取|证据矩阵/, 'nb043', 5],
    [/知情同意|伦理申请/, 'nb017', 1],
    [/申请书|课题立项|科研立项/, 'nb016', 1],
    [/品管圈|QCC/i, 'nb041', 2],
    [/PICO/i, 'nb044', 4],
  ].find(([pattern]) => pattern.test(q));
  const score = (s) => tokens.reduce((sum, k) => sum + Number(s.includes(k)), 0);
  const results = [];
  for (const doc of buddyItems) {
    const title = doc.title.toLowerCase().split(' · ')[0];
    const label = title.length >= 2 && text.includes(title);
    const preferred = doc.id === suggested?.[1] && !['汇报提纲', '自测'].includes(intent);
    const head = (label ? 16 : 0) + score(title) * 4 + (preferred ? 16 : 0);
    const rows = doc.lines.map((line, i) => {
      const full = line.toLowerCase();
      const term = doc.category === '术语卡';
      const subject = full.split(term ? '　' : '\n')[0].replace(/^\d+[.　]\s*/, '');
      const exact = subject.length > 1 && text.includes(subject);
      const hits = score(full);
      let rank = score(subject) * 4 + hits;
      if (exact) rank += term ? 16 : 8;
      if (term && !exact) rank = 0;
      return { line, i, rank };
    }).sort((a, b) => b.rank - a.rank);
    let rank = head + rows[0].rank;
    if (doc.category === intent) rank += 9;
    if (doc.category === '选题库' && intent === '选题库' && !head && !rows[0].rank &&
        doc.title.startsWith((p?.dept || '内科') + ' · ')) rank += 5;
    if (doc.category === '自测' && intent !== '自测') rank -= 8;
    if ((!head && !rows[0].rank && rank <= 9) || rank < 4) continue;
    let best = rows[0];
    const subject = best.line.split('\n')[0].toLowerCase();
    if (preferred && !tokens.some((t) => subject.includes(t) && !title.includes(t)))
      best = rows.find((r) => r.i === suggested[2]) || best;
    if (!best.rank && doc.category === '汇报提纲') best = rows[1];
    results.push({ id: doc.id, title: doc.title, rank, excerpt: best.line, section: best.i + 1 });
  }
  if(typeof nursingClinical!=='undefined'){
    // Only quote a card if the user actually named it or one of its indexed terms.
    const words = q.replace(/(?:请问|请介绍|能否|帮我|我想了解|介绍一下|什么是|如何理解|是指什么|是什么|有哪些|的定义|的原文|的出处|原文出处|怎么用|如何应用|如何使用|如何测量|怎样测量|如何计分|怎么计分|如何评分|怎么评分|怎么写|如何写|怎么测量|的框架图|的理论基础|[?？。])/g,' ').trim();
    const hits=words?nursingClinical.search('',words):[];
    for(const hit of hits.filter(h=>h.rank>=40).slice(0,2)){
      const card=nursingClinical.byId[hit.id];
      let section=0;
      if(/测量|操作性|变量|量表|计分/.test(q)){
        const selected=card.sections.findIndex(s=>/测量|操作性|变量|计分|总分/.test(s.title));
        if(selected>=0)section=selected;
      }else if(card.type==='theory'&&/框架|写法|写|应用|怎么用/.test(q)){
        section=/框架/.test(q)?4:5;
      }
      const ref=card.refs.find(r=>/pubmed\.ncbi\.nlm\.nih\.gov|doi\.org/.test(r.url))||card.refs[0];
      results.push({id:card.id,title:card.title,rank:hit.rank+40,section:section+1,
        excerpt:card.lines[section]+'\n出处　'+ref.title+'\n'+ref.url});
    }
  }
  results.sort((a, b) => b.rank - a.rank);
  return results.filter((x) => x.rank >= results[0].rank * 0.55).slice(0, 2);
}
function chatReadingLinks(message) {
  const docs = (message.readings || []).map(id => typeof nursingLibrary!=='undefined' ? nursingLibrary.lookup(id) : buddyItems.find(doc=>doc.id===id)).filter(Boolean);
  if (!docs.length) return '';
  return `<div class="pillset">${docs.map((doc) => btn('查看原文 · ' + doc.title, 'buddyView', doc.id, 'book-open', 'chip')).join('')}</div>`;
}
function chatLookupTerm(q) {
  // The optional suggestion comes from a fixed public vocabulary, never a substring of private chat history.
  const hit = mesh.find(([pattern]) => new RegExp(pattern).test(q));
  return hit ? hit[0].split('|').find((k) => q.includes(k)) || hit[2] : '';
}
actions.chatLookup = (term) => {
  modal('联网查文献',
    field('检索关键词', inp('chatKeyword', term, '输入主题词、作者、题名或 DOI', 'maxlength="200"')) +
      note('点击“开始检索”后仅发送此处的检索词。请勿填写个人信息。问答记录和资料摘录不会发送给文献库。'),
    btn('前往文献页', 'chatLibrary', '', 'library') + primary('开始检索', 'chatSearch', '', 'search'));
};
actions.chatLibrary = () => actions.onlineQuery();
actions.chatSearch = () => {
  const keyword = validate(val('chatKeyword'));
  if (!keyword) throw Error('请先输入检索词');
  return actions.onlineQuery(keyword);
};
function localReply(q, l, matched = []) {
  let term = Object.keys(glossary)
      .filter((k) => k.length > 1 && q.toLowerCase().includes(k.toLowerCase()))
      .sort((a, b) => b.length - a.length)[0],
    t = p?.topic || q.slice(0, 55),
    topic = p ? chosen() : t;
  let main = term
    ? `${term}是指${glossary[term]}。`
    : /检索|文献|综述/.test(q)
      ? '从研究对象和核心现象各取一组同义词，组内用 OR，组间用 AND。先查题名和摘要，再按原文筛选。'
      : /统计|图表|数据/.test(q)
        ? '先分清一行代表谁、主要指标是数值还是类别、两组是否为同一批人。连续数据先看分布和缺失，类别数据先算人数与分母。'
        : /论文|写作|投稿/.test(q)
          ? '先列引言、方法、结果、讨论。用已核实的研究说明空白，只写实际完成的方法和结果。'
          : /PPT|汇报/i.test(q)
            ? '把要回答的问题放在第一页，再各用一页说明证据、方法和发现。结尾列出局限与来源。'
            : `先把「${t}」缩小为能观察、能计数的具体问题，优先明确人群和结果。`;
  if (/检索|查文献/.test(q) && p?.topic) {
    const [cn, en] = strategy(p.topic);
    main += `\n结合当前项目，可先试“${cn}”。PubMed 检索式草案为 ${en}。这是检索建议，尚未联网查询。`;
  }
  if (matched.length && !term && /选题|方向|模板|申请书|晋升|讲义|汇报|进修/.test(q)) {
    main = `可以先看《${matched[0].title}》中的具体写法。摘录是教学示例，不能当作你已完成的工作或研究结果。`;
  }
  if (matched[0] && typeof nursingClinical!=='undefined') {
    const card = nursingClinical.byId[matched[0].id];
    if(card)main=card.name+'　'+card.intro;
  }
  let hint = p ? plan(p)[1] : '可以先新建科研任务，选科室和手头材料。';
  let levelsText = [
    `把问题拆成“关注谁、观察什么、怎样知道发生了变化”。\n下一步，${hint}`,
    `先写清研究对象和想观察的变化，再用两组词检索，逐项核对相近研究。${hint}`,
    `围绕「${topic}」先界定纳排标准、测量工具和观察时间。描述现状可用横断面设计，比较发生风险需确认时间顺序并考虑队列设计。${hint}`,
    `方法复核 · ${topic}\n预先指定主要结局、估计目标与最小有意义差异。检查选择偏倚、混杂及失访机制。比较完整病例与替代假设下的结果，避免由关联推断因果。`,
    `课题论证 · ${topic}\n对照最新系统评价核实缺口。多中心先统一数据字典、授权与结局判定，分配统计、协调、质控责任。预设中心效应处理、偏倚审查和停止规则，先以可行性指标决定是否扩展。`,
  ];
  return matched.length && l < 2 ? main : main + '\n\n' + levelsText[l];
}
const depth = [
  '大白话，一例和下一步',
  '分步解释原因，给任务清单',
  '给出方法比较和适用条件',
  '讨论偏倚、争议、局限和替代设计',
  '给出研究纲领、证据缺口和团队分工',
];
pages.chat = () => {
  const count = typeof nursingLibrary !== 'undefined' ? nursingLibrary.combined.length : typeof buddyItems === 'undefined' ? 0 : buddyItems.length;
  const history = chatList().slice(-20).map((m) =>
    `<div class="msg you">${esc(m.q)}</div><div class="stack">
       <div class="between wrap"><small>${esc(m.source)}　·　L${m.l}　·　${esc(m.signal || '手动选择')}　·　建议需复核</small>
       ${btn('查相关文献', 'chatLookup', chatLookupTerm(m.q), 'search', 'link')}</div>
       ${chatReadingLinks(m)}<div class="msg">${esc(m.a)}</div></div>`,
  ).join('');
  const samples = ['什么是心理弹性？','舒适理论怎么用？','什么是 PICO？', 'ICU 谵妄筛查如何选题？', '科研项目申请书怎么写？', '如何做文献检索？', '我该怎样选择统计方法？'];
  return `<div class="narrow stack">${title('科研助手', p ? p.topic : '通用咨询 · 创建项目后可结合项目材料回答',
    btn('回答偏好', 'profile', '', 'sliders-horizontal'))}
    <div class="card stack">
      <div class="between wrap"><div class="pillset">${['看懂版', '实操版', '前沿版'].map((s, i) =>
        btn(s, 'depth', [0, 2, 4][i], '', 'chip ' + ((S.level < 2 ? 0 : S.level === 2 ? 1 : 2) === i ? 'active' : ''))).join('')}</div>
        ${tag(levels[S.level] + ' · ' + (S.auto ? '自动识别' : '固定'), 'green')}</div>
      <div class="between wrap"><div class="pillset">
        ${goBtn('浏览 ' + count + ' 份科研资料', 'buddy', 'book-open', 'soft')}
        ${btn('联网查文献', 'chatLookup', '', 'search', 'soft')}</div><small>本地解答无需联网</small></div>
      <div class="stack" id="history" style="max-height:40vh;overflow:auto">${history ||
        `<h3>想先弄清哪个问题？</h3>${note('本地解答可查概念、理论、量表、选题和文书资料。点原文可核对出处并下载 Word。教学材料不能替代论文证据。')}`}</div>
      <div class="pillset">${btn('引导我提问', 'clarify', '', 'wand-sparkles', 'soft')}${samples.map((s) => btn(s, 'prompt', s, '', 'chip')).join('')}</div>
      ${area('q', '', '输入研究问题，请勿提供患者身份信息。', 3, 'maxlength="1800"')}
      <div class="between wrap"><small id="qscore">${p ? '已关联项目 · ' + p.papers.filter((x) => x.status === '纳入').length + ' 篇纳入文献' : '可先描述科室、关注对象与想观察的结果'}</small>
        <div class="row wrap">${btn('本地解答', 'answer', '', 'book-open', S.model ? 'btn' : 'primary')}
        ${S.model ? primary('预览并提问', 'answer', 'ai', 'sparkles') : goBtn('连接模型', 'settings', 'settings-2', 'soft')}</div></div>
      ${history ? `<div class="pillset">${btn('太难了', 'feedbackLevel', '-1', 'arrow-down', 'chip')}${btn('太简单', 'feedbackLevel', '1', 'arrow-up', 'chip')}${btn('导出问答', 'chatWord', '', 'download', 'chip')}${btn('清空问答', 'clearChat', '', '', 'chip')}</div>` : ''}
    </div></div>`;
};
inputs.q = (q) => {
  let missing = ['科室', '对象', '结果', '任务'].filter(
    (_, i) =>
      ![
        /科|ICU|病区|社区|门诊/,
        /患者|护士|老人|人群|患儿|老年/,
        /率|评分|得分|风险|影响|效果|时间|发生/,
        /查|写|如何|怎么|分析|设计|选题|什么/,
      ][i].test(q),
  );
  $('qscore').textContent =
    `问题要素 ${(4 - missing.length) * 25}%　` +
    (missing.length ? '可补充 ' + missing.join('、') : '要素齐全');
};
actions.prompt = (s) => {
  $('q').value = s;
  inputs.q(s);
};
actions.depth = (n) => {
  let q = val('q');
  S.level = +n;
  S.auto = false;
  persist('调整回答难度');
  render();
  actions.prompt(q);
  scrollChat();
};
actions.feedbackLevel = (n) => {
  actions.depth(Math.max(0, Math.min(4, S.level + Number(n))));
  actions.prompt(chatList().at(-1).q);
  toast('已调整难度，可重新提问');
};
function scrollChat() {
  const box = $('history');
  const turns = box?.querySelectorAll('.msg.you');
  const last = turns?.[turns.length - 1];
  if (last) box.scrollTop += last.getBoundingClientRect().top - box.getBoundingClientRect().top;
}
actions.answer = (ai) => {
  let q = validate(val('q'));
  if (!q) throw Error('请先输入问题');
  let [l, signal] = S.auto ? infer(q) : [S.level, ''];
  let list = chatList(),
    active = p;
  const matches = buddyMatches(q);
  function add(a, source) {
    list.push({ q, l, a, source, readings: matches.map((x) => x.id), signal: signal ? '识别置信度 ' + signal : '' });
    if (list.length > 60) list.shift();
    S.level = l;
    persist('科研问答');
    if (page === 'chat' && p === active) {
      render();
      scrollChat();
    } else toast('答复已存入原会话');
  }
  if (!ai) {
    let sources = retrieve(q, false, matches);
    return add(
      localReply(q, l, matches) +
        (sources.length ? '\n\n本机资料摘录 · 按关键词匹配，请对照原文\n' + sources.join('\n\n') : ''),
      sources.length ? '本地规则 + 资料摘录' : '本地规则',
    );
  }
  let refs = (p?.papers || [])
    .filter((x) => x.status === '纳入')
    .slice(0, 4)
    .map((x) => `${x.title} ${x.doi || x.pmid || ''}\n${(x.summary || '').slice(0, 650)}`);
  let lib = retrieve(q, true, matches);
  let text = validate(
    [
      depth[l],
      p ? `${p.dept} · ${chosen()}\n${p.pico.join(' / ')}` : '',
      ...refs,
      ...lib,
      ...list.slice(-2).map((x) => x.q),
      '本次问题　' + q,
    ]
      .filter(Boolean)
      .join('\n\n'),
  );
  ask(
    '确认发送给模型',
    note(`将发送到 ${S.url} · ${S.model}。核对下方文本的隐私和授权，确认后才会发送。`, true) +
      area('preview', text, '', 12, 'readonly'),
    '确认发送',
    async () => {
      toast('正在等待模型回复…');
      let a = await host('ask', { url: S.url, model: S.model, text });
      add(a, 'AI 生成 · ' + S.model);
    },
  );
};
actions.chatWord = () =>
  word(
    '科研问答',
    chatList()
      .map((x) => x.q + '\n' + x.source + '\n' + x.a)
      .join('\n\n'),
  );
actions.clearChat = () =>
  ask(
    '清空本次问答',
    note('已保存的会话内容将被删除。'),
    '清空',
    () => {
      chatList().length = 0;
      persist('清空问答');
      render();
    },
    true,
  );
// Private knowledge requires a separate opt-in for model use, even in the preview.
function retrieve(q, forModel = false, matched = buddyMatches(q)) {
  const tokens = questionTerms(q);
  const registered = S.library
    .filter((x) => inForce(x) && (!forModel || x.use))
    .map((x) => {
      let head = x.title.toLowerCase(),
        content = x.body.toLowerCase(),
        score = 0,
        pos = Infinity;
      for (let t of tokens) {
        if (head.includes(t)) score += 3;
        let i = content.indexOf(t);
        if (i >= 0) {
          score++;
          pos = Math.min(pos, i);
        }
      }
      let start = Number.isFinite(pos) ? Math.max(0, pos - 80) : 0;
      return { x, score, excerpt: x.body.slice(start, start + 480) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ x, excerpt }) => `${x.title}（来源 ${x.source}）\n${excerpt}`);
  return registered.concat(matched.map(({ title, section, excerpt }) =>
    `nursebuddy 教学资料《${title}》第 ${section} 项\n${excerpt}`));
}
const clarifiers = [
  ['你关注哪一类人？', '确定入组范围，减少不同人群混在一起造成的偏差。'],
  ['希望观察哪项措施或暴露？', '明确到底要评价什么，以及能否获取记录。'],
  ['与哪种情况比较？', '有明确的参照才能解释差异。现状调查可以跳过。'],
  ['准备用什么指标和时间窗来衡量？', '统一分母和测量时间，便于复核结果。'],
  ['能用哪些脱敏资料，有什么限制？', '帮助判断方案能否执行与是否需要另外收集资料。'],
];
let clarify = [];
function showClarifier(i) {
  let [s, h] = clarifiers[i];
  modal(
    `帮我把问题问清楚 · ${i + 1} / 5`,
    field(
      s,
      area(
        'detail',
        clarify[i] || '',
        i < 4
          ? [
              '例如，老年住院患者',
              '例如，分层健康宣教',
              '例如，常规宣教',
              '例如，住院期间每千患者日跌倒次数',
            ][i]
          : '只填写资料类型，不填个人信息。',
        3,
        'maxlength="220"',
      ),
    ) + note('为什么问？ ' + h),
    btn('跳过', 'nextDetail', i + '|skip') +
      primary(i === 4 ? '组合问题' : '下一步', 'nextDetail', i + '|fill', 'arrow-right'),
  );
}
actions.clarify = () => {
  clarify = [...(p?.pico || [])];
  showClarifier(0);
};
actions.nextDetail = (s) => {
  let [i, kind] = s.split('|');
  i = +i;
  clarify[i] = kind === 'fill' ? validate(val('detail')) : '';
  if (i < 4) return showClarifier(i + 1);
  let result = clarify
    .map((v, j) => (v ? `${['对象', '干预或暴露', '比较', '结局', '资料限制'][j]}：${v}` : ''))
    .filter(Boolean);
  let question = val('q') || `如何设计${p?.topic || '这项研究'}的护理研究方案？`;
  closeModal();
  actions.prompt([question, ...result].join('\n'));
  $('q').focus();
};
