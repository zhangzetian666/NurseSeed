const templatePriceCents = 1990;
const priceLabel = () => '¥' + (templatePriceCents / 100).toFixed(2);
// Each section includes a presentation sequence, speaker prompts and ten editable topics.
const deckSeries = [
  [
    '护理查房',
    'stethoscope',
    '查房目标|脱敏病情时间线|护理评估|主要问题|措施依据|复评与讨论',
    '列出今天要解决的一项困惑|用相对时间梳理关键变化，移除身份线索|按时间记录主观感受、客观观察与资料缺口|按重要性说明问题及判定依据|引用经核实的院内规范，写明适用条件|对照目标解释已观察的变化，列出待跟进事项',
    '老年患者跌倒风险|压力性损伤预防|卒中康复护理|围术期交接|糖尿病自我管理|肿瘤患者症状评估|产后心理支持|儿科家庭参与|重症患者睡眠|慢性伤口居家护理',
  ],
  [
    '个案报告',
    'clipboard-list',
    '个案价值|背景与诉求|关键节点|护理过程|结局记录|经验边界',
    '说明个案的教学意义与授权状态|描述脱敏背景和本人意愿|按相对时间描述判断依据如何变化|依据原始记录梳理已实施的护理与协作|区分主观体验和可核对的测量值|说明局限，避免从单个案例推断普遍效果',
    '高龄患者出院准备|新生儿家属教育|造口适应与支持|血液透析自我管理|骨科术后康复|老年营养风险|心衰延续护理|疼痛护理沟通|认知障碍照护|儿童慢病随访',
  ],
  [
    '科研开题',
    'microscope',
    '研究缘起|证据缺口|研究问题|设计与样本|结局与分析|伦理和进度',
    '描述一个可观察的护理现象|比较已纳入研究的方法与局限|界定对象、干预或暴露、对照和结局|列出设计理由、纳排标准与样本量依据|预先说明分析方法、缺失处理和敏感性分析|列出知情同意、资料保护和里程碑',
    '护士职业倦怠|护理交接质量|住院患者睡眠|跌倒风险沟通|临床实习压力|慢病患者健康素养|延续护理需求|照护者负担|新护士岗位适应|数字化健康教育',
  ],
  [
    '论文答辩',
    'graduation-cap',
    '问题与价值|研究方法|样本与流程|主要发现|局限与解释|答辩准备',
    '用一句话界定关键词与研究范围|梳理设计、数据来源及测量工具|用真实样本数说明纳入、排除与失访|填写效应估计和不确定性，保留原始单位|讨论偏倚与适用范围|准备针对样本量、混杂和可重复性的答复',
    '护理本科毕业论文|研究生学位论文|横断面调查|队列随访研究|质性访谈研究|护理干预研究|混合方法研究|护理量表评价|系统评价与整合|课题结题汇报',
  ],
  [
    '文献精读',
    'book-open',
    '选文理由|研究框架|方法评价|结果拆解|适用性|讨论问题',
    '交代题名、出处与选文理由|提炼作者的问题和假设|检查选择偏倚、测量和混杂控制|对照原文表格标注数值、区间与页码|比较研究情境与本院条件|提出一个能回到原文核对的问题',
    '随机试验精读|观察研究读书会|质性研究精读|护理指南研读|范围综述研读|系统评价读书会|队列研究解读|量表信效度解读|循证护理案例|研究图表研读',
  ],
  [
    '品管圈',
    'chart-no-axes-combined',
    '选题与计划|现状把握|原因解析|对策拟订|效果确认|标准化与检讨',
    '明确主题与活动时间表|写明基线、分子、分母及来源|用记录验证原因和优先顺序|列出对应措施、负责人和期限|对比同口径的前后数据，注明同期变化|写明复查频次、负责人及下一轮关注点',
    '交接遗漏改进|宣教知晓率提升|标本交接规范|护理记录完整性|出院随访覆盖|手卫生依从性|病房噪声管理|风险评估及时率|患者等候体验|健康教育反馈',
  ],
  [
    '健康科普',
    'heart-pulse',
    '听众与目标|常见疑问|核心信息|生活场景|理解核对|求助资源',
    '用听众熟悉的场景开场|列出读者最关心的两个问题|用通俗用语转述已经核实的权威资料|给出不涉及个人隐私的情境示例|请听众用自己的话复述，纠正常见误解|填写本机构核准的咨询路径及资料更新时间',
    '居家防跌倒|睡眠与生活习惯|健康体检准备|家庭照护者减压|儿童就诊准备|老年友善沟通|出院清单怎么读|看懂健康信息|社区健康活动|住院环境介绍',
  ],
  [
    '护理教学',
    'presentation',
    '学习目标|情境导入|知识拆解|课堂演练|反馈与考核|课后任务',
    '把目标写成可观察的行为|给出匿名教学情境|用已审核教材分解重点及易错点|分配学员角色并给出练习任务|列出评分标准和反馈安排|明确复习资料、练习形式与完成期限',
    '新护士入科|责任制护理|护患沟通课堂|护理文书规范|临床带教设计|护理查房教学|护理伦理案例|循证检索入门|护理统计基础|实习生阶段考核',
  ],
  [
    '职称竞聘',
    'award',
    '岗位理解|能力概况|代表性成果|团队贡献|改进计划|岗位承诺',
    '介绍岗位要求与准备情况|按职责说明可证明的经验|标明本人贡献、成果出处和证明编号|举例说明带教与协作|将拟解决的问题拆为可验收目标|提出阶段安排并邀请提问',
    '责任护士竞聘|专科护士述职|护理组长竞聘|护士长竞聘|主管护师晋升|副主任护师答辩|带教骨干竞选|护理管理岗位|年度个人述职|优秀护士评选',
  ],
  [
    '进修汇报',
    'notebook-pen',
    '进修目标|学习计划|重点观察|差异比较|科室实践|后续评估',
    '说明学习需求和选择原因|列出轮转模块和时间安排|介绍获得授权的学习材料和观察|比较资源、人员与流程差异|提出需本院审批的试点想法|约定评价口径和复盘时间',
    '急诊护理进修|手术室护理进修|重症护理进修|肿瘤护理进修|老年护理进修|康复护理进修|新生儿护理进修|伤口造口进修|血液净化进修|护理管理研修',
  ],
  [
    '质量安全',
    'shield-check',
    '问题范围|事件还原|影响评估|原因讨论|改进安排|复核机制',
    '明确报告目的和纳入规则|还原脱敏事实，标记不确定环节|区分已发生的影响和潜在风险|按人员、流程与环境梳理原因|列出责任岗位、时限及资源|说明追踪指标、复盘周期与反馈渠道',
    '护理安全月报|不良事件复盘|患者身份核对|夜班交接复盘|病区环境安全|设备巡检记录|多学科协作|护理质量季度分析|护理服务满意度|安全文化建设',
  ],
  [
    '科室管理',
    'folders',
    '阶段目标|工作概览|重点项目|资源安排|改进空间|下一阶段计划',
    '声明汇报周期和任务范围|核对台账，解释指标口径|选取一项有证据支持的工作|列出岗位分工和培训安排|分析差距与待解决的需求|确定下一阶段的检查节点和责任人',
    '护理部年度总结|病区月度例会|护士分层培训|科室工作计划|护理科研年报|教学工作总结|护理人才培养|优质护理服务|专科门诊建设|护理团队建设',
  ],
];
const colorNames = ['松石绿', '藏蓝金', '靛蓝', '紫藤', '深海蓝', '珊瑚', '竹青', '可可', '湖蓝', '暮雪灰'];
palettes.push(
  ['583C75', 'A482C6', 'FAF6FF'],
  ['123861', '20A0BD', 'F1F8FB'],
  ['853F4D', 'DF7D76', 'FFF8F5'],
  ['2A5141', '76A369', 'F5FAF1'],
  ['663D30', 'CD9254', 'FFFAF2'],
  ['12576C', '42AECA', 'F2F9FC'],
  ['384859', '7F93B3', 'F5F7FA'],
);
const deckTemplates = deckSeries.flatMap(([category, icon, titles, hints, topics], series) =>
  topics
    .split('|')
    .map((name, index) => ({
      name,
      category,
      icon,
      series,
      theme: (index + series * 3) % 10,
      id: `deck-${series}-${index}`,
      titles: titles.split('|'),
      hints: hints.split('|'),
    })),
);
// Mix categories on the first screen so that every audience is represented.
const topicOrder = (d) => Number(d.id.split('-').at(-1));
deckTemplates.sort((a, b) => topicOrder(a) - topicOrder(b));
const findDeck = (id) => deckTemplates.find((t) => t.id === id);
let category = '全部',
  templateQuery = '',
  shownDecks = 12;
