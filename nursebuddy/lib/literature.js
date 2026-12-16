// The mini program and the local preview share this adapter. Only the two index
// hosts below are queried. URLs supplied in a search or returned by an index
// are never used as request targets.
const CROSS = 'Crossref';
const EURO = 'Europe PMC';
const TIMEOUT = 16000;
const MAX_PAGES = 10;
const PAGE_SIZE = { [CROSS]: 20, [EURO]: 10 };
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
  let text = scalar(input).trim().replace(/^doi(?:\s*[:：]\s*|\s+)/i, '');
  const link = text.match(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\/([^?#]+)/i);
  if (link) {
    try { text = decodeURIComponent(link[1]); } catch (_) { return ''; }
  }
  if (!/^10\.\d{4,9}\/[^\s"\\\x00-\x1f\x7f]{1,225}$/.test(text)) return '';
  if (text.split('/').some((part) => part === '.' || part === '..')) return '';
  return text;
}

function normalize(raw, field) {
  let query = scalar(raw).replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).trim();
  if (!query) throw Error('请输入关键词、部分题名、作者、DOI 或 PMID。');
  if (query.length > 320 || /[\x00-\x1f\ud800-\udfff]/.test(query)) throw Error('请输入 320 字以内的单行检索词。');
  const tag = field === 'any' && query.match(/^(作者|author|题名|题目|篇名|标题|title)\s*:\s*(.*)$/i);
  if (tag) {
    field = /作者|author/i.test(tag[1]) ? 'author' : 'title';
    query = tag[2].trim();
  }
  // References often include a final full stop or an enclosing pair of brackets.
  // Balanced parentheses can be part of a DOI (e.g. older Elsevier identifiers).
  let id = query.replace(/[.,;。]+$/, '').trim().replace(/^\((.+)\)$/, '$1').trim().replace(/[.,;。]+$/, '');
  if (id.endsWith(')') && (id.match(/\)/g) || []).length > (id.match(/\(/g) || []).length) id = id.slice(0, -1);
  const pmid = id.match(/^(?:https?:\/\/)?(?:pubmed\.ncbi\.nlm\.nih\.gov\/|(?:www\.)?ncbi\.nlm\.nih\.gov\/pubmed\/)([1-9]\d{0,9})\/?(?:[?#].*)?$/i)
    || id.match(/^(?:https?:\/\/)?europepmc\.org\/(?:article|abstract)\/med\/([1-9]\d{0,9})\/?(?:[?#].*)?$/i)
    || id.match(/^pmid\s*:?\s*([1-9]\d{0,9})$/i)
    || (field === 'doi' && id.match(/^([1-9]\d{0,9})$/))
    || (field === 'any' && id.match(/^([1-9]\d{5,9})$/));
  if (pmid) return { query: pmid[1], field: 'pmid' };
  const pmc = id.match(/^(?:pmcid\s*:?\s*)?(PMC[1-9]\d{0,11})$/i)
    || id.match(/^(?:https?:\/\/)?(?:pmc\.ncbi\.nlm\.nih\.gov\/articles|(?:www\.)?ncbi\.nlm\.nih\.gov\/pmc\/articles|europepmc\.org\/(?:article\/pmc|articles))\/(PMC[1-9]\d{0,11})\/?(?:[?#].*)?$/i);
  if (pmc) return { query: pmc[1].toUpperCase(), field: 'pmcid' };
  const doi = doiValue(id);
  if (doi) {
    query = doi;
    field = 'doi';
  } else if (field === 'doi' || /^10\.\d|doi\s*[:：]|^pm(?:c)?id\b|https?:\/\/|(?:dx\.)?doi\.org\//i.test(query)) {
    throw Error('请核对 DOI、PMID、PMCID 或相应文章网址。');
  }
  const compact = query.replace(/[０-９]/g, (s) => String(s.charCodeAt(0) - 0xff10)).replace(/[\s()（）\-]/g, '');
  if (/(^|\D)(?:1[3-9]\d{9}|\d{17}[\dXx]|\d{15})(?!\d)|[\w.%-]+@[\w.-]+\.\w+/.test(compact)
      || /(?:住院号|门诊号|病历号|病案号|身份证号?|手机号|床号|家庭住址)|(?:姓名|电话|现病史|主诉|病历|患者|入院记录)[:：]/.test(compact)) {
    throw Error('请移除可能的身份信息或病历内容，只填写公开文献检索词。');
  }
  if (field !== 'doi') query = query.replace(/["“”《》\\]/g, '').trim();
  if (!query || !['any', 'title', 'author', 'doi'].includes(field)) throw Error('请核对检索词和检索类型。');
  return { query, field };
}

function searchUrl(source, query, field, page) {
  const encoded = encodeURIComponent(query);
  if (source === CROSS) {
    const base = 'https://api.crossref.org/works';
    if (field === 'doi') return base + '/' + encoded;
    const key = field === 'any' ? 'bibliographic' : field;
    return base + '?query.' + key + '=' + encoded +
      '&rows=' + PAGE_SIZE[CROSS] + (page.offset ? '&offset=' + page.offset : '') +
      '&select=DOI,title,subtitle,original-title,author,abstract,container-title,issued';
  }
  const tag = { title: 'TITLE', author: 'AUTH', doi: 'DOI' }[field];
  const term = field === 'pmid' ? 'EXT_ID:' + query + ' AND SRC:MED'
    : field === 'pmcid' ? 'PMCID:' + query
    : tag ? tag + ':"' + query + '"' : query;
  const limit = isIdentifier(field) ? 1 : PAGE_SIZE[EURO];
  return 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&pageSize=' + limit + '&query=' +
    encodeURIComponent(term) + (page.cursor ? '&cursorMark=' + encodeURIComponent(page.cursor) : '');
}

function crossAuthor(a) {
  const first = clean(a.given), last = clean(a.family);
  if (last === first) return last || clean(a.name);
  return cjk.test(last) ? last + first : (first + ' ' + last).trim();
}

const isIdentifier = (field) => ['doi', 'pmid', 'pmcid'].includes(field);
const fold = (s) => (s.normalize ? s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '') : s).toLowerCase();
const key = (s) => fold(s).replace(/[\s,，.。:：;；、\-–—'‘’"“”()（）/《》]/g, '');
function authorNames(item, source) {
  if (source === CROSS) return list(item.author).filter(Boolean).map(crossAuthor).filter(Boolean);
  const names = list((item.authorList || {}).author).filter(Boolean).map(a =>
    clean(a.fullName) || [clean(a.lastName), clean(a.firstName || a.initials)].filter(Boolean).join(' ')).filter(Boolean);
  return names.length ? names : clean(item.authorString).split(/[,，;；、]/).filter(Boolean);
}

// Aiken LH, Linda H. Aiken and Aiken, L.H. should resolve to one person.
// Matching separate query terms across co-authors would return unrelated papers.
function authorMatch(name, query) {
  if (cjk.test(query)) return key(name).includes(key(query));
  const parts = (v) => fold(v).split(/[\s,，]+/).map(key).filter(Boolean);
  const request = parts(query), person = parts(name);
  if (!request.length || !person.length) return false;
  if (request.every(word => person.includes(word))) return true;
  const initials = (tokens) => tokens.map(word => word.length <= 2 ? word : word[0]).join('');
  // Accept initials only if one side actually supplied an abbreviated name.
  for (const family of [request[0], request[request.length - 1]]) {
    if (!person.includes(family) || family.length < 2) continue;
    const left = request.filter(w => w !== family), right = person.filter(w => w !== family);
    if (!left.length || !right.length) continue;
    if (left.some(w => w.length > 2 && !right.includes(w)) && right.some(w => w.length > 2)) continue;
    const ask = initials(left), got = initials(right);
    if (got.startsWith(ask) || (right.every(w => w.length <= 2) && ask.startsWith(got))) return true;
  }
  return false;
}

function row(item, source) {
  const cross = source === CROSS;
  const doi = doiValue(cross ? item.DOI : item.doi);
  const rawPmid = item.pmid || (item.source === 'MED' ? item.id : '');
  const rawPmc = item.pmcid || (item.source === 'PMC' ? item.id : '');
  const pmid = !cross && /^[1-9]\d{0,9}$/.test(scalar(rawPmid)) ? String(rawPmid) : '';
  const pmc = !cross && /^PMC[1-9]\d{0,11}$/i.test(scalar(rawPmc)) ? rawPmc.toUpperCase() : '';
  const full = pmc ? 'https://pmc.ncbi.nlm.nih.gov/articles/' + pmc + '/' : '';
  let link = '';
  if (pmid) link = 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/';
  else if (doi) link = 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/');
  else if (!cross && /^[A-Z]{2,8}$/.test(scalar(item.source)) && /^[A-Za-z0-9][\w.-]{0,63}$/.test(scalar(item.id))) {
    link = 'https://europepmc.org/article/' + item.source + '/' + item.id;
  }
  const dates = list((item.issued || {})['date-parts']);
  const journal = ((item.journalInfo || {}).journal || {}).title || item.journalTitle;
  let title = clean(cross ? list(item.title)[0] : item.title);
  if (cross) {
    const subtitle = clean(list(item.subtitle)[0]);
    const original = clean(list(item['original-title'])[0]);
    if (subtitle && !key(title).includes(key(subtitle))) title = [title, subtitle].filter(Boolean).join(' · ');
    if (original && !key(title).includes(key(original))) title = [title, original].filter(Boolean).join(' / ');
  }
  return {
    title, source, doi, pmid,
    authors: (!cross && clean(item.authorString)) || authorNames(item, source).join(', '),
    journal: clean(cross ? list(item['container-title'])[0] : journal),
    year: clean(cross ? list(dates[0])[0] : item.pubYear),
    summary: clean(cross ? item.abstract : item.abstractText),
    link: link || full, full,
  };
}

function parse(data, source, query, field, page) {
  const body = typeof data === 'string' ? JSON.parse(data) : data;
  let entries;
  if (source === CROSS) {
    const message = body.message;
    entries = field === 'doi' && message && message.DOI ? [message] : message.items;
  } else entries = body.hitCount === 0 ? [] : body.resultList.result;
  if (!Array.isArray(entries)) throw Error();
  // The indexes paginate unfiltered records. Advance by the raw count, even when
  // all matches on this page are duplicates or are excluded by the field filter.
  entries = entries.slice(0, PAGE_SIZE[source]);
  const offset = page.offset + entries.length;
  const total = Number(source === CROSS ? body.message['total-results'] : body.hitCount);
  const cursor = source === EURO ? scalar(body.nextCursorMark) : '';
  const hasNext = !isIdentifier(field) && entries.length > 0 &&
    (Number.isFinite(total) ? offset < total : entries.length === PAGE_SIZE[source]) &&
    (source === CROSS || Boolean(cursor && cursor !== page.cursor && cursor.length <= 2048));
  const terms = query.split(/[\s,，、]+/).map(key).filter(word => word && word !== 'and');
  const contains = (text) => {
    const target = key(text);
    return terms.length && terms.every((word) => {
      if (target.includes(word)) return true;
      if (field !== 'any' || !cjk.test(word)) return false;
      // 老年患者跌倒 also occurs as 老年住院患者跌倒. Keep each substantive
      // term and relax adjacency only for a general keyword search.
      const parts = word.split(/(患者|护士|护理|老年|病人|住院|术后|儿童|照护者|重症)/).filter(Boolean);
      return parts.length > 1 && parts.every(part => part.length >= 2 && target.includes(part));
    });
  };
  const found = entries.filter(Boolean)
    .filter(item => field !== 'author' || authorNames(item, source).some(name => authorMatch(name, query)))
    .map((x) => row(x, source)).filter((r) => {
    if (!r.title || !r.link) return false;
    if (field === 'doi') return r.doi.toLowerCase() === query.toLowerCase();
    if (field === 'pmid') return r.pmid === query;
    if (field === 'pmcid') return r.full === 'https://pmc.ncbi.nlm.nih.gov/articles/' + query + '/';
    if (field === 'title') return contains(r.title);
    if (field === 'any' && cjk.test(query)) return contains([r.title, r.authors, r.summary, r.journal].join(' '));
    return true;
  });
  if (field === 'author') {
    const nursing = (paper) => /护理|护士|护生|临床|患者|病房|康复|重症|病人|\bnurs(?:e|es|ing)\b/i.test(paper.title + ' ' + paper.journal);
    found.sort((a, b) => Number(nursing(b)) - Number(nursing(a)));
  } else if (field === 'any' && cjk.test(query)) {
    const rank = (r) => key(r.title).includes(key(query)) ? 2 : Number(contains(r.title));
    found.sort((a, b) => rank(b) - rank(a));
  }
  return { rows: found, offset, cursor, hasNext };
}

function fetchSource(source, query, field, page) {
  return new Promise((resolve) => {
    // Europe PMC occasionally needs more than 20 seconds. Other results are
    // already usable while it runs, and a slow source cannot block forever.
    const timeout = source === EURO ? 27000 : TIMEOUT;
    let task, done = false;
    function finish(result, error) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(error ? { error: source + ' ' + error } : result);
    }
    const timer = setTimeout(() => {
      finish(null, '请求超时，请稍后重试。');
      if (task && typeof task.abort === 'function') task.abort();
    }, timeout);
    const failed = (e) => {
      const msg = scalar(e && e.errMsg);
      finish(null, /timeout|超时/i.test(msg) ? '请求超时，请稍后重试。'
        : /domain|合法域名/i.test(msg) ? '请求域名未配置，请联系管理员。'
          : '连接失败，请检查网络或代理后重试。');
    };
    try {
      task = wx.request({
        url: searchUrl(source, query, field, page), method: 'GET', timeout, dataType: 'json',
        success(res) {
          if (done) return;
          if (res.statusCode === 404 && field === 'doi' && source === CROSS) return finish({ rows: [] });
          if (res.statusCode === 429) return finish(null, '访问频率受限，请稍后重试。');
          if (res.statusCode !== 200) return finish(null, '服务返回 ' + res.statusCode + '，请稍后重试。');
          try { finish(parse(res.data, source, query, field, page)); }
          catch (_) { finish(null, '返回的文献数据无法读取，请稍后重试。'); }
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
  let input;
  try { input = normalize(query, field); }
  catch (error) {
    const result = { rows: [], errors: [error.message], hasMore: false, retry: false, capped: false, canSkip: false };
    if (typeof onUpdate === 'function') onUpdate(result);
    return Promise.resolve(result);
  }
  const sources = ['pmid', 'pmcid'].includes(input.field) ? [EURO]
    : cjk.test(input.query) && input.field !== 'doi' ? [CROSS] : [CROSS, EURO];
  const pages = sources.map(source => ({ source, offset: 0, cursor: '', count: 0, error: '', next: true }));
  const rows = [];
  const canAdvance = page => page.next && page.count < MAX_PAGES;
  function snapshot() {
    const errors = pages.map(p => p.error).filter(Boolean);
    return {
      rows: rows.slice(), errors, more,
      retry: errors.length > 0,
      hasMore: pages.some(canAdvance),
      canSkip: errors.length > 0 && pages.some(p => !p.error && canAdvance(p)),
      capped: pages.some(p => p.next && p.count >= MAX_PAGES),
    };
  }
  // Keep continuation state private to this search. No shared cursor, no repeated
  // downloads of a successful page, and no papers or search history on disk.
  let pending;
  function more(update, skipFailed = false) {
    if (pending) return pending;
    const retry = pages.some(p => p.error);
    const targets = pages.filter(p => canAdvance(p) && (!retry || (skipFailed ? !p.error : p.error)));
    pending = Promise.all(targets.map(async page => {
      const result = await fetchSource(page.source, input.query, input.field, page);
      page.error = result.error || '';
      if (!page.error) {
        page.count++;
        page.cursor = result.cursor;
        page.offset = result.offset;
        page.next = !!result.hasNext;
        result.rows.forEach(paper => merge(rows, paper));
      }
      if (typeof update === 'function') update(snapshot());
    })).then(() => {
      pending = null;
      return snapshot();
    }, error => {
      pending = null;
      throw error;
    });
    return pending;
  }
  return more(onUpdate);
}

module.exports = { search };
