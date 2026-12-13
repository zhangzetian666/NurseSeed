const questions = [
  [
    '选题',
    'PICO 中的 O 应填写什么？',
    ['对象', '结局指标', '常规护理'],
    1,
    'O 指结局，需要明确测量方法和时间。',
  ],
  [
    '选题',
    '只有想法又只有一周，建议先做什么？',
    ['直接提交显著结果', '补写伦理批件', '收窄问题并检索相近研究'],
    2,
    '先判断证据与可行性，不能虚构结果。',
  ],
  [
    '选题',
    '适合描述某月病区现状的设计是？',
    ['横断面研究', '动物实验', '模拟随机分组'],
    0,
    '横断面可描述特定窗口的现状，不能直接推断因果。',
  ],
  [
    '文献',
    '同一概念的两组同义词怎样组合？',
    ['AND', 'OR', 'NOT'],
    1,
    'OR 可以覆盖不同表达，再用 AND 连接不同概念。',
  ],
  [
    '文献',
    'DOI 题名核对通过代表什么？',
    ['该论文结论正确', '论文可随意复用', '标识对应的题名与录入一致'],
    2,
    '仍须查阅原文、出版状态与授权。',
  ],
  [
    '文献',
    '筛选文献时应留下什么？',
    ['检索策略与排除理由', '仅保存最终篇数', '只留支持预期的文献'],
    0,
    '保留决策有助于复核选择偏倚。',
  ],
  [
    '统计',
    '同一人干预前后各测一次连续得分，差值近似正态，可先考虑什么？',
    ['独立组 t 检验', '配对 t 检验', '列联表检验'],
    1,
    '两次测量一一对应，应分析差值。',
  ],
  [
    '统计',
    '表格出现疑似离群值应如何处理？',
    ['全部删掉', '改成平均数', '先核对测量和录入'],
    2,
    '离群值可能真实存在，处理需留痕。',
  ],
  [
    '统计',
    '比较组间差异时，除了 P 值还应关注什么？',
    ['效应大小与区间', '图表颜色', '只看人数最多的一组'],
    0,
    '效应量描述差异大小，区间体现估计精度。',
  ],
  [
    '护理质量',
    '比较两个病区跌倒事件时，怎样考虑住院时间不同？',
    ['只比事件总数', '统一按每千患者日计算并核对人群差异', '只报最高月份'],
    1,
    '同口径的暴露时间有助比较，还要考虑风险构成。',
  ],
  [
    '护理质量',
    '演示护理交接流程时应优先选什么资料？',
    ['脱敏模拟情境', '带姓名的病历', '未授权的患者视频'],
    0,
    '模拟情境能避免直接暴露身份，展示内容仍需审核。',
  ],
  [
    '护理质量',
    '改进交接速度时，什么适合作为平衡指标？',
    ['培训次数', '参与者人数', '交接信息遗漏率'],
    2,
    '检查效率提升是否伴随其他风险。',
  ],
];
let learnTab = 0,
  chapter = '全部',
  days = 7;
