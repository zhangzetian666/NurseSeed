// Preview responses stay in memory. The request object doubles as a project-scoped generation token.
const searchSessions = new WeakMap();
const searchFields = { any: '综合', title: '题名', author: '作者', doi: 'DOI' };
const publicIndexes = ['PubMed', 'Europe PMC', 'Crossref', 'OpenAlex'];
function isLocalSource(s) {
  return s === '项目题录' || Object.hasOwn(cnSources, s);
}
function searchScope(query, source, field) {
  if (isLocalSource(source)) return [];
  if (/^\d+\[uid\]$/i.test(query) && source==='auto') return ['PubMed','Europe PMC'];
  if (source === '双库检索') return ['PubMed', 'Europe PMC'];
  if (publicIndexes.includes(source)) return [source];
  if (field === 'doi') return ['Crossref', 'OpenAlex', 'PubMed', 'Europe PMC'];
  if (/\[(?:MeSH Terms|mh|tiab|Author|au|Title|Title\/Abstract|uid|PMID|AID)\]/i.test(query))
    return ['PubMed'];
  return /\p{Script=Han}/u.test(query) ? ['OpenAlex', 'Crossref'] : ['PubMed', 'Europe PMC', 'Crossref','OpenAlex'];
}
function searchParams(query, source, field) {
  query=String(query || '').normalize('NFKC').trim();
  const tagged = query.match(/^(作者|author|题目|题名|标题|篇名|title)\s*[:：]\s*(.*)$/i);
  if (field === 'any' && tagged) {
    field = /作者|author/i.test(tagged[1]) ? 'author' : 'title';
    query = tagged[2].trim();
  }
  if (!query) {
    if (!isLocalSource(source)) throw Error('请输入关键词、作者、部分题名或 DOI');
    return { query, source, field };
  }
  const pmid = articlePmid(query.replace(/[。,.、;]+$/, '')) || query.match(/^([1-9]\d{0,9})\[uid\]$/i)?.[1];
  if (pmid && (/^(?:PMID|https?:\/\/)/i.test(query) || /\[uid\]$/i.test(query) || (['any','doi'].includes(field) && query.length >= 6))) {
    if (isLocalSource(source)) return { query: pmid, source, field: 'any',pmid };
    return { query: pmid + '[uid]', source: ['auto','双库检索','Europe PMC'].includes(source) ? source : 'PubMed', field: 'any' };
  }
  const raw = articleDoi(query.replace(/^(?:dx\.)?doi\.org\//i,'https://doi.org/'));
  if (raw) {
    field = 'doi';
    query = raw;
  } else if (field === 'doi' || /^https?:\/\/(?:dx\.)?doi\.org\/|^doi\s*[:：]/i.test(query))
    throw Error('请填写完整 DOI 或 doi.org 文章链接');
  else if (/^https?:\/\//i.test(query)) throw Error('请输入题名、作者、DOI 或 PubMed 文章链接');
  return { query: validate(query), source, field };
}
function projectMatches(x, r) {
  if (r.source !== '项目题录' && !x.source.split('、').includes(r.source)) return false;
  if (!r.query) return true;
  if (r.pmid) return articleIds(x).pmid===r.pmid;
  if (r.field === 'doi') return x.doi?.toLowerCase() === r.query.toLowerCase();
  const fields =
    r.field === 'title'
      ? [x.title]
      : r.field === 'author'
        ? [x.authors]
        : [x.title, x.authors, x.summary, x.journal, x.pmid, x.doi, x.year];
  const fold=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{M}]+/gu,'');
  const hay=fields.filter(Boolean).map(s=>fold(String(s)));
  const groups=r.query.normalize('NFKC').split(/\s+OR\s+/i).map(group=>group.split(/[\s,，、;；]+/)
    .filter(w=>!/^and$/i.test(w)).map(fold).filter(Boolean));
  return groups.some(words=>words.length && words.every(word=>hay.some(s=>s.includes(word))));
}
function searchSources(value) {
  const opts = (rows) =>
    rows
      .map(
        ([s, label]) => `<option value="${esc(s)}" ${s === value ? 'selected' : ''}>${esc(label)}</option>`,
      )
      .join('');
  return `<select id="source" aria-label="检索来源"><optgroup label="在线索引">${opts([['auto', '中英文自动'], ...publicIndexes.map((k) => [k, k]), ['双库检索', '双库检索']])}</optgroup><optgroup label="本地 · 仅已导入">${opts([['项目题录', '本项目全部'], ...Object.keys(cnSources).map((k) => [k, k + ' · 已导入'])])}</optgroup></select>`;
}
function searchContext(source) {
  if (isLocalSource(source))
    return source === '项目题录'
      ? '在当前项目已保存的题录中筛选，可留空查看全部。'
      : '仅筛选此项目已导入的' + esc(source) + '题录。可用「导入题录」补充文献。';
  if (source === 'auto')
    return '中文检索 OpenAlex、Crossref，英文检索 PubMed、Europe PMC、Crossref、OpenAlex。仅发送检索词。';
  if (source === '双库检索') return '同时查询 PubMed 和 Europe PMC。可使用英文关键词及布尔检索式。';
  return '在线查询 ' + esc(source) + '。仅发送检索词，结果在本页预览。';
}
function searchHistory(owner) {
  return esc((owner.searches || []).join('\n') || '尚无检索或导入记录');
}
function searchButton() {
  return primary('检索', 'search', '', 'search', 'id="searchStart"');
}
function searchPanel() {
  const r = searchSessions.get(p),
    source = r?.source ?? p.source ?? 'auto',
    field = r?.field ?? p.searchField ?? 'any';
  const suggestions = [p.topic, ...strategy(p.topic).slice(1)];
  return `<section class="card literatureSearch">
    <div class="between wrap"><h3>中英文文献检索</h3>
    <div class="row wrap"><span class="muted small">本项目导入来源</span>${Object.keys(cnSources)
      .map((name) => btn(name, 'cnPick', name, '', 'link small'))
      .join('')}</div></div>
    <div class="searchLine">${searchSources(source)}<label><span class="srSearch">检索字段</span>${sel('searchField', Object.entries(searchFields), field)}</label>
      ${inp('query', r?.query ?? p.query ?? '', '关键词、作者、题名、DOI 或 PMID', 'type="search" aria-label="检索词" autocomplete="off"')}
      ${searchButton()}</div>
    <div id="searchContext" class="muted small">${searchContext(source)}</div>
    <div class="pillset"><small>试试联网检索</small>${['住院患者跌倒', 'pressure injury nursing'].map((q) => btn(q, 'onlineQuery', q, 'search', 'chip')).join('')}${btn('示例文献 · 防跌研究', 'onlineQuery', '10.1136/bmj.39499.546030.BE', 'book-open', 'chip')}${btn('PRISMA 2020', 'onlineQuery', '10.1136/bmj.n71', 'book-open', 'chip')}</div>
    <details class="searchAdvanced"><summary>检索建议与历史记录</summary>
    ${suggestions.map((q, i) => `<div class="row"><b>${['项目主题', 'PubMed', 'Europe PMC'][i]}</b><span class="grow">${esc(q)}</span>${btn('填入', 'suggestQuery', i, '', 'link')}</div>`).join('')}
    <div class="row wrap"><small>万方、知网、维普网和中华医学会支持本地题录检索。在线索引的覆盖范围与各库不同。</small>${btn('核对 MeSH', 'open', 'https://meshb.nlm.nih.gov/', 'external-link', 'link small')}</div>
    <p id="searchHistory" class="text muted">${searchHistory(p)}</p></details></section>
    <div id="searchMsg" role="status">${searchStatus(r)}</div>
    <div id="searchResults">${searchPreview(r)}</div>`;
}
function searchStatus(r) {
  if (!r?.rows) return '';
  const loading = r.waiting.size > 0;
  const related=typeof nursingClinical==='undefined'||r.local||r.field!=='any'||!r.query?'':nursingClinical.search('',r.query.replace(/\[uid\]$/i,'')).slice(0,3);
  const alt=!r.local && r.field==='any' && typeof nursingSearch!=='undefined'?nursingSearch.english(r.query):'';
  const otherWords=alt?'<div class="pillset"><small>相关英文检索词</small>'+btn(alt,'fillEnglish',alt,'languages','chip')+'<small>点击填入，可修改后检索</small></div>':'';
  const suggested = related?.length ? '<div class="pillset"><small>本机资料与原文</small>'+related.map(c=>btn(c.name,'buddyView',c.id,'book-open','chip')).join('')+'</div>':'';
  return otherWords+suggested+`<div class="between wrap"><div>${loading ? '<i class="searchProgress"></i>' : ''}<b>${loading ? '检索中' : r.local ? '项目内匹配' : '检索预览'} · ${r.rows.length} 条</b>　<span class="muted">${esc(searchFields[r.field])}　${esc(r.query || r.source)}</span></div>${btn(loading ? '停止等待' : '收起结果', 'resetSearch', '', 'x', 'link small')}</div>
 <div class="searchCounts">${r.rows.length ? tag('含摘要 ' + r.rows.filter((x) => x.summary).length + ' 条', 'green') : ''}${r.indexes.map((index) => tag(index + ' ' + (r.waiting.has(index) ? '查询中' : r.errors[index] ? '请求失败' : r.counts[index] + ' 条'), r.errors[index] ? 'orange' : 'blue')).join('')}${r.duplicates ? tag('合并重复 ' + r.duplicates + ' 条', 'green') : ''}</div>
 ${Object.entries(r.errors)
   .map(([name, msg]) => `<div class="searchFailure">${esc(name)}　${esc(msg)}</div>`)
   .join('')}`;
}
function previewRow(x, i, r) {
  const saved = r.local ? x : p.papers.find((item) => samePaper(x, item));
  const ids = [x.doi && 'DOI ' + x.doi, x.pmid && 'PMID ' + x.pmid].filter(Boolean).join('　');
  const meta = [x.journal || '刊名待核', x.year || '年份待核'].join(' · ');
  const alert = /retract|erratum|correction:/i.test(x.kind + ' ' + x.title);
  return `<article class="searchPaper">
 ${r.local ? '' : `<input type="checkbox" data-result="${i}" aria-label="选择第 ${i + 1} 条" ${r.picks.has(i) ? 'checked' : ''} ${r.added.has(i) ? 'disabled' : ''}>`}
 <div class="searchInfo">
 <div class="row wrap">${tag(x.source, 'blue')}${saved ? tag('项目中 · ' + saved.status, 'green') : ''}${alert ? tag('含撤稿或更正标志', 'orange') : ''}<small>${esc(meta)}</small></div>
 <h3>${esc(x.title || '未提供题名')}</h3><p class="muted">${esc(x.authors || '未提供作者')}</p>
 ${ids ? `<small>${esc(ids)}</small>` : ''}
 <details ${r.expanded.has(i) ? 'open' : ''}><summary>${x.summary ? '查看摘要' : '查看题录详情'}</summary>
 <div class="text">${esc(x.summary || '此来源未提供摘要，可核对原文后在项目中补充证据笔记。')}</div>
 </details>${x.summary ? `<p class="summaryLead">${esc(x.summary.slice(0, 150))}${x.summary.length > 150 ? '…' : ''}</p>` : '<small class="noAbstract">未提供摘要</small>'}
 <div class="row wrap">${paperButtons(x, 'link small')}${saved ? btn('阅读与提取', 'extract', saved.id, 'notebook-pen', 'link small') : ''}</div>
 </div></article>`;
}
function searchPreview(r) {
  if (!r?.rows) return '';
  const canLoad=!r.local && !r.waiting.size;
  const controls=canLoad?'<div class="row wrap">'+
    (r.more.size ? btn('查看更多文献','moreSearch','','chevrons-down','soft'):'')+
    (Object.keys(r.errors).length ? btn('重试失败来源','retrySearch','','refresh-cw'):'')+
    (r.capped?'<small>部分来源已查前 10 页，可增加关键词缩小范围。</small>':'')+
    '</div>':'';
  if (!r.rows.length) {
    if (r.waiting.size) return '';
    const failed = !r.local && r.indexes.every((k) => r.errors[k]);
    return note(
      failed
        ? '暂时无法取得检索结果，请检查网络或切换索引重试。'
        : r.local
          ? '当前项目未匹配到题录。可清空关键词、切换来源或导入题录。'
          : r.field === 'author'
            ? '当前索引未找到匹配作者。中文姓名可尝试拼音或用文章题名、DOI 检索，注意核对同名作者。'
            : '未检索到匹配记录。可缩短题名、切换作者字段，或核对 DOI。',
      failed,
    )+controls;
  }
  return `<section class="card searchList">
 ${
   r.local
     ? ''
     : `<div class="between wrap searchTools"><div class="row"><button class="link" ${act('searchAll')}>全选</button>${btn('清空选择', 'searchNone', '', '', 'link')}<small id="searchSelected">已选 ${r.picks.size} 条</small></div>
 ${primary('加入项目', 'keepSearch', '', 'folder-plus', 'id="searchKeep"' + (r.picks.size ? '' : ' disabled'))}</div>`
 }
 <div class="searchRows">${r.rows.map((x, i) => previewRow(x, i, r)).join('')}</div>${controls}</section>`;
}
function drawSearch(r) {
  if (page !== 'lit' || !$('searchResults')) return;
  const scroller = $('searchResults').querySelector('.searchRows');
  if (scroller && r.rows.length)
    r.expanded = new Set(
      Array.from(scroller.querySelectorAll('details')).flatMap((el, i) => (el.open ? [i] : [])),
    );
  const top = scroller?.scrollTop || 0;
  $('searchMsg').innerHTML = searchStatus(r);
  $('searchResults').innerHTML = searchPreview(r);
  const after = $('searchResults').querySelector('.searchRows');
  if (after) after.scrollTop = top;
  icons();
}
function resetSearchPreview() {
  searchSessions.set(p, { query: $('query').value, source: val('source'), field: val('searchField') });
  $('searchResults').innerHTML = $('searchMsg').innerHTML = '';
  $('searchContext').innerHTML = searchContext(val('source'));
  if ($('searchStart').disabled) {
    $('searchStart').outerHTML = searchButton();
    icons();
  }
}
actions.resetSearch = changes.searchField = () => resetSearchPreview();
inputs.query = () => {
  const previous = searchSessions.get(p);
  if (previous?.autoField) $('searchField').value = 'any';
  resetSearchPreview();
};
changes.source = (source) => {
  if (Object.hasOwn(cnSources, source)) p.cnDb = source;
  const [, en, eu] = strategy(p.topic);
  if ([en, eu].includes(val('query')))
    $('query').value =
      source === 'PubMed' ? en : source === 'Europe PMC' || source === '双库检索' ? eu : '';
  resetSearchPreview();
};
actions.onlineQuery = (query = '') => {
  if (page !== 'lit' || $('modal').open) go('lit');
  $('source').value = 'auto';
  $('searchField').value = 'any';
  $('query').value = query;
  resetSearchPreview();
  if (query.trim()) return actions.search();
  $('query').focus();
};
actions.fillEnglish=term=>{
  $('source').value='auto';
  $('query').value=term;
  $('searchField').value='any';
  resetSearchPreview();
  $('query').focus();
};
actions.suggestQuery = (i) => {
  $('source').value = ['auto', 'PubMed', 'Europe PMC'][i];
  $('searchField').value = 'any';
  $('query').value = [p.topic, ...strategy(p.topic).slice(1)][i];
  resetSearchPreview();
  $('query').focus();
};
document.addEventListener('keydown', (e) => {
  if (e.target.id !== 'query' || e.key !== 'Enter' || e.isComposing || e.repeat) return;
  e.preventDefault();
  actions.search().catch((err) => toast(err.message));
});
function updatePicks(r) {
  const boxes = $('searchResults').querySelectorAll('input[data-result]');
  r.picks = new Set(
    Array.from(boxes)
      .filter((el) => el.checked && !el.disabled)
      .map((el) => Number(el.dataset.result)),
  );
  $('searchSelected').textContent = '已选 ' + r.picks.size + ' 条';
  $('searchKeep').disabled = !r.picks.size;
}
document.addEventListener('change', (e) => {
  if (e.target.matches('#searchResults input[data-result]')) updatePicks(searchSessions.get(p));
});
function setPicks(checked) {
  const r = searchSessions.get(p);
  if (!r?.rows?.length || r.local) return;
  for (const el of $('searchResults').querySelectorAll('input[data-result]'))
    el.checked = checked && !el.disabled;
  updatePicks(r);
}
actions.searchAll = () => setPicks(true);
actions.searchNone = () => setPicks(false);
actions.keepSearch = () => {
  const r = searchSessions.get(p);
  if (!r?.rows?.length || r.local) throw Error('请先检索文献');
  updatePicks(r);
  if (!r.picks.size) throw Error('请先选择文献');
  const items = [...r.picks].map((i) => r.rows[i]);
  const merged = mergePapers(p.papers, items, r.query);
  for (const i of r.picks) r.added.add(i);
  r.picks.clear();
  p.selectedHits = (p.selectedHits ?? p.hits ?? 0) + items.length;
  p.duplicates = (p.duplicates || 0) + merged;
  const msg = `选入 ${items.length} 条，新增 ${items.length - merged} 条，合并已有题录 ${merged} 条`;
  (p.searches ??= []).unshift(stamp() + '　' + r.query + '　' + msg);
  filterPaper = '全部';
  persist('选入检索题录', true);
  render();
  toast(msg);
};
actions.search = async () => {
  const owner = p;
  const params = searchParams(val('query'), val('source'), val('searchField'));
  const { query, source, field } = params;
  const indexes = searchScope(query, source, field),
    local = !indexes.length;
  const r = {
    ...params,
    autoField: field !== val('searchField'),
    indexes,
    local,
    rows: [],
    waiting: new Set(), more:new Set(), pages:{}, cursors:{}, capped:false,
    counts: {},
    errors: {},
    duplicates: 0,
    picks: new Set(),
    added: new Set(),
    expanded: new Set([0]),
  };
  searchSessions.set(owner, r);
  $('searchResults').innerHTML = '';
  $('query').value = query;
  $('source').value = source;
  $('searchField').value = field;
  $('searchContext').innerHTML = searchContext(source);
  if (local) {
    r.rows = owner.papers.filter((x) => projectMatches(x, r));
    drawSearch(r);
    return;
  }
  return fetchSearchPages(owner,r,indexes);
};
actions.moreSearch=()=>{
  const r=searchSessions.get(p);
  if(r?.more?.size)return fetchSearchPages(p,r,[...r.more]);
};
actions.retrySearch=()=>{
  const r=searchSessions.get(p);
  if(r?.errors)return fetchSearchPages(p,r,Object.keys(r.errors));
};
async function fetchSearchPages(owner,r,indexes) {
  if(!indexes.length||r.local||r.waiting.size)return;
  const {query,source,field}=r;
  for (const index of indexes) {
    r.waiting.add(index);
    r.more.delete(index);
    delete r.errors[index];
  }
  const current = () => searchSessions.get(owner) === r;
  const visible = () => current() && p === owner && page === 'lit';
  drawSearch(r);
  await Promise.all(
    indexes.map(async (index) => {
      try {
        const pageNumber=(r.pages[index]||0)+1;
        const options={source:index,query,field,page:pageNumber};
        if(r.cursors[index])options.cursor=r.cursors[index];
        const result = await host('search',options);
        const rows=Array.isArray(result)?result:result?.rows;
        if(!Array.isArray(rows))throw Error('索引未返回有效题录，请重试。');
        if (!current()) return;
        const first = !r.rows.length;
        r.pages[index]=pageNumber;
        r.counts[index]=(r.counts[index]||0)+rows.length;
        r.cursors[index]=typeof result.cursor==='string'?result.cursor:'';
        if(pageNumber>=10)r.capped=true;
        if(result.hasMore && field!=='doi' && !/^\d+\[uid\]$/i.test(query)){
          if(pageNumber<10)r.more.add(index);
        }
        owner.selectedHits ??= owner.hits || 0;
        owner.hits = (owner.hits || 0) + rows.length;
        const count = mergePapers(r.rows, rows, query);
        owner.previewDuplicates = (owner.previewDuplicates || 0) + count;
        r.duplicates += count;
        // A slower index may supply the abstract for a citation that was just selected.
        for (const i of r.added) mergePapers(owner.papers, [r.rows[i]], query);
        if (first && r.rows.length) r.picks.add(0);
      } catch (err) {
        if (current()) r.errors[index] = err.message || '网络请求失败';
      } finally {
        r.waiting.delete(index);
        if (visible()) drawSearch(r);
      }
    }),
  );
  if (!current() || !S.projects.includes(owner)) return;
  owner.query = query;
  owner.searchField = field;
  owner.source = source;
  const counts = r.indexes.map((k) => k + ' ' + (r.errors[k] ? '本次请求失败' : r.counts[k] + ' 条')).join('，');
  owner.lastSearch = `${counts}，去重后 ${r.rows.length} 条`;
  const history=(owner.searches ??= []);
  const pos=r.history ? history.indexOf(r.history) : -1;
  r.history=[stamp(), searchFields[field], query, owner.lastSearch].join('　');
  if(pos>=0)history[pos]=r.history;
  else history.unshift(r.history);
  if (visible()) $('searchHistory').textContent = owner.searches.join('\n');
  await persist(p === owner ? '在线检索预览' : '');
}
