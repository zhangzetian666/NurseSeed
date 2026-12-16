const mesh = [
  ['跌倒', 'Accidental Falls', 'fall prevention'],
  ['压力性损伤|压疮', 'Pressure Ulcer', 'pressure injury'],
  ['外渗', 'Extravasation of Diagnostic and Therapeutic Materials', 'extravasation'],
  ['职业倦怠', 'Burnout, Professional', 'burnout'],
  ['睡眠', 'Sleep', 'sleep quality'],
  ['疼痛', 'Pain', 'pain management'],
  ['焦虑', 'Anxiety', 'anxiety'],
  ['导管', 'Catheters', 'catheter care'],
  ['糖尿病', 'Diabetes Mellitus', 'diabetes'],
  ['谵妄', 'Delirium', 'delirium'],
  ['手卫生', 'Hand Hygiene', 'hand hygiene'],
  ['健康教育|宣教', 'Health Education', 'patient education'],
  ['依从性', 'Treatment Adherence and Compliance', 'adherence'],
  ['工作负荷', 'Workload', 'workload'],
  ['交接', 'Patient Handoff', 'handover'],
  ['满意度', 'Patient Satisfaction', 'satisfaction'],
  ['母乳', 'Breast Feeding', 'breastfeeding'],
  ['疲乏', 'Fatigue', 'fatigue'],
  ['护理质量|质量改进', 'Quality Improvement', 'quality improvement'],
];
function strategy(t) {
  let term = mesh.find(([r]) => new RegExp(r).test(t));
  return term
    ? [
        `(${term[0].split('|').join(' OR ')}) AND 护理`,
        `("${term[1]}"[MeSH Terms] OR "${term[2]}"[Title/Abstract]) AND nurs*`,
        `("${term[1]}" OR "${term[2]}") AND nurs*`,
      ]
    : [`${t} AND 护理`, `${t} AND nurs*`, `${t} AND nurs*`];
}
const normalize = (s) => s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
function samePaper(x, y) {
  if (x.doi && y.doi) return x.doi.toLowerCase() === y.doi.toLowerCase();
  if (x.pmid && y.pmid) return x.pmid === y.pmid;
  return !!(
    normalize(x.title) &&
    normalize(x.title) === normalize(y.title) &&
    (!x.year || !y.year || x.year === y.year)
  );
}
function mergePapers(dest, items, query = '') {
  let n = 0;
  for (let x of items) {
    let old = dest.find((y) => samePaper(x, y));
    if (old) {
      n++;
      old.source = [...new Set([...old.source.split('、'), ...x.source.split('、')])].join('、');
      if (x.kind && !(old.kind || '').split('、').includes(x.kind))
        old.kind = [old.kind, x.kind].filter(Boolean).join('、');
      for (let k of ['summary', 'link', 'full', 'doi', 'pmid', 'authors', 'journal', 'year'])
        if (!old[k] && x[k]) old[k] = x[k];
      continue;
    }
    dest.push({ ...x, query, date: today(), status: '待筛选', reason: '', id: uid() });
  }
  return n;
}
const included = () => p.papers.filter((x) => x.status === '纳入'),
  paperBy = (id) => p.papers.find((x) => x.id === id);