function termsHTML(q = '') {
  return (
    Object.entries(glossary)
      .filter(([k, s]) => (k + s).toLowerCase().includes(q.toLowerCase()))
      .map(
        ([k, s]) =>
          `<div class="card"><b class="term" title="${esc(s)}">${esc(k)}</b><p>${esc(s)}</p></div>`,
      )
      .join('') || note('没有匹配词条。')
  );
}
function quizIds() {
  return questions
    .map((_, i) => i)
    .filter(
      (i) =>
        chapter === '全部' ||
        questions[i][0] === chapter ||
        (chapter === '错题重练' && S.quiz.filter((x) => x.i === i).at(-1)?.ok === false),
    );
}
function course() {
  return `<div class="stack"><section class="card between wrap"><h3>我的学习计划</h3>${sel(
    'days',
    [7, 14, 30].map((n) => [n, n + ' 天']),
    days,
    'compact',
  )}</section>${Array.from({ length: days }, (_, i) => {
    let items = [
      ['把一次护理观察拆成研究问题', 'PICO', 'PECO'],
      ['描述科室问题的现状', '横断面研究', '纳入标准'],
      ['用关键词查找参考文献', 'MeSH', 'AND'],
      ['核验文献并摘录证据', 'DOI', '证据矩阵'],
      ['检查资料是否可分析', '去标识化', '缺失值'],
      ['解释一项研究的结果', '效应量', '置信区间'],
      ['完成一页汇报并测验', 'IMRAD', '偏倚'],
    ][i % 7];
    let k = days + '-' + i;
    return `<section class="card"><div class="between"><h3>第 ${i + 1} 天 · ${items[0]}${i > 6 ? '（换一个科室场景练习）' : ''}</h3>${btn(S.paths[k] ? '已完成' : '标记完成', 'path', k, 'check', S.paths[k] ? 'soft' : 'chip')}</div>${items
      .slice(1)
      .map((t) => `<p><b>${t}</b>　${glossary[t]}</p>`)
      .join('')}${btn('章节自测', 'lt', 1, 'arrow-right', 'link')}</section>`;
  }).join('')}</div>`;
}
function quizView() {
  let ids = quizIds();
  return `<div class="stack"><div class="between">${sel('chapter', ['全部', '选题', '文献', '统计', '护理质量', '错题重练'], chapter, 'compact')}<small>共 ${ids.length} 道题　·　${S.quiz.length} 次作答</small></div>${
    ids
      .map((i, n) => {
        let [cat, q, choices] = questions[i];
        return `<section class="card">${tag(cat, 'blue')}<h3 class="mt">${n + 1}. ${q}</h3>${choices.map((s, j) => `<label class="check"><input type="radio" name="q${i}" value="${j}">${s}</label>`).join('')}<div id="exp${i}"></div></section>`;
      })
      .join('') || note('当前没有待复习错题。')
  }<div id="grade"></div>${ids.length ? primary('提交并查看解析', 'grade', '', 'check') : ''}</div>`;
}
pages.learn = () =>
  title(
    '学习中心',
    `分步学习、章节自测与 ${Object.keys(glossary).length} 个术语释义。`,
    btn('成绩记录', 'learningLog', '', 'download'),
  ) +
  `<div class="pillset mb">${['学习计划', '章节测验', '错题本', '术语词典'].map((s, i) => btn(s, 'lt', i, '', 'chip ' + (learnTab === i ? 'active' : ''))).join('')}</div>${[course, quizView, quizView, () => `<div class="stack">${inp('termQuery', '', '查找中英文术语或释义')}<div id="terms" class="duo">${termsHTML()}</div></div>`][learnTab]()}`;
actions.lt = (i) => {
  learnTab = +i;
  chapter = learnTab === 2 ? '错题重练' : '全部';
  go('learn');
};
changes.chapter = (s) => {
  chapter = s;
  learnTab = s === '错题重练' ? 2 : 1;
  render();
};
changes.days = (n) => {
  days = +n;
  render();
};
actions.path = (k) => {
  S.paths[k] = !S.paths[k];
  persist('更新学习进度');
  render();
};
inputs.termQuery = (q) => ($('terms').innerHTML = termsHTML(q));
actions.grade = (_, el) => {
  let ids = quizIds(),
    ans = ids.map((i) => document.querySelector(`input[name=q${i}]:checked`));
  if (ans.includes(null)) throw Error('请完成每道题再提交。');
  let score = 0;
  ids.forEach((i, j) => {
    let [, , c, right, why] = questions[i],
      ok = +ans[j].value === right;
    if (ok) score++;
    S.quiz.push({ date: stamp(), i, ok, choice: +ans[j].value });
    $('exp' + i).innerHTML = note(`${ok ? '正确' : '需复习'} · ${c[right]}。${why}`, !ok);
  });
  persist('章节测验');
  $('grade').innerHTML = note(
    `答对 ${score} / ${ids.length}，得分 ${Math.round((score / ids.length) * 100)}。请回看逐题解析，答错的题目可在错题本重做。`,
  );
  el.remove();
};
actions.learningLog = () =>
  csv('学习记录', [
    ['时间', '章节', '问题', '选择', '结果', '解析'],
    ...S.quiz.map((x) => {
      let [k, q, c, , why] = questions[x.i];
      return [x.date, k, q, c[x.choice], x.ok ? '正确' : '复习', why];
    }),
  ]);
const inForce = (x) => !x.expire || x.expire >= today();
pages.vault = () =>
  title(
    '知识与授权',
    '登记有权使用的材料。到期后不再参与模型引用。',
    btn('导出台账', 'licenses', '', 'download') + primary('登记资料', 'newRef', '', 'plus'),
  ) +
  `<div class="stack">${note('建议收录经过审核的指南、院内制度和教学问答。请勿录入患者资料。默认仅在本机存储。')}${inp('libQuery', '', '搜索标题、来源或正文')}<div id="library" class="stack">${libraryHTML()}</div></div>`;