function templateCards(items) {
  return `<div class="deckGrid">${items.map((x) => `<article class="deckTile card"><button class="deckOpen" ${act('chooseDeck', x.id)}>${slideHtml(makeDeck(x, x.name, false)[0], 0, 8, deckDesign(x))}<span class="deckInfo"><span class="grow"><strong>${x.name}</strong><small>${x.category}　·　8 页　·　含备注</small></span><strong class="price">${priceLabel()}</strong></span></button>${star(x.id, x.name)}</article>`).join('')}</div>`;
}
function galleryResults() {
  let matches = deckTemplates.filter(
    (x) =>
      (category === '全部' || category === x.category) &&
      [x.name, x.category, ...x.titles, colorNames[x.theme]].join(' ').includes(templateQuery.trim()),
  );
  return `<div class="between sectionTitle"><h2>${category}模板 <small>${matches.length} 套</small></h2>${goBtn('我的收藏', 'favorites', 'star', 'link')}</div>${matches.length ? templateCards(matches.slice(0, shownDecks)) : `<div class="card empty">没有匹配的主题。${btn('清除筛选', 'clearDeck', '', 'rotate-ccw', 'link')}</div>`}${matches.length > shownDecks ? `<div class="empty">${btn('再看 12 套', 'moreDeck', '', 'chevron-down')}</div>` : ''}`;
}
pages.gallery = () =>
  title(
    '医护 PPT 模板库',
    '120 套本机模板 · 统一标价 ' + priceLabel() + ' / 套 · 试用期间免费编辑与导出',
    primary('生成演示', 'startAI', '', 'sparkles'),
  ) +
  `<div class="between wrap deckFilter">${inp('deckSearch', templateQuery, '搜索主题、场景或配色', 'class="deckSearch" type="search"')}${p ? goBtn('返回项目 PPT', 'ppt', 'presentation', 'link') : ''}</div><div class="pillset deckFilter">${['全部', ...deckSeries.map((x) => x[0])].map((k) => btn(k, 'category', k, '', 'chip ' + (category === k ? 'active' : ''))).join('')}</div><div id="deckResults">${galleryResults()}</div>`;
