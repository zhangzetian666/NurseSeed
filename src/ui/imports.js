// No credentials or database sessions enter the app. Import only the user's exported citations.
const cnSources = { 万方: '万方', 知网: '知网', 维普网: '维普网', 中华医学会: '中华医学会' };
actions.cnPick = (source) => {
  if (!Object.hasOwn(cnSources, source)) return;
  p.cnDb = source;
  $('source').value = source;
  changes.source(source);
};
const refTags = {
  title: 'TI T1 %T Title 题名 标题 篇名 文献题名',
  authors: 'AU A1 %A Author Authors 作者 著者',
  journal: 'JO JF JA JT T2 SO %J Journal Source 期刊 期刊名 来源 来源刊名 刊名 文献来源',
  year: 'PY Y1 YR DP %D Year 年 出版年 出版日期 年份 发表时间',
  summary: 'AB N2 %X Abstract Summary 摘要 中文摘要',
  doi: 'DO %R DOI',
  link: 'UR %U URL 链接 网址',
  pmid: 'PMID',
};
function refField(v) {
  const key = v.trim().replace(/[{}]/g, '').split('-').pop().toLowerCase();
  return Object.keys(refTags).find((f) => refTags[f].toLowerCase().split(' ').includes(key));
}
function splitRefs(text, sep) {
  const rows = [];
  let row = [],
    v = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' && (quoted || !v)) {
      if (quoted && text[i + 1] === '"') {
        v += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === sep || c === '\n')) {
      row.push(v.trim());
      v = '';
      if (c === '\n') {
        rows.push(row);
        row = [];
      }
    } else v += c;
  }
  if (quoted) throw Error('引号不完整，请核对表格格式');
  row.push(v.trim());
  rows.push(row);
  return rows;
}
function parseReferences(text, source) {
  if (!Object.hasOwn(cnSources, source)) throw Error('请选择数据库');
  if (text.length > 3145728) throw Error('请分批导入，每批文件不超过 3 MB');
  text = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();
  const list = [];
  function add(data) {
    if (!data.title?.trim()) return;
    if (list.length >= 500) throw Error('每次请导入不超过 500 条题录');
    const x = { source, full: '', kind: '' };
    for (let f of Object.keys(refTags)) x[f] = (data[f] || '').trim();
    x.year = x.year.match(/(?:18|19|20)\d\d/)?.[0] || '';
    x.pmid = x.pmid.match(/^\d{1,10}$/)?.[0] || '';
    x.doi =
      x.doi
        .replace(/^(?:doi\s*[:：]\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i, '')
        .match(/^10\.\d{4,9}\/\S{1,220}$/i)?.[0] || '';
    try {
      const u = new URL(x.link);
      if (
        u.protocol !== 'https:' ||
        u.port ||
        u.username ||
        u.password ||
        ![
          'www.cnki.net',
          'kns.cnki.net',
          'www.cqvip.com',
          'qikan.cqvip.com',
          'www.yiigle.com',
          'rs.yiigle.com',
          'www.wanfangdata.com.cn',
          's.wanfangdata.com.cn',
          'd.wanfangdata.com.cn',
          'doi.org',
        ].includes(u.hostname)
      )
        throw Error();
      x.link = u.href;
    } catch {
      x.link = x.doi ? 'https://doi.org/' + x.doi : '';
    }
    validate([x.title, x.summary, x.authors, x.journal].join('\n'));
    list.push(x);
  }
  let first = text.split('\n', 1)[0],
    sep = first.includes('\t') ? '\t' : ',';
  if (first.includes(sep) && first.split(sep).some((s) => refField(s.replaceAll('"', '')) === 'title')) {
    const [header, ...body] = splitRefs(text, sep);
    const keys = header.map(refField);
    for (let row of body) {
      let obj = {};
      keys.forEach((k, i) => {
        if (k) obj[k] = row[i];
      });
      add(obj);
    }
  } else {
    let record = {},
      last;
    function finish() {
      add(record);
      record = {};
      last = null;
    }
    for (let line of text.split('\n')) {
      let gb = line.match(
        /^\s*(?:\[\d+\]\s*)?(.+?)[.．]\s*(.+?)\[J(?:\/OL)?\][.．]?\s*([^,，]+)[,，]\s*((?:18|19|20)\d{2})/i,
      );
      if (gb) {
        finish();
        add({
          authors: gb[1],
          title: gb[2],
          journal: gb[3],
          year: gb[4],
          doi: line.match(/10\.\d{4,9}\/[^\s，。]+/i)?.[0].replace(/\.$/, ''),
        });
        continue;
      }
      let m =
        line.match(/^\s*(\{[^}]+\}|[\w\u4e00-\u9fff-]+)\s*[:：]\s*(.*)$/) ||
        line.match(/^\s*([A-Z0-9]{2,4})\s+-\s*(.*)$/) ||
        line.match(/^(%[A-Za-z0-9]|[A-Z0-9]{2})\s+(.*)$/);
      if (!m) {
        if (last && /^\s+\S/.test(line)) record[last] += ' ' + line.trim();
        continue;
      }
      const [, tag, value] = m;
      if (/^(TY|ER|RT|%0|\{Reference Type\}|SrcDatabase-来源库)$/i.test(tag)) {
        finish();
        continue;
      }
      let key = refField(tag);
      if (key === 'title' && record.title) finish();
      last = key;
      if (!key) continue;
      if (record[key] && key === 'authors') record[key] += '、' + value;
      else if (!record[key] || tag === 'JF') record[key] = value;
    }
    finish();
  }
  if (!list.length)
    throw Error('没有识别到题名，请使用带字段的题录文件、带题名表头的表格或 GB/T 7714 期刊引用。');
  return list;
}
let citationDraft;
actions.cnImport = () => {
  citationDraft = null;
  const query = validate(val('query'));
  modal(
    '导入中文题录',
    `<div class="duo">${field('来源库', sel('refSource', Object.keys(cnSources), p.cnDb || '万方'))}${field('本批检索词', inp('refQuery', query))}</div>` +
      note(
        '支持 RIS、EndNote、RefWorks、NoteExpress、知网研学、GB/T 7714 期刊引用以及带表头的 CSV 或制表符表格。一次最多 500 条，仅导入获准使用的题录。',
      ) +
      field('粘贴检索结果，或选择本机文件', area('refText', '', '题名\t作者\t年份\t刊名\tDOI', 6)) +
      '<div id="refPreview"></div>',
    btn('选择文件', 'refSelect', '', 'folder-open') +
      primary('预览题录', 'refPreview', '', 'list-checks') +
      primary('确认导入', 'cnRefSave', '', 'check', 'id="refConfirm" disabled'),
  );
};
function clearPreview() {
  citationDraft = null;
  $('refPreview').innerHTML = '';
  $('refConfirm').disabled = true;
}
inputs.refText = changes.refSource = clearPreview;
actions.refSelect = async () => {
  const target = $('refText');
  const s = await host('bibliography');
  if (!target || target !== $('refText')) return;
  if (s !== null) {
    clearPreview();
    $('refText').value = s;
    actions.refPreview();
  }
};
actions.refPreview = () => {
  clearPreview();
  const items = parseReferences(val('refText'), val('refSource'));
  citationDraft = items;
  $('refPreview').innerHTML =
    `<strong>识别到 ${items.length} 条，请核对数量、题名和来源</strong><div style="max-height:230px;overflow:auto">${items.map((x) => `<label class="row" style="padding:7px 0"><input style="width:auto" type="checkbox" checked><span>${esc(x.title)}<br><small>${esc([x.authors, x.year, x.journal].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</div>`;
  $('refConfirm').disabled = false;
};
actions.cnRefSave = () => {
  const query = validate(val('refQuery'));
  let boxes = $('refPreview').querySelectorAll('input');
  const items = citationDraft?.filter((_, i) => boxes[i]?.checked);
  if (!items?.length) throw Error('请预览并勾选要导入的题录');
  const n = mergePapers(p.papers, items, query);
  p.cnDb = items[0].source;
  p.cnQuery = query;
  p.imports = (p.imports || 0) + items.length;
  p.importDuplicates = (p.importDuplicates || 0) + n;
  const msg = `${p.cnDb} 导入 ${items.length} 条，合并重复 ${n} 条`;
  (p.searches ??= []).unshift(stamp() + '　' + query + '　' + msg);
  p.lastSearch = msg;
  resetSearchPreview();
  filterPaper = '全部';
  citationDraft = null;
  persist('导入中文题录', true);
  closeModal();
  render();
  toast(msg);
};