function libraryHTML(q = '') {
  return (
    S.library
      .filter((x) => [x.title, x.body, x.source].join('').includes(q))
      .map(
        (x) =>
          `<section class="card stack"><div class="between"><h3 class="text">${esc(x.title)}</h3>${tag(!inForce(x) ? '已过期' : x.use ? '可选送模型' : '仅本地', inForce(x) ? 'green' : 'orange')}</div><p class="text">${esc(x.source + ' · ' + x.owner + ' · ' + x.scope + ' · ' + (x.expire || '未注明到期日'))}</p><details><summary>内容摘要</summary><p class="text">${esc(x.body)}</p></details><div class="end">${btn('修改', 'newRef', x.id, 'pencil', 'chip')}${btn('下架并删除', 'delRef', x.id, 'trash-2', 'chip')}</div></section>`,
      )
      .join('') || `<div class="card empty">暂无匹配资料</div>`
  );
}
inputs.libQuery = (q) => ($('library').innerHTML = libraryHTML(q));
actions.newRef = (id) => {
  let x = S.library.find((x) => x.id === id) || {};
  modal(
    '授权记录',
    field('资料名称与版本', inp('libTitle', x.title)) +
      field('可追溯来源（文件编号或网址）', inp('libSource', x.source)) +
      `<div class="duo">${field('权利人', inp('owner', x.owner))}${field('授权截止日', inp('expire', x.expire, '', 'type="date"'))}</div>` +
      field('授权范围与凭证', inp('scope', x.scope)) +
      field('已审核摘要', area('libBody', x.body, '仅录入有使用权的摘要', 4)) +
      `<label class="check"><input type="checkbox" id="use" ${x.use ? 'checked' : ''}>已获授权，可在模型提问时引用（每次仍需确认）</label>`,
    primary('保存资料', 'refSave', id),
  );
};
actions.refSave = (id) => {
  let [title, source, owner, scope, body, expire] = [
    'libTitle',
    'libSource',
    'owner',
    'scope',
    'libBody',
    'expire',
  ].map((k) => validate(val(k)));
  if (!(title && source && owner && scope && body))
    throw Error('请完整填写标题、出处、权利人、授权及摘要。');
  let item = { id: id || uid(), title, source, owner, scope, body, expire, use: $('use').checked };
  S.library = [item, ...S.library.filter((x) => x.id !== id)];
  persist('登记或修改授权');
  closeModal();
  render();
};
actions.delRef = (id) =>
  ask(
    '删除资料',
    note('会从本机知识库移除这条记录。既有文稿和问答请另行核查。', true),
    '确认',
    () => {
      S.library = S.library.filter((x) => x.id !== id);
      persist('删除资料');
      render();
    },
    true,
  );
actions.licenses = () =>
  csv('授权台账', [
    ['资料', '来源', '权利人', '授权', '截止日', '允许模型使用'],
    ...S.library.map((x) => [
      x.title,
      x.source,
      x.owner,
      x.scope,
      x.expire,
      x.use && inForce(x) ? '是' : '否',
    ]),
  ]);
function feedbackBox() {
  return `<section class="card stack"><h3>本机反馈记录</h3>${area('feedback', '', '记录需要复核的问题，不会自动发送。', 2)}<div class="end">${btn('导出', 'feedbackFile', '', 'download')}${btn('记录问题', 'feedback', '', 'plus', 'soft')}</div>${S.feedback.map((x, i) => `<div class="between"><span class="text">${esc(x.msg)}</span>${btn(x.done ? '已解决' : '标记解决', 'fix', i, 'check', 'chip')}</div>`).join('')}</section>`;
}
actions.feedback = () => {
  let msg = validate(val('feedback'));
  if (!msg) return;
  S.feedback.unshift({ msg, date: stamp(), done: false });
  persist('新增反馈');
  render();
};
actions.fix = (i) => {
  S.feedback[i].done = !S.feedback[i].done;
  persist('反馈状态');
  render();
};
actions.feedbackFile = () =>
  csv('反馈', [['时间', '内容', '解决'], ...S.feedback.map((x) => [x.date, x.msg, x.done ? '是' : '否'])]);