function citation(x, style = 'GB') {
  let src = [
    x.authors || '[作者待核]',
    style === 'GB' ? x.title + '[J]' : `(${x.year || '年份待核'}). ${x.title}`,
    x.journal,
    style === 'GB' ? x.year : '',
    x.doi ? 'DOI: ' + x.doi : x.pmid ? 'PMID: ' + x.pmid : '',
  ].filter(Boolean);
  return src.join('. ');
}
let filterPaper = '全部';
const filterNames = ['全部', '待筛选', '纳入', '排除'];
function screen(x) {
  const keywords =
    (x.query || p.query || strategy(p.topic)[2]).toLowerCase().match(/[a-z]{4,}|[一-龥]{2,}/g) || [];
  let hits = [
    ...new Set(
      keywords.filter(
        (k) =>
          !['mesh', 'terms', 'title', 'abstract'].includes(k) &&
          (x.summary + x.title).toLowerCase().includes(k),
      ),
    ),
  ];
  return hits.length ? '命中 ' + hits.slice(0, 5).join('、') : '关键词匹配不足，建议人工复查';
}
// Build independent links from article identifiers, never from free-form titles or abstracts.
const journalHosts = new Set([
  'www.cnki.net', 'kns.cnki.net', 'www.cqvip.com', 'qikan.cqvip.com',
  'www.yiigle.com', 'rs.yiigle.com', 'www.wanfangdata.com.cn',
  's.wanfangdata.com.cn', 'd.wanfangdata.com.cn',
]);
function articleDoi(value) {
  let raw = String(value || '').normalize('NFKC').trim().replace(/^doi\s*[:：]\s*/i, '').replace(/^(?:dx\.)?doi\.org\//i,'https://doi.org/');
  if (/^https?:\/\/(?:dx\.)?doi\.org\//i.test(raw)) {
    try {
      raw = decodeURIComponent(new URL(raw).pathname.slice(1));
    } catch {
      return '';
    }
  }
  raw = raw.replace(/[，。；,.、;]+$/, '');
  if(raw.endsWith(')') && (raw.match(/\)/g)||[]).length > (raw.match(/\(/g)||[]).length)raw=raw.slice(0,-1);
  return /^10\.\d{4,9}\/[^\s"\\\x00-\x1f\x7f]{1,225}$/iu.test(raw) &&
    !/[\ud800-\udfff]/u.test(raw) && !/(?:^|\/)\.{1,2}(?:\/|$)/.test(raw) ? raw : '';
}
function articlePmid(value) {
  const raw = String(value || '').trim();
  return raw.match(/^(?:PMID\s*[:：]?\s*)?([1-9]\d{0,9})$/i)?.[1] ||
    raw.match(/^https?:\/\/(?:pubmed\.ncbi\.nlm\.nih\.gov|www\.ncbi\.nlm\.nih\.gov\/pubmed|europepmc\.org\/article\/MED)\/([1-9]\d{0,9})\/?(?:[?#].*)?$/i)?.[1] || '';
}
function articleIds(x) {
  const doi = articleDoi(x.doi) || (/^https?:\/\//i.test(x.link) && articleDoi(x.link)) || '';
  const pmid = articlePmid(x.pmid) || (/^https?:\/\//i.test(x.link) && articlePmid(x.link)) || '';
  return { doi, pmid };
}
function paperLinks(x) {
  const { doi, pmid } = articleIds(x), items = [];
  const add = (label, url) => items.push({ label, url });
  const full = [x.full, x.link].find((u) =>
    /^https:\/\/(?:(?:pmc\.ncbi\.nlm\.nih\.gov|europepmc\.org)\/articles|www\.ncbi\.nlm\.nih\.gov\/pmc\/articles)\/PMC\d+\/?$/i.test(u));
  if (full) {
    const id = full.match(/PMC\d+/i)[0].toUpperCase();
    add('开放全文', 'https://pmc.ncbi.nlm.nih.gov/articles/' + id + '/');
  }
  if (pmid) {
    add('PubMed', 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/');
    add('Europe PMC', 'https://europepmc.org/article/MED/' + pmid);
  }
  if (doi) add('DOI 原文', 'https://doi.org/' + encodeURIComponent(doi).replace(/%2F/gi, '/'));
  try {
    const u = new URL(x.link);
    if (u.protocol === 'https:' && !u.username && !u.password && !u.port) {
      if (journalHosts.has(u.hostname) && u.pathname !== '/') add('原始题录', u.href);
      if (u.hostname === 'openalex.org' && /^\/W\d+\/?$/.test(u.pathname)) add('OpenAlex', u.origin + u.pathname);
      if (u.hostname === 'europepmc.org' && /^\/article\/[A-Z]+\/[\w.-]+\/?$/.test(u.pathname) &&
          !u.pathname.startsWith('/article/MED/')) add('原始题录', u.origin + u.pathname);
    }
  } catch { /* A missing or invalid URL does not invalidate a DOI or PMID. */ }
  return items;
}
function paperButtons(x, css = 'chip') {
  return paperLinks(x).map(({ label, url }) =>
    btn(label, 'open', url, label === '开放全文' ? 'book-open' : 'external-link', css)).join('');
}
function paperView(x) {
  let flagged =
    /Retracted Publication|Retraction of Publication|Published Erratum|^Retraction:|^Correction:/i.test(
      x.kind + ' ' + x.title,
    ) || /^(Retraction|Correction):/i.test(x.title);
  return `<section class="paper card stack"><div class="row wrap">${tag(x.status, x.status === '纳入' ? 'green' : x.status === '排除' ? 'orange' : '')}${tag(x.source, 'blue')}${tag(x.verified || '待核验', x.verified === '题名匹配' ? 'green' : 'orange')}<small>${esc(x.year + ' · ' + x.journal)}</small></div><h3>${esc(x.title)}</h3><small>${esc(x.authors)}<br>${esc([x.doi ? 'DOI ' + x.doi : '', x.pmid ? 'PMID ' + x.pmid : ''].filter(Boolean).join('　'))}</small>${flagged ? note('记录中含撤稿或更正标志，请回源核实。', true) : ''}<div class="callout">规则初筛　${esc(screen(x))}　${esc(x.reason)}</div><details><summary>原始摘要与证据笔记</summary><p class="text">${esc(x.summary || '该记录没有摘要，请查看原始来源。')}</p><p class="text">${esc(x.notes || '暂无证据笔记')}</p></details><div class="pillset">${paperButtons(x)}${btn('核验标识', 'verify', x.id, 'shield-check', 'chip')}${btn('阅读与提取', 'extract', x.id, 'notebook-pen', 'chip')}${btn('纳入', 'decision', x.id + '|纳入', 'check', 'chip')}${btn('排除', 'decision', x.id + '|排除', 'x', 'chip')}${btn('待筛', 'decision', x.id + '|待筛选', '', 'chip')}</div></section>`;
}
pages.lit = () => {
  return (
    title(
      '文献与证据',
      p.topic,
      btn('导入题录', 'cnImport', '', 'file-input') +
        btn('手动添加', 'manual', '', 'plus') +
        btn('筛选流程', 'flow', '', 'workflow') +
        primary('导出证据表', 'matrix', '', 'download'),
    ) +
    `<div class="stack">${searchPanel()}<div class="between wrap"><h2>项目题录</h2><div class="pillset">${filterNames.map((f) => btn(f + ' ' + p.papers.filter((x) => f === '全部' || x.status === f).length, 'litFilter', f, '', 'chip ' + (f === filterPaper ? 'active' : ''))).join('')}</div>${goBtn('撰写综述', 'write', 'arrow-right', 'link')}</div>${
      p.papers
        .filter((x) => filterPaper === '全部' || x.status === filterPaper)
        .map(paperView)
        .join('') ||
      `<div class="card empty">${badge('book-open', 1)}<h3>当前没有题录</h3><p>可在线检索，或手动录入已获得的文献。</p></div>`
    }</div>`
  );
};
actions.litFilter = (f) => {
  filterPaper = f;
  render();
};
actions.open = (url) => host('open', { url });
actions.manual = () =>
  modal(
    '添加题录',
    field('题名', inp('mt')) +
      `<div class="duo">${field('作者', inp('ma'))}${field('刊名与卷页', inp('mj'))}${field('年份', inp('my'))}${field('DOI', inp('md'))}</div>` +
      field('PMID', inp('mp')) +
      field('摘要或阅读笔记', area('ms', '', '', 3)),
    primary('保存并去重', 'manualAdd'),
  );
actions.manualAdd = () => {
  let [title, authors, journal, year, doi, pmid, summary] = ['mt', 'ma', 'mj', 'my', 'md', 'mp', 'ms'].map(
    (k) => validate(val(k)),
  );
  if (!title) throw Error('请填写题名');
  if (doi && !articleDoi(doi)) throw Error('请核对 DOI 或 doi.org 链接');
  if (pmid && !articlePmid(pmid)) throw Error('请核对 PMID 或 PubMed 链接');
  doi = articleDoi(doi);
  pmid = articlePmid(pmid);
  let n = mergePapers(p.papers, [
    {
      title,
      authors,
      journal,
      year,
      doi,
      pmid,
      summary,
      source: '手动录入',
      link: paperLinks({ doi, pmid })[0]?.url || '',
      full: '',
      kind: '',
    },
  ]);
  persist('手动录入题录', true);
  closeModal();
  filterPaper = '全部';
  render();
  toast(n ? '已合并重复题录' : '已录入');
};
actions.verify = async (id) => {
  const owner = p,
    x = paperBy(id);
  let r = await host('verify', articleIds(x));
  if (p !== owner || page !== 'lit' || $('modal').open) return;
  x.verified = normalize(x.title) === normalize(r.title) ? '题名匹配' : '题名不符';
  x.verifyDetail = `${r.source} ${today()} ${r.title}`;
  persist('核验引用');
  render();
  modal(
    '题名核验 · ' + x.verified,
    note('仅核对标识对应的题名，仍须核查作者、撤稿状态、原文与具体论点。', x.verified !== '题名匹配') +
      `<p>${esc(x.verifyDetail)}</p>`,
  );
};
actions.decision = (s) => {
  let [id, status] = s.split('|'),
    x = paperBy(id);
  if (status === '排除')
    return modal(
      '排除原因',
      field('留存筛选依据', inp('reason', x.reason, '例如研究对象不符')),
      primary('排除', 'exclude', id),
    );
  Object.assign(x, { status, reason: '' });
  persist('文献' + status, true);
  render();
};
actions.exclude = (id) => {
  let reason = validate(val('reason'));
  if (!reason) throw Error('请写明理由');
  Object.assign(paperBy(id), { status: '排除', reason });
  persist('排除文献', true);
  closeModal();
  render();
};
const extractKeys = [
  '对象与样本量',
  '研究设计',
  '干预或暴露与对照',
  '主要结局与数值',
  '局限和偏倚',
  '下一步与原文页码',
];
actions.extract = (id) => {
  let x = paperBy(id);
  modal(
    '5 分钟读文献',
    `<h3>${esc(x.title)}</h3><details open><summary>第 1 分钟 · 读摘要，确认研究问题</summary><p class="text" style="max-height:165px;overflow:auto">${esc(x.summary || '请回源查看摘要。')}</p></details><b>第 2 至 4 分钟 · 对照原文填写证据</b><div class="duo">${extractKeys.map((k, i) => field(k, area('ev' + i, x.fields?.[i] || '', '', 2))).join('')}</div>` +
      note('第 5 分钟 · 核查局限和适用性，再决定是否纳入。'),
    primary('保存笔记', 'notes', id),
  );
};
actions.notes = (id) => {
  let x = paperBy(id);
  x.fields = extractKeys.map((_, i) => validate(val('ev' + i)));
  x.notes = extractKeys.map((k, i) => k + '　' + x.fields[i]).join('\n');
  persist('提取证据', true);
  closeModal();
  render();
};
const matrixRows = () => [
  [
    '题名',
    '作者',
    '年份',
    '刊名',
    'DOI',
    'PMID',
    '数据库',
    '检索日期',
    '检索式',
    '筛选',
    '排除原因',
    ...extractKeys,
    '核验',
    '核验详情',
    '回源',
    '全文',
  ],
  ...p.papers.map((x) => [
    x.title,
    x.authors,
    x.year,
    x.journal,
    x.doi,
    x.pmid,
    x.source,
    x.date,
    x.query,
    x.status,
    x.reason,
    ...extractKeys.map((_, i) => x.fields?.[i]),
    x.verified,
    x.verifyDetail,
    x.link,
    x.full,
  ]),
];
actions.matrix = () => csv('证据矩阵', matrixRows());
actions.flow = () => {
  const r = p.papers;
  const n = r.length - inc();
  function inc() {
    return r.filter((x) => x.status === '纳入' || x.status === '排除').length;
  }
  modal(
    '文献筛选流程',
    `<div class="timeline">${[`在线检索取回 ${p.hits || 0} 条，批内合并 ${p.previewDuplicates || 0} 条`, `选入项目 ${p.selectedHits ?? p.hits ?? 0} 条，合并已有题录 ${p.duplicates || 0} 条`, `中文题录导入 ${p.imports || 0} 条，合并重复 ${p.importDuplicates || 0} 条`, `项目题录 ${r.length} 条（含手动录入）`, `待筛 ${n} 条，排除 ${r.filter((x) => x.status === '排除').length} 条`, `人工纳入 ${included().length} 条`].map((x) => `<div>${x}</div>`).join('')}</div>` +
      note('本表只记录已取回的题录。正式系统评价请另行核实全量检索、全文获取和逐阶段排除理由。'),
    btn('导出证据表', 'matrix', '', 'download'),
  );
};