inputs.deckSearch = (q) => {
  templateQuery = q;
  shownDecks = 12;
  $('deckResults').innerHTML = galleryResults();
  icons();
};
actions.category = (k) => {
  category = k;
  shownDecks = 12;
  render();
};
actions.clearDeck = () => {
  templateQuery = '';
  actions.category('全部');
};
actions.moreDeck = () => {
  shownDecks += 12;
  render();
};
actions.openGallery = () => {
  if (page === 'ppt') saveSlide();
  go('gallery');
};
// Three distinct prompts per page keep the eight-slide decks usable without invented case details.
const slidePrompts = [
  [
    '本次查房聚焦「@」|哪些变化值得团队优先讨论？|复评时，怎样判断护理目标是否达成？',
    '首次评估时的主要诉求和观察记录|情况发生变化时的观察与沟通|最近一次复评及尚未确认的信息',
    '患者自述与照护需求|客观观察与评估工具|记录缺口及核实方式',
    '首要问题对患者有何影响？|哪些记录支持当前判断？|还有哪些因素可能解释现象？',
    '可引用的院内规范及版本|规范适用范围与个案差异|已实施措施和协作记录',
    '核对目标与复评结果|讨论偏差和解释|明确跟进人和复评时间',
  ],
  [
    '「@」有哪些值得分享的经验？|个案选择与教学价值|使用许可与隐私处理',
    '就诊与照护背景|本人和照护者的优先诉求|可获得的支持及限制',
    '最初的判断与依据|改变判断的新信息|团队达成的共识',
    '从记录还原护理过程|梳理各岗位的协作节点|核对执行偏差和调整理由',
    '患者报告的体验变化|可核实指标的前后对照|未能获得的随访资料',
    '个案中的可借鉴经验|适用范围与局限|需要进一步研究的问题',
  ],
  [
    '为什么研究「@」？|问题出现在哪些护理场景？|哪些观察结果可以用于评价？',
    '现有研究覆盖了哪些人群？|哪些结论存在分歧？|本研究拟补足哪一项证据？',
    '研究对象与场景|干预或暴露与对照条件|主要结局和测量时点',
    '研究设计与选择理由|入选标准与招募方式|样本量参数及来源',
    '主要结局与计量单位|统计方法与适用条件|缺失数据和敏感性分析',
    '伦理申请与知情同意|资料保存与访问权限|研究阶段与交付时间',
  ],
  [
    '「@」要回答什么问题？|问题的实际意义|研究边界与预设目标',
    '研究设计和时间范围|观察资料的来源与收集|测量工具和质量控制',
    '符合标准的筛查对象|排除原因与失访情况|进入各项分析的样本',
    '主要效应与原始单位|区间估计与不确定性|与既往研究的异同',
    '可能的选择偏倚|测量误差及混杂影响|结论的适用条件',
    '样本量依据充分吗？|如何处理混杂因素？|如何复现主要分析？',
  ],
  [
    '本次精读关注「@」|题名、出处与发表时间|与本院问题的关联',
    '作者提出的问题|研究对象与比较条件|主要结局和评价时点',
    '对象选择是否存在偏倚？|测量方法是否一致？|如何处理混杂因素？',
    '定位原文图表与页码|核对分母、单位与区间|比较作者解释与实际结果',
    '研究人群与本院的差异|人员和资源要求|仍需验证的条件',
    '哪些结论可以直接回查？|哪些假设尚未经验证？|下一篇文献要找什么？',
  ],
  [
    '改进主题「@」|选择依据和活动范围|团队分工与阶段目标',
    '基线期间与取样方式|指标定义与分子、分母|数据来源与核对记录',
    '归纳高频原因|查验证据与因果关系|确定优先改进项',
    '每项原因对应的措施|责任岗位与可用资源|实施期限和检查节点',
    '改进前后的同口径比较|同期环境变化|新增负担和平衡指标',
    '可固定的流程|复查周期与负责人|下一轮待解决问题',
  ],
  [
    '今天一起聊聊「@」|哪些日常情境最让您困惑？|听完后希望能说清哪件事？',
    '大家最常遇到的问题|哪些说法容易引起误会？|怎样找到可靠的答复？',
    '用一句话讲清要点|说明信息适用的情境|标明资料出处与日期',
    '描述一个熟悉的情境|提出需要判断的问题|请听众分享考虑的依据',
    '请用自己的话复述要点|哪些地方还不清楚？|一起核对原始资料',
    '机构核准的咨询渠道|可查阅的公开资料|资料更新与审核日期',
  ],
  [
    '本次课程聚焦「@」|学员应能独立说明哪些要点？|用哪项练习检查掌握程度？',
    '提出匿名情境|邀请学员说出初步判断|记录不同意见和理由',
    '教材中的关键概念|容易混淆的情境|核对理解的小问题',
    '分组与角色安排|明确练习任务和限时|记录需要反馈的环节',
    '明确评价标准|观察并记录学习表现|提供可执行的反馈',
    '复习指定材料|完成独立练习|约定提交与复盘时间',
  ],
  [
    '「@」的职责范围|岗位对团队的价值|现有经验与岗位的联系',
    '专业经历与承担职责|持续学习与取得的证明|能力提升方向',
    '代表性工作与目标|个人贡献和协作分工|成果记录与证明材料',
    '带教活动与反馈|跨岗位协作实例|可复用的团队经验',
    '拟解决的实际问题|阶段性行动计划|可核查的验收标准',
    '近期工作重点|向团队反馈进展的安排|希望获得的建议',
  ],
  [
    '「@」的学习目标|科室目前的学习需求|预期带回的成果',
    '阶段安排与轮转模块|观察记录与学习任务|阶段考核与经验整理',
    '值得分享的观察|已授权的学习材料|仍需核实的细节',
    '人员与设备条件|流程衔接和工作负担|适用于本院的前提',
    '建议试点范围|需协调的资源与审批|效果观察计划',
    '评价指标与口径|复盘时间与负责人|下一阶段学习任务',
  ],
  [
    '本次复盘关注「@」|覆盖的时间与业务范围|需要团队回答的问题',
    '已确认的事实|关键节点的证据|尚未核实的环节',
    '已记录的实际影响|潜在风险和暴露范围|需要补充的观察',
    '岗位之间的信息传递|流程与制度执行情况|环境与资源限制',
    '拟改进的流程|责任岗位和完成时限|资源与协作需求',
    '定期追踪指标|复盘周期和记录方式|反馈渠道与跟进行动',
  ],
  [
    '「@」的汇报范围|本期需要达成的目标|评价口径与资料来源',
    '关键工作与完成进度|对照原计划检查差距|影响进度的因素',
    '重点任务与实施方法|团队贡献与协作|可核对的成果和证据',
    '岗位分工和人员安排|培训与支持需求|资源使用和调整计划',
    '现有流程的不足|暂未解决的需求|优先改进的理由',
    '行动项与责任人|中期检查节点|预期交付与验收方式',
  ],
];

