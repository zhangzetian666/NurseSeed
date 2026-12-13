// The mini program and the local preview share this adapter. Only the two index
// hosts below are queried. URLs supplied in a search or returned by an index
// are never used as request targets.
const CROSS = 'Crossref';
const EURO = 'Europe PMC';
const TIMEOUT = 16000;
const cjk = /[\u3400-\u9fff]/;
const scalar = (x) => (typeof x === 'string' || typeof x === 'number' ? String(x) : '');
const list = (x) => (Array.isArray(x) ? x : []);
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function clean(value) {
  return scalar(value)
    .replace(/<\/?[a-z][^>]{0,500}>/gi, ' ')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi, (text, entity) => {
      if (entity[0] !== '#') return entities[entity.toLowerCase()] || text;
      const n = Number(entity.slice(1).replace(/^x/i, '0x'));
      return n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' ';
    })
    .replace(/\s+/g, ' ').trim();
}

function doiValue(input) {
  let text = scalar(input).trim().replace(/^doi\s*[:：]\s*/i, '');
  const link = text.match(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\/([^?#]+)/i);
  if (link) {
    try { text = decodeURIComponent(link[1]); } catch (_) { return ''; }
  }
  if (!/^10\.\d{4,9}\/[^\s"\\\x00-\x1f\x7f]{1,225}$/.test(text)) return '';
  if (text.split('/').some((part) => part === '.' || part === '..')) return '';
  return text;
}

function normalize(raw, field) {
  let query = scalar(raw).trim();
  if (!query) throw Error('请输入关键词、部分题名、作者、DOI 或 PMID。');
  if (query.length > 320 || /[\x00-\x1f\ud800-\udfff]/.test(query)) throw Error('请输入 320 字以内的单行检索词。');
  const pmid = query.match(/^(?:https?:\/\/)?(?:pubmed\.ncbi\.nlm\.nih\.gov\/|(?:www\.)?ncbi\.nlm\.nih\.gov\/pubmed\/)([1-9]\d{0,9})\/?(?:[?#].*)?$/i)
    || query.match(/^pmid\s*[:：]?\s*([1-9]\d{0,9})$/i)
    || query.match(/^([1-9]\d{5,9})$/);
  if (pmid) return { query: pmid[1], field: 'pmid' };
  const doi = doiValue(query);
  if (doi) {
    query = doi;
    field = 'doi';
  } else if (field === 'doi' || /^10\.\d|doi\s*[:：]|^pmid\b|https?:\/\/|(?:dx\.)?doi\.org\//i.test(query)) {
    throw Error('请核对完整 DOI、doi.org 链接、PMID 或 PubMed 文章网址。');
  }
  const compact = query.replace(/[０-９]/g, (s) => String(s.charCodeAt(0) - 0xff10)).replace(/[\s()（）\-]/g, '');
  if (/(^|\D)(?:1[3-9]\d{9}|\d{17}[\dXx]|\d{15})(?!\d)|[\w.%-]+@[\w.-]+\.\w+/.test(compact)
      || /(?:住院号|门诊号|病历号|病案号|身份证号?|手机号|床号|家庭住址)|(?:姓名|电话|现病史|主诉|病历|患者|入院记录)[:：]/.test(compact)) {
    throw Error('请移除可能的身份信息或病历内容，只填写公开文献检索词。');
  }
  if (field !== 'doi') query = query.replace(/["“”\\]/g, '').trim();
  if (!query || !['any', 'title', 'author', 'doi'].includes(field)) throw Error('请核对检索词和检索类型。');
  return { query, field };
}

function searchUrl(source, query, field) {
  const encoded = encodeURIComponent(query);
  if (source === CROSS) {
    const base = 'https://api.crossref.org/works';
    if (field === 'doi') return base + '/' + encoded;
    const key = field === 'any' ? 'bibliographic' : field;
    return base + '?query.' + key + '=' + encoded +
      '&rows=20&select=DOI,title,author,abstract,container-title,issued';
  }
  const tag = { title: 'TITLE', author: 'AUTH', doi: 'DOI' }[field];
  const term = field === 'pmid' ? 'EXT_ID:' + query + ' AND SRC:MED'
    : tag ? tag + ':"' + query + '"' : query;
  const limit = field === 'pmid' || field === 'doi' ? 1 : 10;
  return 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&pageSize=' + limit + '&query=' +
    encodeURIComponent(term);
}

function crossAuthor(a) {
  const first = clean(a.given), last = clean(a.family);
  if (last === first) return last || clean(a.name);
  return cjk.test(last) ? last + first : (first + ' ' + last).trim();
}

function row(item, source) {
  const cross = source === CROSS;
  const doi = doiValue(cross ? item.DOI : item.doi);
  const pmid = !cross && /^[1-9]\d{0,9}$/.test(scalar(item.pmid)) ? String(item.pmid) : '';
  const pmc = !cross && /^PMC[1-9]\d{0,11}$/.test(scalar(item.pmcid)) ? item.pmcid : '';
  const full = pmc ? 'https://pmc.ncbi.nlm.nih.gov/articles/' + pmc + '/' : '';
  let link = '';
  if (pmid) link = 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/';
  else if (doi) link = 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/');
  else if (!cross && /^[A-Z]{2,8}$/.test(scalar(item.source)) && /^[A-Za-z0-9][\w.-]{0,63}$/.test(scalar(item.id))) {
    link = 'https://europepmc.org/article/' + item.source + '/' + item.id;
  }
  const dates = list((item.issued || {})['date-parts']);
  const journal = ((item.journalInfo || {}).journal || {}).title || item.journalTitle;
  return {
    title: clean(cross ? list(item.title)[0] : item.title), source, doi, pmid,
    authors: cross ? list(item.author).filter(Boolean).map(crossAuthor).filter(Boolean).join(', ') : clean(item.authorString),
    journal: clean(cross ? list(item['container-title'])[0] : journal),
    year: clean(cross ? list(dates[0])[0] : item.pubYear),
    summary: clean(cross ? item.abstract : item.abstractText),
    link: link || full, full,
  };
}

const key = (s) => s.toLowerCase().replace(/[\s,，.。:：;；、\-–—'‘’"“”()（）]/g, '');
function parse(data, source, query, field) {
  const body = typeof data === 'string' ? JSON.parse(data) : data;
  let entries;
  if (source === CROSS) {
    const message = body.message;
    entries = field === 'doi' && message && message.DOI ? [message] : message.items;
  } else entries = body.resultList.result;
  if (!Array.isArray(entries)) throw Error();
  const terms = query.split(/[\s,，]+/).map(key).filter(Boolean);
  const contains = (text) => terms.every((word) => key(text).includes(word));
  const found = entries.slice(0, 20).filter(Boolean).map((x) => row(x, source)).filter((r) => {
    if (!r.title || !r.link) return false;
    if (field === 'doi') return r.doi.toLowerCase() === query.toLowerCase();
    if (field === 'pmid') return r.pmid === query;
    if (field === 'title') return contains(r.title);
    if (field === 'author' && cjk.test(query)) return r.authors.split(/[,，]/).some(contains);
    if (field === 'any' && cjk.test(query)) return contains([r.title, r.authors, r.summary, r.journal].join(' '));
    return true;
  });
  if (field === 'author') {
    const nursing = (paper) => /护理|护士|护生|临床|患者|病房|康复|重症|病人|\bnurs(?:e|es|ing)\b/i.test(paper.title + ' ' + paper.journal);
    found.sort((a, b) => Number(nursing(b)) - Number(nursing(a)));
  }
  return found.slice(0, 10);
}

function fetchSource(source, query, field) {
  return new Promise((resolve) => {
    // Europe PMC occasionally needs more than 20 seconds. Other results are
    // already usable while it runs, and a slow source cannot block forever.
    const timeout = source === EURO ? 27000 : TIMEOUT;
    let task, done = false;
    function finish(rows, error) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ rows, error: error ? source + ' ' + error : '' });
    }
    const timer = setTimeout(() => {
      finish([], '请求超时，请稍后重试。');
      if (task && typeof task.abort === 'function') task.abort();
    }, timeout);
    const failed = (e) => {
      const msg = scalar(e && e.errMsg);
      finish([], /timeout|超时/i.test(msg) ? '请求超时，请稍后重试。'
        : /domain|合法域名/i.test(msg) ? '请求域名未配置，请联系管理员。'
          : '连接失败，请检查网络或代理后重试。');
    };
    try {
      task = wx.request({
        url: searchUrl(source, query, field), method: 'GET', timeout, dataType: 'json',
        success(res) {
          if (done) return;
          if (res.statusCode === 404 && field === 'doi') return finish([]);
          if (res.statusCode === 429) return finish([], '访问频率受限，请稍后重试。');
          if (res.statusCode !== 200) return finish([], '服务返回 ' + res.statusCode + '，请稍后重试。');
          try { finish(parse(res.data, source, query, field)); }
          catch (_) { finish([], '返回的文献数据无法读取，请稍后重试。'); }
        },
        fail: failed,
      });
    } catch (_) { failed(); }
  });
}

function merge(rows, paper) {
  const index = rows.findIndex((old) => {
    if (old.doi && paper.doi) return old.doi.toLowerCase() === paper.doi.toLowerCase();
    if (old.pmid && paper.pmid) return old.pmid === paper.pmid;
    return paper.year && paper.year === old.year && key(paper.title) === key(old.title);
  });
  if (index === -1) return rows.push(paper);
  const merged = Object.assign({}, rows[index]);
  Object.keys(paper).forEach((k) => { if (!merged[k]) merged[k] = paper[k]; });
  if (!merged.source.includes(paper.source)) merged.source += ' · ' + paper.source;
  if (paper.summary.length > merged.summary.length) merged.summary = paper.summary;
  rows[index] = merged;
}

function search(query, field = 'any', onUpdate) {
  const rows = [], errors = [];
  const snapshot = () => ({ rows: rows.slice(), errors: errors.slice() });
  const update = () => { if (typeof onUpdate === 'function') onUpdate(snapshot()); };
  let input;
  try { input = normalize(query, field); }
  catch (error) {
    errors.push(error.message);
    update();
    return Promise.resolve(snapshot());
  }
  const sources = input.field === 'pmid' ? [EURO] : cjk.test(input.query) ? [CROSS] : [CROSS, EURO];
  return Promise.all(sources.map((source) => fetchSource(source, input.query, input.field).then((result) => {
    result.rows.forEach((paper) => merge(rows, paper));
    if (result.error) errors.push(result.error);
    update();
  }))).then(snapshot);
}

module.exports = { search };
