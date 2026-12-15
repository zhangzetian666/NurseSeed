const marking = '护研智核 · AI 辅助生成 · 请人工复核';
function sendBlob(name, blob) {
  return new Promise((resolve, reject) => {
    let r = new FileReader();
    r.onload = async () => {
      try {
        let ok = await host('export', {
          name: name.replace(/[\\/:*?"<>|]/g, '_'),
          data: r.result.split(',')[1],
        });
        if (ok) {
          toast('文件已导出');
          persist('导出 ' + name.slice(-5));
        }
        resolve(ok);
      } catch (e) {
        reject(e);
      }
    };
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
const saveText = (name, text) => sendBlob(name, new Blob([text], { type: 'text/plain;charset=utf-8' }));
function csvText(rows) {
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((x) => {
            let s = String(x ?? '');
            if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
            return '"' + s.replace(/"/g, '""') + '"';
          })
          .join(','),
      )
      .join('\r\n')
  );
}
const csv = (name, rows) => saveText(name + '.csv', csvText(rows));
async function docFile(title, text) {
  if (window.nurseWeb) await window.nurseWeb.archive();
  const zip = new JSZip(),
    x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    o = 'http://schemas.openxmlformats.org/',
    safe = (s) => esc(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  zip.file(
    '[Content_Types].xml',
    x +
      `<Types xmlns="${o}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
  );
  zip.file(
    '_rels/.rels',
    x +
      `<Relationships xmlns="${o}package/2006/relationships"><Relationship Id="rId1" Type="${o}officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${o}package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
  );
  zip.file(
    'docProps/core.xml',
    x +
      `<cp:coreProperties xmlns:cp="${o}package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>NurseSeed</dc:creator><dc:title>${safe(title)}</dc:title><dc:description>${marking}</dc:description><cp:keywords>AIGC,NurseSeed</cp:keywords></cp:coreProperties>`,
  );
  const relationships = [];
  function para(s, size, color, bold) {
    const run = (value, link) =>
      `<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="微软雅黑"/>${bold ? '<w:b/>' : ''}<w:color w:val="${link ? '087D72' : color}"/><w:sz w:val="${size}"/>${link ? '<w:u w:val="single"/>' : ''}</w:rPr><w:t xml:space="preserve">${safe(value)}</w:t></w:r>`;
    const parts = s.split(
      /(https:\/\/(?:doi\.org|pubmed\.ncbi\.nlm\.nih\.gov|pmc\.ncbi\.nlm\.nih\.gov|europepmc\.org|openalex\.org|journals\.plos\.org|www\.cdc\.gov|(?:www|kns)\.cnki\.net|(?:www|qikan)\.cqvip\.com|(?:www|rs)\.yiigle\.com|(?:www|s|d)\.wanfangdata\.com\.cn)\/[^\s<>"'。，；]+)/gi,
    );
    const content = parts
      .map((value, i) => {
        if (i % 2 === 0) return run(value);
        const id = 'ref' + (relationships.length + 1);
        relationships.push(
          `<Relationship Id="${id}" Type="${o}officeDocument/2006/relationships/hyperlink" Target="${safe(value)}" TargetMode="External"/>`,
        );
        return `<w:hyperlink r:id="${id}">${run(value, true)}</w:hyperlink>`;
      })
      .join('');
    return `<w:p><w:pPr><w:spacing w:before="${bold ? 160 : 0}" w:after="100" w:line="380" w:lineRule="auto"/></w:pPr>${content}</w:p>`;
  }
  zip.file(
    'word/document.xml',
    x +
      `<w:document xmlns:w="${o}wordprocessingml/2006/main" xmlns:r="${o}officeDocument/2006/relationships"><w:body>${
        para(title, 36, '123F48', true) +
        para(marking + '　' + today(), 19, '5F7C85') +
        text
          .split(/\r?\n/)
          .map((s) =>
            /^#{1,3} |^[一二三四五六七八九十]+[、　]/.test(s)
              ? para(s.replace(/^#+ /, ''), 28, '00786F', true)
              : para(s, 23, '203647'),
          )
          .join('')
      }<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:bottom="1200" w:left="1350" w:right="1350" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  );
  if (relationships.length)
    zip.file(
      'word/_rels/document.xml.rels',
      x + `<Relationships xmlns="${o}package/2006/relationships">${relationships.join('')}</Relationships>`,
    );
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
const word = async (name, text) => sendBlob(name.slice(0, 70) + '.docx', await docFile(name, text));
async function pdf(name, body) {
  $('print').innerHTML = `<h2>${esc(name)}</h2><small>${marking}　${today()}</small>${body}`;
  try {
    if (window.NurseSeedAndroid || window.nurseWeb) toast('请在系统打印界面选择「另存为 PDF」');
    if (await host('pdf', { name: name + '.pdf' })) toast('PDF 已保存');
  } finally {
    $('print').innerHTML = '';
  }
}
function pngDpi(bytes) {
  let data = new Uint8Array(21),
    dv = new DataView(data.buffer);
  dv.setUint32(0, 9);
  data.set([112, 72, 89, 115], 4);
  dv.setUint32(8, 11811);
  dv.setUint32(12, 11811);
  data[16] = 1;
  let crc = 0xffffffff;
  for (let v of data.slice(4, 17)) {
    crc ^= v;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  dv.setUint32(17, ~crc);
  let parts = [bytes.slice(0, 33), data],
    i = 33;
  while (i < bytes.length) {
    let size = new DataView(bytes.buffer).getUint32(i) + 12;
    if (String.fromCharCode(...bytes.slice(i + 4, i + 8)) !== 'pHYs') parts.push(bytes.slice(i, i + size));
    i += size;
  }
  return new Blob(parts, { type: 'image/png' });
}
async function raster(svg) {
  let image = new Image(),
    url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    image.src = url;
    await image.decode();
    let canvas = document.createElement('canvas');
    let f = Math.min(3, 6000 / Math.max(image.width, image.height));
    canvas.width = image.width * f;
    canvas.height = image.height * f;
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    let blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return pngDpi(new Uint8Array(await blob.arrayBuffer()));
  } finally {
    URL.revokeObjectURL(url);
  }
}
actions.chart = async (v) => {
  let [k, form] = v.split('|'),
    svg = $('chart-' + k).querySelector('svg').outerHTML,
    name = k === 'stats' ? '统计图' : qcTab === 1 ? '甘特图' : '柏拉图';
  if (form === 'PDF') return pdf(name, svg);
  if (form === 'SVG') return saveText(name + '.svg', svg);
  return sendBlob(name + '.png', await raster(svg));
};
const brief = () =>
  p.pico.length
    ? p.pico.map((s, i) => `${picoFields[i]}　${s}`).join('\n')
    : '待明确对象、干预或暴露、比较、结局与观察时间。';
// The same record numbers are used in the evidence paragraphs and bibliography.
// Keep presentation summaries short. The editor also includes source links and search history.
function draftRecords() {
  // Leave room for the other sections of the 80,000-character editor. Include
  // as many complete references as fit without separating them from their notes.
  const rows = [];
  let room = 60000;
  for (const x of included()) {
    const urls =
      typeof paperLinks === 'function'
        ? paperLinks(x)
            .map((link) => link.url)
            .join('')
        : '';
    room -=
      citation(x, p.style).length +
      x.title.length +
      urls.length +
      Math.min(950, paperNote(x).length) +
      summaryExtract(x).length +
      240;
    if (room < 0 && rows.length) break;
    rows.push(x);
  }
  return rows;
}
function refs(links = false) {
  const all = included(),
    records = links ? draftRecords() : all;
  if (!all.length)
    return '尚无人工纳入的文献。待筛选题录尚未作为本稿依据，回源核对后可在“文献与证据”纳入并更新文稿。';
  const lines = records.map((x, i) => {
    const urls =
      links && typeof paperLinks === 'function'
        ? paperLinks(x).map(({ label, url }) => label + '　' + url)
        : [];
    return [`[${i + 1}] ${citation(x, p.style)}　（${x.verified || '待核验'}）`, ...urls].join('\n');
  });
  if (records.length < all.length)
    lines.push(
      `本稿节选前 ${records.length} 条。全部 ${all.length} 条纳入记录见项目证据表，不能将节选视为完整综述。`,
    );
  return lines.join('\n');
}
function draftExcerpt(text, limit) {
  const value = String(text || '').trim();
  if (sensitive(value)) return '材料中可能包含个人信息，已略去，请脱敏后核对。';
  return value.length <= limit ? value : value.slice(0, limit) + '…（节选）';
}
function paperNote(x) {
  if (!x.fields?.some(Boolean)) return x.fields?.length ? '' : x.notes || '';
  return x.fields
    .map((value, i) => value && extractKeys[i] + '　' + value)
    .filter(Boolean)
    .join('\n');
}
function summaryExtract(x) {
  const raw = String(x.summary || x.abstract || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return '';
  // Select source sentences, preserving negation and original units. Never infer an outcome from a title.
  const sentences = raw.split(/(?<=[。！？])|(?<=[.!?])\s+(?=[A-Z])/u).filter(Boolean);
  const method = sentences.find((s) => /方法|设计|纳入|methods?\b|design\b|participants?\b/i.test(s));
  const result = sentences.find((s) => /结果|结论|差异|置信区间|\bresults?\b|\bconclusions?\b|95% CI/i.test(s));
  return draftExcerpt([...new Set([method || sentences[0], result].filter(Boolean))].join(' '), 520);
}
function evidence(expanded = false) {
  const records = expanded ? draftRecords() : included();
  if (!records.length)
    return `目前还没有可以引用的纳入记录。围绕“${p.topic}”的比较方向属于拟研究的问题，不能据此判断效果或声称没有相关研究。`;
  return records
    .map((x, i) => {
      const note = paperNote(x),
        summary = summaryExtract(x);
      const title = `[${i + 1}] ${x.title}`;
      if (/retract|correction|erratum|撤稿|勘误/i.test([x.kind, x.title].join(' ')))
        return title + '\n题录含撤稿或更正提示，暂不提取结论，须核查出版方说明。';
      if (!note && !summary) return title + '\n当前只有题录，未获得可解释研究结果的摘要或全文笔记。';
      if (!expanded) return title + '\n' + draftExcerpt(note || summary, 180);
      return [
        title,
        note && '项目笔记　' + draftExcerpt(note, 950),
        summary && '摘要原句节选　' + summary,
        !note && '当前仅依据摘要定位内容，研究设计、效应值与原文页码尚未独立核实。',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join(expanded ? '\n\n' : '\n');
}
const resultSummary = () => p.analysis || '待完成数据核查和分析，尚无可报告的结果。';
function questionText() {
  const [who, exposure, compare, outcome] = p.pico;
  if (who && exposure && compare && outcome)
    return `在${who}中，“${exposure}”与“${compare}”相比，${outcome}有何差异？`;
  return `在${p.dept}的护理工作中，哪些人群或工作环节涉及“${p.topic}”？不同研究如何定义并测量这一问题，哪些结果可以在相似条件下比较？`;
}
function topicDesign() {
  if (typeof buddyItems === 'undefined') return '';
  const topic = normalize(p.topic);
  const sameDept = buddyItems.find(
    (item) => item.category === '选题库' && item.title.split(' · ')[0] === p.dept,
  );
  const rows =
    sameDept?.lines.slice(0, 10).map((line) => {
      const [title, ...body] = line.split('\n');
      return { title: title.replace(/^\d+[.、]\s*/, ''), body: body.join('\n') };
    }) || [];
  const match =
    rows.find((r) => topic === normalize(r.title)) ||
    rows.find((r) => topic.includes(normalize(r.title))) ||
    rows.find((r) => /跌倒/.test(topic) && /跌倒/.test(r.title));
  return match?.body
    ? `设计思路参考《${match.title}》　${match.body}\n该思路来自本地教学选题库，尚未在项目中实施，不作为文献或研究结果。`
    : '';
}
function searchText() {
  const [cn, en] = strategy(p.topic);
  const log = (p.searches || []).slice(0, 6).map((line) => draftExcerpt(line, 350));
  const n = included().length,
    excluded = p.papers.filter((x) => x.status === '排除').length;
  return [
    `拟定检索方案　中文主题组合“${cn}”。PubMed 起始检索式为 ${en}。以上为拟用表达式，需核对主题词及同义词后再运行。`,
    `筛选范围限定为能够说明“${p.topic}”的研究场景、研究对象或测量方式的报告。先按 DOI、PMID 和题名核对重复题录，再阅读原文，识别同一研究的多篇报告，单独记录排除理由。`,
    `当前项目保存 ${p.papers.length} 条题录，人工纳入 ${n} 条、排除 ${excluded} 条、待筛选 ${p.papers.length - n - excluded} 条。这里统计的是项目题录，不能当作数据库命中数或独立研究数。`,
    log.length
      ? '最近的检索和导入记录\n' + log.join('\n')
      : '项目中没有留存实际检索日志，检索日期、时间范围及数据库覆盖程度尚待确认。',
  ].join('\n');
}
function paperDraft(review) {
  const [, design, method] = candidates(p)[p.chosen];
  const subject = p.pico[0] || p.dept + '相关人群';
  const outcome = p.pico[3] || p.topic + '相关结局';
  const scope = review || p.chosen === 0;
  const text = [
    '# ' + (review ? p.topic + '的护理研究进展' : chosen()),
    p.demo && '教学模拟项目，以下材料用于演练，不能作为个人研究成果。',
    '一、背景与研究问题',
    `本稿从${p.dept}的“${p.topic}”出发，关注${subject}。项目用途为${p.purpose}。如果不同资料采用的人群范围、观察起点或计算单位不同，即使都写作“${outcome}”，结果也未必可直接比较。`,
    questionText(),
    p.pico.some(Boolean) && brief(),
    p.limit && '项目限制　' + p.limit,
    '二、检索与筛选',
    searchText(),
    scope ? '三、证据整理方法' : '三、拟议研究方法',
    scope
      ? `拟按研究设计和护理场景建立证据矩阵，对每篇研究分别记录对象、比较条件、${outcome}的定义、观察时点和偏倚来源。相同队列的多次报告按研究关联。结局定义不一致时保留原单位，分组叙述。`
      : `本项目拟采用${design}。${method}将“${outcome}”作为主要观察内容，分别登记符合条件、完成测量及缺失的数量与原因，区分未观察、未记录和确无事件。`,
    !scope &&
      (p.chosen === 2
        ? '基线期与实施期采用相同纳入标准和分母口径，按时间顺序呈现变化。同时检查人员配置、记录频次与同期项目，另行记录新增操作负担。'
        : '按实际采集时点区分暴露与结局，比较各组的基础差异。分析前界定可能的混杂因素，报告效应估计和不确定性。同期测量的关联不能证明因果方向。'),
    topicDesign(),
    !scope &&
      (p.size
        ? `样本量初估　${p.size.result}\n估算依据　${p.size.basis || '尚未提供参数来源'}。这是设计阶段的估算，不是实际纳入人数。`
        : '当前没有可核实的样本量计算依据。拟结合主要结局、预期差异、变异程度及可取得的观察数量判断设计可行性。'),
    !scope &&
      '涉及个体资料的采集和使用须先确认授权、伦理审查与退出安排。此稿未将计划中的程序写作已经完成的审批。',
    '四、纳入文献与证据要点',
    evidence(true),
    '五、结果与解释边界',
    scope &&
      `当前纳入的题录中，${included().filter((x) => x.summary || x.abstract).length} 条含摘要，${included().filter((x) => paperNote(x)).length} 条含项目笔记。摘要与笔记可能来自同一条记录，不能重复计作独立证据。`,
    p.analysis
      ? '项目另存的统计摘要（来源与适用性须单独核对）\n' + p.analysis
      : !scope &&
        '尚未保存项目统计摘要。本稿未报告实际样本数、组间差异或显著性，不能用样本量初估、预期方向或其他论文的结果替代本项目数据。',
    `判断“${p.topic}”能否推广到${p.dept}时，需要逐项对照研究对象、实施条件和随访时长。仅有题名匹配或摘要片段，无法确认全文质量，也不能据此直接提出临床建议。`,
    '六、参考记录',
    refs(true),
  ];
  return text.filter(Boolean).join('\n\n');
}
const kits = [
  [
    '职称晋升',
    '晋升材料包',
    'award',
    '申报地区、年度与层级|政策原文出处及条款|任职、学历与工作证明|继续教育学时与证明|代表作、本人贡献与署名|课题、专利与新技术证明|质量改进与科普成果|答辩与审核时间',
    '请对照本年度当地及院内正式文件逐条填写，不预设晋升资格。',
  ],
  [
    '专科进修',
    '专科护士进修计划',
    'graduation-cap',
    '专科方向与能力基线|第 1 周 · 熟悉制度与评估工具|第 2 周 · 跟岗学习记录|第 3 周 · 在授权带教下实践|第 4 周 · 复盘与考核|回科转化方案与指标',
    '进修安排为四周示例，按培训基地要求调整。',
  ],
  [
    '个案报告',
    '个案与疑难病例讨论',
    'clipboard-list',
    '去标识化与使用同意|主要问题及时间线|评估资料与依据|照护目标与干预记录|随访及实际结局|疑难点与替代解释|患者视角与反思',
    '仅填写经授权的脱敏摘要。罕见特征组合也可能识别个人。',
  ],
  [
    '课题立项',
    '科研项目申请书',
    'file-check-2',
    '立项依据及对应文献编号|关键科学问题与假设|研究目标与创新点|技术路线与里程碑|人员分工和质量控制|预算项目、单价、数量及依据|伦理风险与退出机制|预期成果',
    '核查每个论点的依据与预算来源，按申报单位表格调整。',
  ],
  [
    '伦理材料',
    '伦理申请与知情说明',
    'shield-check',
    '研究目的与流程|受邀对象与自愿参加|可能风险、负担和应对|预期益处与替代选择|撤回方式与后续处理|数据访问、保存期限和销毁|研究联系人与机构投诉渠道|审查材料版本和日期',
    '本草稿须经机构审查，不能代替获批的知情同意文件。',
  ],
  [
    '投稿与回复',
    '投稿信与审稿回复',
    'send',
    '拟投期刊、范围和作者指南网址|研究问题及适配理由|文章贡献与局限|作者确认、伦理和利益冲突|审稿意见原文|逐条回复及证据|修改前后内容与页码',
    '尊敬的编辑老师，谨提交本研究供审阅。请核对稿件类型、作者声明及附件后再发送。',
  ],
  [
    '新技术新项目',
    '院内新项目申请',
    'layers',
    '临床需求和现有方案|技术差异与证据依据|准入条件及人员培训|试点计划与适用边界|风险、停止条件与应急安排|成本、效益及评价指标|审批与备案节点',
    '按院内技术准入流程逐项核实后再试点。',
  ],
  [
    '专利申报',
    '专利检索与技术交底',
    'lightbulb',
    '技术问题与使用场景|检索词、检索库与日期|相近专利公开号及差异|结构、附图与实现方式|必要技术特征与权利要求草案|发明人贡献与权属|申请、缴费和维护日期',
    '仅作交底整理，请专利代理师复核查新范围和权利要求。',
  ],
  [
    '著作权',
    '作品与软件登记',
    'copyright',
    '作品类型与版本|创作完成时间及证明|作者与权利归属|第三方素材、许可范围与期限|源程序与文档目录|署名授权和提交跟踪',
    '对照登记机构最新要求核实。缺少授权的内容不要发布。',
  ],
  [
    '护理操作',
    '操作 SOP 与分镜',
    'clapperboard',
    '已批准 SOP 名称、版本和来源|适用范围与演示者资格|镜头 1 · 开场时长与字幕|镜头 2 · 各操作步骤、时长和核查点|镜头 3 · 错误示例与纠正依据|镜头 4 · 总结、时长与字幕|隐私、版权与专业复核',
    '仅依据机构批准的现行规程制作，演示优先使用模拟场景。',
  ],
  [
    '健康科普',
    '科普图文与短视频脚本',
    'megaphone',
    '目标读者与核心疑问|0–5 秒 · 生活场景与标题|5–20 秒 · 一句话解释与示意图|20–45 秒 · 可核实要点与字幕|45–60 秒 · 适用边界与求助渠道|参考来源、授权与复核人',
    '你是否也遇到过这个问题？先了解它与日常照护的联系，再把自己的疑问带给专业人员。',
  ],
  [
    '培训微课',
    '护理带教讲义',
    'book-open-check',
    '学员起点和学习目标|课堂情境|知识点与参考来源|示范与练习|考核题、答案和解析|导师反馈与补救安排',
    '用一则匿名情境引出问题，先请学员判断，再解释依据。',
  ],
];
let kitIndex = 0,
  docIndex = 0;
pages.tools = () =>
  title('成果工具箱', '从同一课题复用已保存的问题、证据和统计摘要。', goBtn('品管圈', 'qc', 'chart-column')) +
  `<div class="trio">${kits.map(([s, k, i, fields], n) => `<button class="task" ${act('kit', n)}>${badge(i, n)}<span class="corner">${icon('arrow-up-right')}</span><h3>${s}</h3><span class="muted">${k} · ${fields.split('|').length} 项</span></button>`).join('')}</div>`;
actions.kit = (n) => {
  kitIndex = +n;
  go('kit');
};
const docKey = () => (page === 'kit' ? 'k' + kitIndex : ['paper', 'review'][docIndex]),
  docName = () => (page === 'kit' ? kits[kitIndex][1] : ['论文初稿', '综述初稿'][docIndex]);

// Each field starts with wording based on this project. The separate worked example
// below never enters p.docs, its version history or a project export.
function kitParagraphs() {
  const t = '“' + p.topic + '”',
    group = p.pico[0] || p.dept + '涉及的服务对象',
    goal = p.pico[3] || p.topic + '的评价指标',
    q = questionText();
  const sources = included().length
    ? `项目已纳入 ${included().length} 条题录，出处见文末参考记录。引用前还需逐条核实原文、适用范围和授权。`
    : '项目尚未纳入可引用的文献，目前仅形成工作设想，未作有效性判断。';
  const design = candidates(p)[p.chosen];
  return [
    [
      `本材料围绕${p.dept}的${t}整理工作线索。申报区域、年度和层级尚未在项目中确认，不能由科室或岗位名称推定。`,
      '政策核对将发布单位、正式文件、适用范围与条款依据分别登记。项目中的学术文献不能代替本轮申报通知。',
      `经历材料按任职时间、实际岗位、参与${t}的职责和证明来源组织。同一时期的轮转与正式任职分列，避免重复计算。`,
      '继续教育材料按课程名称与认可平台核对。课程资料、签到记录与学时证明分别保存，同一课程重复出现时只登记一次。',
      `拟用${t}呈现本人在问题识别、资料整理或结果复核中的具体工作。个人贡献以署名页、工作记录和版本差异为据。`,
      '课题、专利与技术项目分别对应立项、受理、授权或验收等不同状态。本稿没有把选题设想列为已经获得的成果。',
      `质量改进部分拟围绕${goal}说明基线、措施与复核方法。科普部分另附受众、原稿、传播记录及反馈，区分覆盖范围和实际效果。`,
      `项目计划期限为${p.term}。材料初审、补件和答辩按单位正式通知衔接，这一期限仅反映项目安排。`,
    ],
    [
      `拟以${t}为进修主线，从${p.dept}的现有工作场景出发，比较学习前后能否准确描述问题、选择证据和记录结果。`,
      `起始阶段拟核对教学基地允许使用的制度与评估工具，重点记录${goal}的定义、适用对象及测量时点。`,
      `跟岗记录按工作情境、带教者判断和本人疑问分栏。观察${group}相关流程时，只记录获准使用的去标识信息。`,
      '练习阶段拟在带教授权范围内完成模拟任务。指导者记录关键判断与遗漏，学员解释依据，并用另一情境复演。',
      '结业复盘将入科时和结业时的同类练习对照，分别描述独立完成、需要提示和仍有疑问的环节。',
      `回科后拟先开展${t}主题分享，再由教学组讨论小范围试用。以任务完成情况和新增耗时同时评价可行性。`,
    ],
    [
      `围绕${t}开展案例讨论前，需要核对材料用途、本人同意与机构许可。当前项目题目不代表已经获得个案发表授权。`,
      '个案叙述拟按首次观察、关键变化、再次评估的顺序展开。使用相对时间，区分事件发生时点和事后记录时点。',
      `围绕${goal}分别核对本人陈述、客观观察与原始资料，保留信息之间的不一致，避免将推测写成已知事实。`,
      '过程表将拟议目标、实际执行记录和团队协作情况分开。未在原始记录中找到的措施不能记为已实施。',
      '随访结局按观察时点和信息来源解释。项目汇总数据不能替代个人结局，失访或未测量也不代表没有发生变化。',
      `本例拟讨论的问题为“${p.topic}的变化能否由记录方式或观察时长解释？”单个案例不足以排除其他因素。`,
      '本人体验仅采用经授权的表达。反思部分将关注哪些需求已被记录、哪些只来自旁人转述，避免代替当事人发言。',
    ],
    [
      `本项目从${p.dept}的${t}出发，计划识别现有评价方法与本地资料之间的差距。${sources}`,
      q + ' 研究将在预先界定的条件下比较差异，保留没有差异或方向与预期不一致的可能。',
      `研究目标是明确${goal}的测量口径和可比边界。与已有研究的差异仍需通过检索核实，暂不主张首创。`,
      `拟采用${design[1]}。${design[2]} 项目将在${p.term}完成问题界定、材料复核和阶段性汇总，并记录偏离原计划的情况。`,
      '拟由资料整理人员保留原始来源，独立复核人员核查纳排与指标口径，分歧回到原文或原记录讨论后留痕。',
      '拟按资料获取、调查实施和分析支持分别测算费用。每项金额以适用单价与实际需要的数量相乘，尚无报价的项目不计作已批预算。',
      '正式开展前拟确认资料权限和伦理要求。若涉及人员参与，将区分自愿参加、撤回申请和匿名汇总后的可处理范围。',
      `计划形成${t}的证据矩阵、指标字典及阶段报告。结果无论方向如何，报告都将说明可获得的材料和主要局限。`,
    ],
    [
      `本研究拟了解${t}。我们希望回答的问题是，${q} 具体研究步骤将以审查通过的方案和说明文件为准。`,
      `方案拟关注${group}。若研究需要直接邀请个人，说明材料将明确参加是自愿的，并解释如何拒绝或中途退出。`,
      '可能的负担包括额外时间、回答问题时的不适及资料泄露风险。拟减少非必要信息，允许暂停，并限制原始记录的访问范围。',
      '本研究目前无法保证直接个人获益。研究团队拟在邀请时说明可选方式，以及不参加研究时原有服务如何继续提供。',
      '退出安排将说明联系渠道、可撤回的资料类型与时间范围。若资料已无法关联到个人，说明中需提前交代可能无法单独删除的原因。',
      '拟将身份对应表与研究资料分开保存。访问人、保存期限和销毁记录由项目负责人按审查方案确认，项目交付日期不等于数据销毁日期。',
      '研究问题拟由项目联络人答复，权益与投诉事项另设独立渠道。经机构确认的联系方式尚未记录，本文本不可用于实际招募。',
      '本稿为审查准备稿。方案、知情说明和招募材料需保持修订记录一致，尚未将草稿形成时间标作审批日期。',
    ],
    [
      `本稿围绕${t}，拟按研究设计和读者范围选择期刊。稿件类型、篇幅与附件须对照目标期刊实际作者指南确认。`,
      `尊敬的编辑老师，本稿关注${p.dept}的护理研究问题。${q} 选题的应用价值在于厘清观察条件与评价口径的关系。`,
      `本稿拟从${goal}的定义和测量方式入手，说明资料的适用范围。现有材料不足以支持超出研究对象的推广。`,
      '投稿前拟逐项核对署名贡献、全体作者确认、伦理文件及利益冲突。当前未核实的事项不作为已完成声明。',
      '审稿意见区保留编辑和审稿人的原文及对应轮次。未取得实际来信前，本稿不代拟真实审稿意见。',
      '回复拟按原意见、作者理解、修改证据和未修改理由逐项对应。涉及统计口径的答复同步核查摘要、正文与表格。',
      '修订记录将原句与新句并列，并标明最终排版后的页码和段落。撤回修改时保留上一稿，便于合作者复核。',
    ],
    [
      `拟从${p.dept}的${t}入手，梳理现有工作路径和可能存在的困难。需求范围仍需通过本地观察及相关人员反馈确认。`,
      `比较重点是现有流程与拟议方案在任务、人员和记录要求上的差异。${sources}`,
      '准入准备涵盖适用范围、培训条件、职责边界和考核记录。参与人员须经过机构要求的审核后才可进入相应环节。',
      `拟先以模拟情境检验流程，关注${group}相关任务能否被清晰记录。未取得相应授权前，项目不进入临床试用。`,
      '若出现权限异常、记录缺失或超出批准范围的情况，计划暂停试点并交负责人复核，保留原因与处理经过。',
      `评价将同时观察${goal}、新增工作时间和资源消耗。成本与收益采用同一观察周期，避免以计划量代替实际使用量。`,
      '审批材料拟按申请、专业评议、机构决定和后续备案分阶段归档。目前没有从项目名称推定任何准入或备案结果。',
    ],
    [
      `拟从${p.dept}的${t}中识别可具体描述的技术问题，把使用场景、现有方案和仍需解决的困难分别记录。`,
      `检索起点为${t}及相关用途、结构与功能的近义词。专利检索记录将单列检索库、运行日期与实际表达式，区别于学术文献检索。`,
      '比较表按公开文件编号、公开时间、对应附图及技术特征分列。尚无经核验的公开文件时，不能据此宣称具有新颖性。',
      '交底稿拟按部件关系、工作过程和可替代方案说明构想。图号与文字逐项对应，未验证的性能只列为设计目标。',
      '草案将与技术问题直接相关的必要结构单独列出，并记录各结构之间的连接关系。具体保护范围尚需专业复核。',
      '拟按构想形成、图纸修改和验证过程保存贡献日志。发明人及权属需结合实际贡献和相关约定核实。',
      '检索、交底、受理和维护分开登记。项目期限仅供内部安排，不能替代正式通知中的申请节点或缴费日期。',
    ],
    [
      `项目以${t}为主题，先区分原创文字、配图、演示稿和程序代码。拟登记的具体作品及版本由实际完成文件界定。`,
      '创作过程将按初稿、修订和定稿保存版本记录。项目建立时间与作品实际完成时间分开核对，以免误用。',
      '贡献记录分别对应正文编写、图形制作和程序开发。对合作完成的部分，署名与授权范围由参与人员共同确认。',
      '外部图片、字体和引用材料拟单独列清单，记录来源及许可范围。来源尚未确认的素材不纳入发布版本。',
      '如涉及软件，归档目录拟将源程序、操作手册与测试记录对应到同一版本。演示材料仅使用自制或获准内容。',
      '拟先完成内部版本核对和署名确认，再跟踪实际提交、补正和受理记录。当前草稿不表示已取得登记凭证。',
    ],
    [
      `本分镜拟围绕${t}进行教学展示。正式拍摄前须核验来源机构、规程名称、现行版本和适用范围。此稿未提供临床操作指引。`,
      `受众拟为${p.dept}教学活动参与者。演示由具备相应资格并获授权的人员完成，镜头优先采用模拟环境和自制材料。`,
      `开场画面呈现课程题名${t}。旁白为“今天我们练习辨认记录中的关键依据，看看哪些信息已经确认，哪些还需要复核。”`,
      '主体镜头从获批材料的版本标记切入，再呈现相应核对栏。具体步骤与时长按批准内容排演，镜头不补写未经核实的操作。',
      '对比镜头展示旧版教学表与当前发布清单。字幕提示“标题相同，适用版本可能不同”，随后回到正式发布记录核对差异。',
      `结尾画面停留在${t}的资料来源页。旁白为“遇到记录不一致时，先查明来源与适用条件，再由带教人员解释。”`,
      '成片复核包括画面中的身份信息、录屏环境、素材授权和字幕准确性。未经专业复核的片段保留在内部演练稿中。',
    ],
    [
      `本段科普面向关心${t}的读者。核心疑问是“看到相关研究时，怎样判断它讨论的情形与自己了解的情况是否相近？”`,
      `开场用自绘的阅读场景。标题为《读懂${t}，先看研究对象》。旁白从“看到这样的消息，你最想确认哪件事？”开始。`,
      `画面依次标出研究对象、比较条件与观察时间。旁白说“我们先看看资料里提到的是谁，再看它怎样衡量${goal}。”`,
      '字幕并排展示“观察到变化”和“能够解释原因”。旁白说“两个现象同时发生，还可能和其他条件有关，单看标题很难分辨。”',
      '结尾提醒“如果涉及自己的健康情况，可以带着资料来源和疑问向了解情况的专业人员咨询”。画面不展示未经确认的服务信息。',
      sources + ' 拟发布前由专业复核人员检查表述范围，并逐项核对插图、音乐和引文的使用许可。',
    ],
    [
      `本课围绕${t}。学习目标是让学员能够描述研究对象、比较条件及${goal}的计算方式，并指出资料中的证据缺口。`,
      `课堂以研究问题开场。${q} 学员先写下自己会查看的原始记录，再讨论哪些记录能够支持判断。`,
      '本节区分资料来源、测量定义和解释范围。' + sources,
      '教师示范将一句研究结论拆为观察对象、条件与结果。学员两人一组交换说明，分别指出原文依据和自己推测的部分。',
      '练习题为“只有题名相似，能认定两项研究结论一致吗？”参考答案为不能。仍需核对人群、设计、结局口径和原始结果。',
      '反馈时先肯定有明确出处的表述，再标出跳过证据的推断。补练要求学员换用另一条记录，独立解释结论可以适用到什么范围。',
    ],
  ][kitIndex];
}
function makeDraft() {
  if (page !== 'kit') return paperDraft(docIndex);
  const [, name, , items] = kits[kitIndex];
  const defaults = kitParagraphs();
  const sections = items
    .split('|')
    .map((s, i) => `## ${i + 1}　${s}\n${p.drafts[kitIndex]?.[i]?.trim() || defaults[i]}`);
  return [
    `# ${p.topic} · ${name}`,
    `${p.dept}　${p.purpose}　${p.term}。未填写的部分按项目拟写，须对照实际材料核实。`,
    p.demo && '教学模拟项目，不能用于证明本人经历或研究结果。',
    ...sections,
    p.pico.some(Boolean) && '## 已保存的研究问题\n' + brief(),
    p.analysis && '## 项目统计摘要（单独核验来源）\n' + p.analysis,
    included().length && '## 参考记录\n' + refs(true),
  ]
    .filter(Boolean)
    .join('\n\n');
}
function kitExample() {
  if (typeof buddyItems === 'undefined') return '';
  const source = buddyItems.find((x) => x.id === 'nb' + String(13 + kitIndex).padStart(3, '0'));
  if (!source || source.lines.some((s) => !s.includes('\n') || /_{3,}/.test(s))) return '';
  return (
    '独立教学范文 · 本例使用另一个模拟情境，不得作为本人经历、研究结果或获批材料。\n\n' +
    source.lines.join('\n\n')
  );
}
actions.previewKitExample = () =>
  modal(
    '教学范文 · ' + kits[kitIndex][1],
    `<div class="text">${esc(kitExample())}</div>`,
    primary('下载范文 Word', 'downloadKitExample', '', 'download'),
  );
actions.downloadKitExample = () => word('教学范文 · ' + kits[kitIndex][1], kitExample());
function editor() {
  const isKit = page === 'kit',
    items = kits[kitIndex][3].split('|');
  const example = isKit ? kitExample() : '';
  const controls = isKit
    ? `<section class="card stack">${example ? `<div class="between wrap"><div><h3>独立教学范文</h3><small>另一个模拟案例，仅供写作参考，不会并入项目导出。</small></div><div class="row wrap">${btn('阅读完整范文', 'previewKitExample', '', 'book-open', 'soft')}${btn('下载范文 Word', 'downloadKitExample', '', 'download')}</div></div>` : ''}
      <details><summary>补充我的项目材料 · <span id="missingFields">${items.filter((_, i) => !p.drafts[kitIndex]?.[i]).length} 项可补充</span></summary>
      ${note(kits[kitIndex][4])}<div class="duo">${items
        .map((s, i) =>
          field(s, area('kit' + i, p.drafts[kitIndex]?.[i] || '', '留空时保留项目拟稿，填写后点更新文稿', 2)),
        )
        .join('')}</div></details>
      <div class="between wrap"><small>填写内容会替换相应段落，更新前自动保存现稿。</small>${primary('按填写内容更新文稿', 'generate', '', 'refresh-cw')}</div></section>`
    : `<div class="between wrap"><div class="pillset">${['论文初稿', '综述初稿'].map((k, i) => btn(k, 'docTab', i, '', 'chip ' + (i === docIndex ? 'active' : ''))).join('')}</div>
      <div class="row wrap">${sel('refstyle', ['GB', 'APA'], p.style, 'compact')}${btn('从项目更新', 'generate', '', 'refresh-cw')}</div></div>`;
  const current = p.docs[docKey()];
  return `<div class="stack narrow">${title(
    docName(),
    p.topic,
    btn('历史版本', 'versions', '', 'history') +
      btn('保存草稿', 'saveDoc', '', 'save') +
      primary('导出 Word', 'docExport', '', 'download'),
  )}
    ${controls}
    <section class="card stack"><div class="between wrap"><div class="row wrap">${tag(current ? '已保存的草稿' : '根据项目拟写', 'green')}
    <small>${current ? '已保留上次内容。可点更新生成新版，原稿保留在历史版本。' : '请核对原始资料、来源及适用范围。'}</small></div>
    <div class="row wrap">${btn('撤回更新', 'undoDraft', '', 'undo-2', 'link', 'id="undoDraft" hidden')}${btn('检查文稿', 'textCheck', '', 'scan-text', 'link')}</div></div>
    ${area('draft', current ?? makeDraft(), '', 20, 'maxlength="80000"')}
    <div class="end wrap">${btn('导出 PDF', 'docPDF', '', 'file-text')}${isKit ? btn('成果包 ZIP', 'pack', '', 'package') : goBtn('制作汇报', 'ppt', 'presentation')}${btn('保存草稿', 'saveDoc', '', 'save', 'soft')}</div></section></div>`;
}
pages.kit = pages.write = editor;
function recordFields() {
  if (page === 'kit') {
    let a = kits[kitIndex][3].split('|').map((_, i) => validate(val('kit' + i)));
    p.drafts[kitIndex] = a;
    $('missingFields').textContent = a.filter((x) => !x).length + ' 项可补充';
  } else p.style = val('refstyle');
}
function draftSnapshot(key, text) {
  if (!text || p.versions.find((x) => x.key === key)?.text === text) return;
  p.versions.unshift({ date: stamp(), key, text });
  p.versions = p.versions.slice(0, 35);
}
function storeDraft() {
  const s = validate(val('draft')),
    key = docKey();
  if (!s) throw Error('文稿为空');
  recordFields();
  if (p.docs[key] && !p.versions.some((x) => x.key === key && x.text === p.docs[key]))
    draftSnapshot(key, p.docs[key]);
  draftSnapshot(key, s);
  p.docs[key] = s;
  persist('保存' + docName(), true);
  return s;
}
actions.saveDoc = () => {
  storeDraft();
  toast('草稿和填写内容已保存');
};
actions.docTab = (i) => {
  storeDraft();
  docIndex = +i;
  render();
};
actions.generate = () => {
  const editor = $('draft');
  editor.previousText = storeDraft();
  editor.value = makeDraft();
  editor.scrollTop = 0;
  $('undoDraft').hidden = editor.value === editor.previousText;
  toast('已根据项目更新编辑区，可撤回。保存后生效。');
};
actions.undoDraft = () => {
  const editor = $('draft');
  if (!editor.previousText) return;
  draftSnapshot(docKey(), validate(editor.value.trim()));
  editor.value = editor.previousText;
  editor.scrollTop = 0;
  $('undoDraft').hidden = true;
  storeDraft();
  toast('已撤回文稿更新，填写区仍保留最新内容。');
};
actions.versions = () =>
  modal(
    '历史版本 · ' + docName(),
    p.versions
      .map((x, i) =>
        x.key === docKey()
          ? `<details><summary>${esc(x.date)} · ${x.text.length} 字</summary><p class="text">${esc(x.text)}</p>${btn('载入此版本', 'restore', i, 'history')}</details>`
          : '',
      )
      .join('') || note('尚无保存版本。'),
  );
actions.restore = (i) => {
  let s = p.versions[i].text;
  storeDraft();
  $('draft').value = s;
  $('undoDraft').hidden = true;
  closeModal();
  toast('已载入编辑区，点击保存生效');
};
actions.textCheck = () => {
  let v = val('draft'),
    n = (v.match(/待补充|待核|待明确|待填写|待完成/g) || []).length;
  modal(
    '文稿自查',
    note(
      `${n} 处待补提示，${included().filter((x) => x.verified !== '题名匹配').length} 篇纳入文献尚未通过题名核验。`,
      !!n,
    ) +
      note(sensitive(v) ? '疑似包含个人信息，请删除。' : '未发现常见身份标记，仍需人工核查。', sensitive(v)) +
      note(
        /根治|保证治愈|百分百|最有效|100%有效|绝对安全/.test(v)
          ? '存在绝对化表述，请删除或改写并补充证据。'
          : '请核实医学表述、授权和投稿要求。本检查不提供查重率或法律结论。',
      ),
  );
};
actions.docExport = () => word(p.topic.slice(0, 36) + ' · ' + docName(), storeDraft());
actions.docPDF = () => pdf(docName(), `<div class="text">${esc(storeDraft())}</div>`);
actions.pack = async () => {
  storeDraft();
  if (window.nurseWeb) await window.nurseWeb.archive();
  let z = new JSZip(),
    list = [];
  for (let [k, v] of Object.entries(p.docs)) {
    let name = k === 'review' ? '综述' : k === 'paper' ? '论文' : kits[+k.slice(1)][1];
    list.push(name);
    z.file(name + '.docx', await docFile(name, v));
  }
  z.file(
    '目录.txt',
    marking + '\n' + list.join('\n') + '\n证据矩阵\n仅包含已保存的项目文稿与题录，原件与证明材料请另附。',
  );
  z.file('证据矩阵.csv', csvText(matrixRows()));
  await sendBlob('科研成果包.zip', await z.generateAsync({ type: 'blob', compression: 'DEFLATE' }));
};
let slideNo = 0;
function newSlides() {
  return [
    [p.topic, `${p.dept}　/　${p.purpose}\n${today()}`, '用一个实际观察引出课题，说明今天希望讨论的问题。'],
    ['研究问题', chosen() + '\n' + brief(), '解释为什么值得关注，明确目标人群和首要结局。'],
    ['现有证据', evidence(), '回到原文，比较研究条件和适用范围。'],
    [
      '研究方法',
      candidates(p)[p.chosen].slice(1).join('\n') + '\n' + (p.size?.result || '补充样本、测量时间与分析方法。'),
      '说明数据来源、伦理与质量控制。',
    ],
    ['结果与观察', resultSummary(), '逐项解释分母、效应大小和不确定性。'],
    ['局限与下一步', plan(p).join('\n'), '指出可能的偏倚，并邀请听众反馈。'],
    ['参考文献', refs(), '逐条核对 DOI 或 PMID 及原始文献。'],
  ].map(([t, b, n]) => ({ t, b, n }));
}
const palettes = [
  ['0B555C', '0E9C87', 'F3FAF8'],
  ['182C4A', 'CB8033', 'FBF7F1'],
  ['354088', '6372CF', 'F4F6FF'],
];
function preview() {
  return '<div id="liveDeck">' + slideHtml(p.slides[slideNo], slideNo, p.slides.length, p) + '</div>';
}
const layoutOptions = {
  text: '自由文字',
  brief: '要点说明',
  spotlight: '图文聚焦',
  compare: '双栏对照',
  timeline: '时间轴',
  table: '对照表',
  chart: '数据图表',
  gantt: '甘特图',
  fishbone: '鱼骨图',
  contents: '目录',
  divider: '章节页',
  closing: '结束页',
};
const layoutHelp = {
  text: '正文可分行书写，较长内容导出时自动续页。',
  brief: '每行填写「小标题 | 说明」，可写 2 至 5 行。',
  spotlight: '第一行是核心问题，接着写三行「小标题 | 说明」。',
  compare: '首行是左右列标题。以下 2 至 4 行逐项对读，用竖线分隔。',
  timeline: '填写 3 至 5 行「时间节点 | 说明」。',
  table: '第一行是表头。用竖线或制表符分隔 2 至 4 列，含表头最多 6 行。',
  chart: '首列为项目名，其后填一到两列非负数。可加表头「项目 | 改进前 | 改进后」自定义图例。支持 2 至 6 组。',
  gantt: '填写 4 至 6 行「工作 | 开始周 | 持续周数 | 负责角色」。计划期为八周。',
  fishbone: '填写 4 或 6 行「类别 | 待核原因一 | 待核原因二」，每项原因不超过 13 字。',
  contents: '每行填写「章节名 | 简介」，共四章。使用目录跳转到对应章节。',
  divider: '在正文填写章节简介，修改标题会同步更新对应的导航。',
  closing: '修改致谢语和邀请讨论的内容。',
  cover: '第一行填写汇报人或科室，第二行填写日期。请确保照片已获授权，且不含患者资料。',
};
const coverOptions = [
  '院景蓝白',
  '纪实通栏',
  '学术留白',
  '全景深色',
  '横幅拼图',
  '双栏图文',
  '蓝天院景',
  '临床斜切',
  '蓝金年报',
  '纪实留白',
  '圆窗人文',
  '学术画幅',
];
function deckHelp(s) {
  const kind = slideNo === 0 ? 'cover' : s.kind || 'text';
  return (deckFits(kind, splitDeckRows(s.b)) ? '' : '内容格式不符，已完整保留为文字。') + layoutHelp[kind];
}
function currentKind(s) {
  return slideNo === 0
    ? 'cover'
    : s.kind === 'cover'
      ? 'text'
      : s.kind || (slideNo === 5 && validDeckFigure('chart', splitDeckRows(s.b)) ? 'chart' : 'text');
}
pages.ppt = () => {
  p.slides ??= newSlides();
  slideNo = Math.min(slideNo, p.slides.length - 1);
  let s = p.slides[slideNo],
    kind = currentKind(s);
  const pageTools =
    slideNo === 0
      ? sel(
          'coverMode',
          coverOptions.map((s, i) => [i, s]),
          p.coverMode ?? defaultCover(p),
          'compact',
        ) +
        btn('换封面照片', 'coverPhoto', '', 'image', 'chip') +
        (p.coverPhoto ? btn('恢复配图', 'resetCover', '', 'undo-2', 'chip') : '')
      : sel('pageKind', Object.entries(layoutOptions), kind, 'compact') +
        '<span id="chartPicker"' +
        (kind === 'chart' ? '' : ' hidden') +
        '>' +
        sel(
          'chartStyle',
          [
            ['column', '柱形图'],
            ['bar', '条形图'],
          ],
          s.chartStyle || chartDefault(p),
          'compact',
        ) +
        '</span>' +
        '<span id="photoPicker"' +
        (slideScene(s, slideNo, p.slides.length, p).some((o) => o.type === 'image') ? '' : ' hidden') +
        '>' +
        sel(
          'pagePhoto',
          [['', '配图 · 随模板'], ...Object.entries(deckCredits).map(([id, c]) => [id, c.split('　')[1]])],
          s.photo || '',
          'compact',
        ) +
        '</span>';
  return (
    title(
      '汇报 PPT',
      p.deckName || p.topic,
      btn('模板库 · 120 套', 'openGallery', '', 'layout-template') +
        btn('AI 生成', 'startAI', '', 'sparkles') +
        btn('从项目更新', 'regen', '', 'refresh-cw') +
        primary('导出 PPTX', 'exportSlides', '', 'download'),
    ) +
    '<section class="card stack"><div class="between wrap"><div class="pillset">' +
    p.slides
      .map((s, i) =>
        btn(i + 1, 'slide', i, '', 'chip ' + (i === slideNo ? 'active' : ''), 'title="' + esc(s.t) + '"'),
      )
      .join('') +
    btn('加页', 'newSlide', '', 'plus', 'chip') +
    '</div>' +
    sel(
      'theme',
      colorNames.map((s, i) => [i, s]),
      p.theme,
      'compact',
    ) +
    '</div>' +
    '<div class="slideWorkspace"><div class="stack"><div class="row wrap">' +
    pageTools +
    '</div>' +
    field('本页标题', inp('st', s.t)) +
    field('正文', area('sb', s.b, '', 7)) +
    '<small id="deckHint">' +
    esc(deckHelp({ ...s, kind })) +
    '</small>' +
    field('讲者备注', area('sn', s.n, '', 3)) +
    '</div><div class="stack">' +
    preview() +
    '<div class="between wrap"><small>第 ' +
    (slideNo + 1) +
    ' / ' +
    p.slides.length +
    ' 页</small><div class="row">' +
    (p.slides.length > 1 ? btn('删除本页', 'delSlide', '', 'trash-2') : '') +
    btn('保存', 'saveSlide', '', 'save', 'soft') +
    '</div></div></div></div></section>'
  );
};
function readSlide() {
  return {
    ...p.slides[slideNo],
    t: val('st'),
    b: val('sb'),
    n: val('sn'),
    kind: slideNo === 0 ? 'cover' : val('pageKind') || 'text',
    ...(slideNo ? { photo: val('pagePhoto'), chartStyle: val('chartStyle') } : {}),
  };
}
function saveSlide() {
  const s = readSlide();
  [s.t, s.b, s.n].forEach(validate);
  const old = p.slides[slideNo];
  if (s.kind === 'divider' && s.section != null && s.t !== old.t) {
    let toc = p.slides.find((x) => x.kind === 'contents');
    if (toc) {
      let rows = splitDeckRows(toc.b);
      if (deckFits('contents', rows)) {
        rows[s.section][0] = s.t.replace(/[|｜]/g, ' ');
        toc.b = rows.map((r) => r.join('|')).join('\n');
      }
    }
  }
  p.slides[slideNo] = s;
  if (!slideNo) p.coverMode = +val('coverMode');
  p.theme = +val('theme');
  persist('保存演示文稿', true);
}
inputs.st =
  inputs.sb =
  changes.pageKind =
  changes.pagePhoto =
  changes.chartStyle =
    () => {
      editorPreview();
      if ($('chartPicker')) $('chartPicker').hidden = val('pageKind') !== 'chart';
      if ($('photoPicker')) $('photoPicker').hidden = !$('liveDeck').querySelector('img');
    };
changes.theme = changes.coverMode = () => {
  saveSlide();
  render();
};
actions.coverPhoto = async () => {
  let at = p;
  saveSlide();
  const data = await host('coverPhoto');
  if (!data || p !== at) return;
  at.coverPhoto = data;
  await persist('更换封面照片', true);
  render();
};
actions.resetCover = () => {
  saveSlide();
  delete p.coverPhoto;
  persist('恢复模板照片', true);
  render();
};
actions.saveSlide = () => {
  saveSlide();
  toast('已保存演示文稿');
};
actions.slide = (n) => {
  saveSlide();
  slideNo = +n;
  render();
};
actions.newSlide = () => {
  saveSlide();
  p.slides.splice(++slideNo, 0, { t: '新的一页', b: '', n: '' });
  persist('添加幻灯片', true);
  render();
};
actions.delSlide = () =>
  ask(
    '删除当前页',
    note('此操作将删除本页文案与备注。'),
    '删除',
    () => {
      p.slides.splice(slideNo, 1);
      persist('删除幻灯片', true);
      render();
    },
    true,
  );
actions.regen = () =>
  ask('根据当前项目重新生成', note('将替换演示文稿中的编辑内容，已导出的文件不受影响。', true), '替换', () => {
    p.slides = newSlides();
    delete p.layout;
    delete p.deckName;
    delete p.variant;
    delete p.photo;
    delete p.coverMode;
    slideNo = 0;
    persist('更新演示文稿', true);
    render();
  });
function chunks(s) {
  if (s.length <= 200 && s.split('\n').length <= 7) return [s];
  let lines = s.split('\n').flatMap((line) => line.match(/.{1,40}/gu) || ['']),
    parts = [];
  while (lines.length) parts.push(lines.splice(0, 7).join('\n'));
  return parts;
}
async function slidesFile(source = p) {
  if (window.nurseWeb) await window.nurseWeb.presentation();
  let ppt = new PptxGenJS();
  ppt.layout = 'LAYOUT_WIDE';
  ppt.author = 'NurseSeed';
  ppt.subject = marking;
  ppt.title = source.topic;
  ppt.company = 'NurseSeed';
  ppt.theme = { headFontFace: 'Microsoft YaHei', bodyFontFace: 'Microsoft YaHei', lang: 'zh-CN' };
  const expanded = source.slides.flatMap((s, i) => {
    const kind = s.kind || 'text';
    const pages =
      kind !== 'text' && deckFits(kind, splitDeckRows(s.b)) && s.b.length <= 480 ? [s.b] : chunks(s.b);
    return pages.map((b, j) => ({ ...s, t: s.t + (j ? '（续）' : ''), b, kind: j ? 'text' : s.kind }));
  });
  const design = { ...source, slides: expanded },
    scenes = [];
  for (const [i, s] of expanded.entries()) {
    const slide = ppt.addSlide(),
      items = slideScene(s, i, expanded.length, design);
    scenes.push(items);
    await paintPpt(ppt, slide, items);
    const credits = [
      ...new Set(items.filter((o) => o.type === 'image' && deckCredits[o.id]).map((o) => deckCredits[o.id])),
    ];
    slide.addNotes(
      [s.n || '请核实资料来源。', ...(credits.length ? ['', '图片来源', ...credits] : [])].join('\n'),
    );
  }
  // PptxGenJS 4.0.1 emits the notes master after slide IDs. Restore ECMA-376 element order.
  let output = await ppt.write({ outputType: 'blob', compression: true });
  let zip = await JSZip.loadAsync(await output.arrayBuffer());
  await normalizeDeckCharts(zip);
  await finalizeDeckLayout(zip, scenes);
  let file = 'ppt/presentation.xml',
    xml = await zip.file(file).async('string');
  zip.file(
    file,
    xml.replace(/(<p:sldIdLst>.*?<\/p:sldIdLst>)(<p:notesMasterIdLst>.*?<\/p:notesMasterIdLst>)/s, '$2$1'),
  );
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
actions.exportSlides = async () => {
  saveSlide();
  await sendBlob(p.topic.slice(0, 50) + ' · 汇报.pptx', await slidesFile());
};
