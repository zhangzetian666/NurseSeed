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
  function para(s, size, color, bold) {
    return `<w:p><w:pPr><w:spacing w:before="${bold ? 160 : 0}" w:after="100" w:line="380" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="微软雅黑"/>${bold ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${safe(s)}</w:t></w:r></w:p>`;
  }
  zip.file(
    'word/document.xml',
    x +
      `<w:document xmlns:w="${o}wordprocessingml/2006/main"><w:body>${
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
function refs() {
  return (
    included()
      .map((x, i) => `[${i + 1}] ${citation(x, p.style)}　（${x.verified || '待核验'}）`)
      .join('\n') || '待在文献检索中人工纳入并核验原文。'
  );
}
function evidence() {
  return (
    included()
      .map((x, i) => `[${i + 1}] ${x.title}\n${x.notes || '待读取原文并填写证据笔记。'}`)
      .join('\n') || '目前没有纳入文献。请检索、筛选并记录可支撑论点的原文。'
  );
}
const resultSummary = () => p.analysis || '待完成数据核查和分析，尚无可报告的结果。';
function paperDraft(review) {
  let t = p.topic;
  return review
    ? `# ${t}的护理研究进展\n\n一、背景与综述问题\n围绕${p.dept}的${t}，梳理研究人群、评价方法和证据缺口。与既有综述的时间范围、人群和结局差异待核实。\n${brief()}\n\n二、检索和筛选\n${p.searches?.join('\n') || '待记录数据库、检索式、起止日期和纳排标准。'}\n项目中共 ${p.papers.length} 条题录，人工纳入 ${included().length} 条。需核对全文与重复发表情况。\n\n三、证据综合\n${evidence()}\n\n四、讨论与展望\n按研究设计比较结论的一致性，核实偏倚风险、间接性与未覆盖人群。\n\n五、参考文献\n${refs()}`
    : `# ${chosen()}\n\n一、引言\n本研究拟聚焦${p.dept}的${t}，明确可测量的护理问题与实际应用场景。现有研究与证据缺口待对照原文核实。\n${evidence()}\n\n二、方法\n拟采用${candidates(p)[p.chosen][1]}。${candidates(p)[p.chosen][2]}\n${brief()}\n${p.size ? p.size.result + '\n参数来源：' + p.size.basis : '待补充样本量依据。'}\n待核查纳排、时间窗、缺失处理、偏倚控制和伦理审批记录。\n\n三、结果\n${resultSummary()}\n\n四、讨论\n将主要结果与纳入研究逐项比较，说明可推广范围与可能偏倚。结论须与原始资料一致。\n\n五、参考文献\n${refs()}`;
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
  title(
    '成果工具箱',
    '从同一课题复用已保存的问题、证据和统计摘要。',
    goBtn('品管圈', 'qc', 'chart-column'),
  ) +
  `<div class="trio">${kits.map(([s, k, i, fields], n) => `<button class="task" ${act('kit', n)}>${badge(i, n)}<span class="corner">${icon('arrow-up-right')}</span><h3>${s}</h3><span class="muted">${k} · ${fields.split('|').length} 项</span></button>`).join('')}</div>`;
actions.kit = (n) => {
  kitIndex = +n;
  go('kit');
};
const docKey = () => (page === 'kit' ? 'k' + kitIndex : ['paper', 'review'][docIndex]),
  docName = () => (page === 'kit' ? kits[kitIndex][1] : ['论文初稿', '综述提纲'][docIndex]);
function makeDraft() {
  if (page !== 'kit') return paperDraft(docIndex);
  let [, name, , items, intro] = kits[kitIndex];
  return (
    `# ${p.topic} · ${name}\n${p.dept}　${p.purpose}　${p.term}\n${intro}\n\n` +
    items
      .split('|')
      .map((s, i) => `## ${i + 1}　${s}\n${p.drafts[kitIndex]?.[i] || '〔待补充〕'}`)
      .join('\n\n') +
    '\n\n## 项目资料\n' +
    brief() +
    '\n' +
    resultSummary() +
    '\n\n## 参考记录\n' +
    refs()
  );
}
function editor() {
  let isKit = page === 'kit',
    items = kits[kitIndex][3].split('|');
  return `<div class="stack narrow">${title(docName(), p.topic, btn('历史版本', 'versions', '', 'history') + btn('保存草稿', 'saveDoc', '', 'save') + primary('导出 Word', 'docExport', '', 'download'))}${isKit ? `<section class="card stack">${note(kits[kitIndex][4])}<div class="duo">${items.map((s, i) => field(s, area('kit' + i, p.drafts[kitIndex]?.[i] || '', '待补充', 2))).join('')}</div><div class="between"><small id="missingFields">${items.filter((_, i) => !p.drafts[kitIndex]?.[i]).length} 项待补充</small>${primary('按填写内容更新文稿', 'generate', '', 'refresh-cw')}</div></section>` : `<div class="between wrap"><div class="pillset">${['论文初稿', '综述提纲'].map((k, i) => btn(k, 'docTab', i, '', 'chip ' + (i === docIndex ? 'active' : ''))).join('')}</div><div class="row">${sel('refstyle', ['GB', 'APA'], p.style, 'compact')}${btn('从项目更新', 'generate', '', 'refresh-cw')}</div></div>`}<section class="card stack"><div class="between wrap"><div class="row">${tag('本地模板', 'green')}<small>请手动核对来源和内容。保存草稿后可回看版本。</small></div>${btn('检查文稿', 'textCheck', '', 'scan-text', 'link')}</div>${area('draft', p.docs[docKey()] ?? makeDraft(), '', 20, 'maxlength="80000"')}<div class="end wrap">${btn('导出 PDF', 'docPDF', '', 'file-text')}${isKit ? btn('成果包 ZIP', 'pack', '', 'package') : goBtn('制作汇报', 'ppt', 'presentation')}${btn('保存草稿', 'saveDoc', '', 'save', 'soft')}</div></section></div>`;
}
pages.kit = pages.write = editor;
function recordFields() {
  if (page === 'kit') {
    let a = kits[kitIndex][3].split('|').map((_, i) => validate(val('kit' + i)));
    p.drafts[kitIndex] = a;
    $('missingFields').textContent = a.filter((x) => !x).length + ' 项待补充';
  } else p.style = val('refstyle');
}
function storeDraft() {
  let s = validate(val('draft')),
    key = docKey();
  if (!s) throw Error('文稿为空');
  recordFields();
  if (p.docs[key] !== s) {
    p.versions.unshift({ date: stamp(), key, text: s });
    p.versions = p.versions.slice(0, 35);
    p.docs[key] = s;
  }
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
  storeDraft();
  $('draft').value = makeDraft();
  toast('已更新编辑区，原稿留在历史版本中');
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
      note(
        sensitive(v) ? '疑似包含个人信息，请删除。' : '未发现常见身份标记，仍需人工核查。',
        sensitive(v),
      ) +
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
      candidates(p)[p.chosen].slice(1).join('\n') +
        '\n' +
        (p.size?.result || '补充样本、测量时间与分析方法。'),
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
  chart:
    '首列为项目名，其后填一到两列非负数。可加表头「项目 | 改进前 | 改进后」自定义图例。支持 2 至 6 组。',
  gantt: '填写 4 至 6 行「工作 | 开始周 | 持续周数 | 负责角色」。计划期为八周。',
  fishbone: '填写 4 或 6 行「类别 | 待核原因一 | 待核原因二」，每项原因不超过 13 字。',
  contents: '每行填写「章节名 | 简介」，共四章。使用目录跳转到对应章节。',
  divider: '在正文填写章节简介，修改标题会同步更新对应的导航。',
  closing: '修改致谢语和邀请讨论的内容。',
  cover: '第一行填写汇报人或科室，第二行填写日期。请确保照片已获授权，且不含患者资料。',
};
const coverOptions = ['院景蓝白', '纪实通栏', '学术留白', '全景深色', '横幅拼图', '双栏图文'];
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
      : sel('pageKind', Object.entries(layoutOptions), kind, 'compact');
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
inputs.st = inputs.sb = changes.pageKind = () => editorPreview();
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
  ask(
    '根据当前项目重新生成',
    note('将替换演示文稿中的编辑内容，已导出的文件不受影响。', true),
    '替换',
    () => {
      p.slides = newSlides();
      delete p.layout;
      delete p.deckName;
      delete p.variant;
      delete p.photo;
      delete p.coverMode;
      slideNo = 0;
      persist('更新演示文稿', true);
      render();
    },
  );
function chunks(s) {
  if (s.length <= 200 && s.split('\n').length <= 7) return [s];
  let lines = s.split('\n').flatMap((line) => line.match(/.{1,40}/gu) || ['']),
    parts = [];
  while (lines.length) parts.push(lines.splice(0, 7).join('\n'));
  return parts;
}
async function slidesFile() {
  if (window.nurseWeb) await window.nurseWeb.presentation();
  let ppt = new PptxGenJS();
  ppt.layout = 'LAYOUT_WIDE';
  ppt.author = 'NurseSeed';
  ppt.subject = marking;
  ppt.title = p.topic;
  ppt.company = 'NurseSeed';
  ppt.theme = { headFontFace: 'Microsoft YaHei', bodyFontFace: 'Microsoft YaHei', lang: 'zh-CN' };
  const expanded = p.slides.flatMap((s, i) => {
    const kind = s.kind || 'text';
    const pages =
      kind !== 'text' && deckFits(kind, splitDeckRows(s.b)) && s.b.length <= 480 ? [s.b] : chunks(s.b);
    return pages.map((b, j) => ({ ...s, t: s.t + (j ? '（续）' : ''), b, kind: j ? 'text' : s.kind }));
  });
  const design = { ...p, slides: expanded },
    scenes = [];
  for (const [i, s] of expanded.entries()) {
    const slide = ppt.addSlide(),
      items = slideScene(s, i, expanded.length, design);
    scenes.push(items);
    await paintPpt(ppt, slide, items);
    const credits = [
      ...new Set(
        items.filter((o) => o.type === 'image' && deckCredits[o.id]).map((o) => deckCredits[o.id]),
      ),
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