function makeDeck(t, topic, projectData) {
  const notes = t.hints.map(
    (hint, i) => `${t.titles[i]} · ${hint}。结合「${topic}」说明依据和待核对的部分。`,
  );
  let body = slidePrompts[t.series].map((row) =>
    row
      .split('|')
      .join('\n')
      .replace('@', () => topic),
  );
  if (t.id === 'deck-0-0' && topic === t.name) {
    body[0] =
      '老年患者跌倒风险在哪些时段发生变化？\n对照活动和交班记录，找出评估空白。\n约定复评时间，明确由谁记录变化。';
    body[2] = '患者对活动能力的自我描述\n活动时的观察记录与风险评估结果\n两者有何差异，哪些信息需要复核？';
  }
  if (projectData) {
    if (t.series === 2) {
      body[1] = evidence();
      body[2] = brief();
    }
    if (t.series === 3) body[3] = resultSummary();
    if (t.series === 4) body[0] = evidence();
    if (t.series === 5)
      [0, 2, 4, 5, 7, 8].forEach((j, i) => {
        if (p.qc?.[j]) body[i] = p.qc[j];
      });
  }
  return [
    {
      t: topic,
      b: `${t.category}　/　${projectData ? p.dept : '护理团队'}\n${today()}`,
      n: `由${t.name}模板创建。请说明汇报目的和听众。`,
    },
    ...t.titles.map((title, i) => ({ t: title, b: body[i], n: notes[i] })),
    {
      t: '资料来源与讨论',
      b: projectData ? refs() : '资料出处、版本和原文页码\n本次汇报的局限与待核实事项\n交流与提问',
      n: '逐项核对引用和使用许可，再邀请听众提问。',
    },
  ];
}
function outlineHtml(slides) {
  return slides
    .map(
      ({ t, b }, i) =>
        `<div class="outlineRow"><strong>${i + 1}　${esc(t)}</strong><small>${esc(b)}</small></div>`,
    )
    .join('');
}
function deckTarget() {
  return p
    ? field(
        '保存位置',
        sel(
          'deckTarget',
          [
            ['new', '另建项目，保留当前文稿'],
            ['active', '当前项目 · ' + p.topic],
          ],
          'new',
        ),
      )
    : '';
}
changes.deckTarget = (k) => {
  if (k === 'active') $('deckTopic').value = p.topic;
};
actions.chooseDeck = (id) => {
  const t = findDeck(id);
  templatePage = 0;
  modal(
    t.name + ' · ' + t.category,
    `<div class="deckBrowserLayout"><div id="slideBrowser">${slideBrowser(t)}</div><div class="stack"><div class="between">${tag('8 页 · ' + colorNames[t.theme], 'green')}<strong class="price">${priceLabel()} / 套</strong></div>${deckTarget()}${field('演示主题', inp('deckTopic', t.name))}${primary('使用此模板', 'useDeck', id, 'presentation')}${btn('用 AI 改写', 'aiForDeck', id, 'sparkles')}${note('试用期间可直接编辑、导出。点击缩略图或按左右键预览。配图为 AI 创作示意。')}</div></div>`,
  );
};
function applyDeck(slides, t, topic, active) {
  const install = () => {
    let x = active || project({ topic, role: S.role, task: 4, purpose: t.category });
    if (!active) S.projects.push(x);
    x.slides = slides;
    Object.assign(x, deckDesign(t));
    x.deckName = t.name;
    slideNo = 0;
    activate(x, 'ppt');
  };
  if (active?.slides?.length)
    return ask(
      '替换当前演示文稿',
      note(
        '这会替换「' +
          active.topic +
          '」已保存的 ' +
          active.slides.length +
          ' 页幻灯片和讲者备注。请先导出需要保留的文稿。',
        true,
      ),
      '确认替换',
      install,
      true,
    );
  install();
}
function deckTopicValue() {
  let topic = validate(val('deckTopic'));
  if (!topic || topic.length > 120) throw Error('请填写 1 至 120 字的演示主题');
  return topic;
}
actions.useDeck = (id) => {
  let t = findDeck(id),
    topic = deckTopicValue(),
    active = val('deckTarget') === 'active' ? p : null;
  applyDeck(makeDeck(t, topic, active), t, topic, active);
};
actions.aiForDeck = (id) => openComposer(id, deckTopicValue(), val('deckTarget'));
actions.startAI = () => {
  if (page === 'ppt') saveSlide();
  openComposer('deck-2-0', p?.topic || '', p ? 'active' : 'new');
};
function openComposer(id, topic, target) {
  let t = findDeck(id);
  modal(
    '生成医护演示',
    deckTarget() +
      field('演示主题', inp('deckTopic', topic, '例如，老年患者出院准备')) +
      field(
        '应用场景',
        sel(
          'deckStyle',
          deckSeries.map(([category], i) => [i, category]),
          t.series,
        ),
      ) +
      field(
        '可选大纲 · 每行一个标题，可用竖线分隔正文',
        area(
          'userOutline',
          '',
          '现状与挑战 | 填写已核实的基线资料\n研究问题 | 写明观察对象与评价指标',
          5,
          'maxlength="8500"',
        ),
      ) +
      note('不填大纲时，本机按场景生成八页结构。输入大纲时，逐行生成幻灯片并附上封面。') +
      (!S.url || !S.model
        ? `<small>需要 AI 扩写时，请在设置中连接模型。请勿输入患者身份信息。</small>`
        : ''),
    btn('本机生成', 'composeLocal', id, 'presentation') +
      (S.url && S.model
        ? primary('AI 扩写大纲', 'composeAI', id, 'sparkles')
        : goBtn('配置 AI 模型', 'settings', 'settings-2', 'soft')),
  );
  if ($('deckTarget')) $('deckTarget').value = target;
}
function buildParams(id) {
  let topic = deckTopicValue(),
    active = val('deckTarget') === 'active' ? p : null,
    series = +val('deckStyle'),
    t = findDeck(id);
  if (t.series !== series) t = findDeck('deck-' + series + '-0');
  return { topic, active, t, raw: validate(val('userOutline')) };
}
function fromOutline({ topic, active, t, raw }) {
  let slides = makeDeck(t, topic, active);
  if (!raw) return slides;
  let rows = raw.split(/\r?\n/).filter((x) => x.trim());
  if (rows.length > 60) throw Error('单次最多 60 行大纲');
  return [
    slides[0],
    ...rows.map((line, i) => {
      let [head, ...body] = line.split(/[|｜]/);
      if (!head.trim() || head.length > 120) throw Error(`请核对第 ${i + 1} 行标题，最多 120 字`);
      return {
        t: head.trim(),
        b: body.join('\n').trim() || '请补充本页内容。',
        n: t.hints[i % t.hints.length],
      };
    }),
  ];
}
function reviewDeck(slides, { t, topic, active }, ai = false) {
  ask(
    '预览生成结果 · ' + slides.length + ' 页',
    note(
      (ai ? 'AI 生成内容须逐项核实。' : '本机生成，可在下一步修改正文与备注。') +
        (active ? '保存到当前项目。' : '将新建一个独立项目。'),
    ) + outlineHtml(slides),
    '使用并编辑',
    () => applyDeck(slides, t, topic, active),
  );
}
actions.composeLocal = (id) => {
  let data = buildParams(id);
  reviewDeck(fromOutline(data), data);
};
function readModelDeck(text) {
  let arr;
  try {
    arr = JSON.parse(
      text
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, ''),
    );
  } catch {}
  if (
    !Array.isArray(arr) ||
    arr.length < 2 ||
    arr.length > 20 ||
    arr.some(
      (s) =>
        !s ||
        typeof s.t !== 'string' ||
        !s.t.trim() ||
        s.t.length > 120 ||
        typeof s.b !== 'string' ||
        s.b.length > 3200 ||
        typeof s.n !== 'string' ||
        s.n.length > 1600,
    )
  )
    throw Error('模型未返回可用大纲。项目未变更，请重试或使用本机生成。');
  return arr.map(({ t, b, n }) => ({ t: validate(t), b: validate(b), n: validate(n) }));
}
actions.composeAI = (id) => {
  const data = buildParams(id),
    { topic, t, raw } = data,
    url = S.url,
    model = S.model;
  if (!url || !model) throw Error('请先连接模型');
  const text = validate(
    `请围绕「${topic}」编写一份${t.category}的中文汇报，含封面共 8 页。可参考结构：${t.titles.join('、')}。不编造病例、数据、文献或结论，未提供的事实写“待核实”。仅返回纯文本 JSON 数组，每项形如 {"t":"标题","b":"正文","n":"讲者备注"}。\n用户提供的大纲或材料：\n${raw || '暂无'}`,
  );
  ask(
    '确认发送给模型',
    note(`目标为 ${url} · ${model}。请核对以下文本，外部服务可能计费。`, true) +
      area('deckPrompt', text, '', 10, 'readonly'),
    '确认发送',
    async () => {
      let origin = page,
        at = p;
      toast('正在生成演示大纲…');
      let slides = readModelDeck(await host('ask', { url, model, text }));
      if (p !== at || page !== origin || $('modal').open) {
        toast('工作区已切换，已放弃写入生成结果。');
        return;
      }
      reviewDeck(slides, data, true);
    },
  );
};
