// The catalogue is the same one used for the Word documents and desktop app.
// Only ids and small user preferences are written to WeChat storage.
const nursingLibrary = (() => {
const packaged=typeof module!=='undefined';
const all = packaged ? require('./buddy-data') : buddyItems;
const retrieval = packaged ? require('./retrieval') : nursingSearch;
const groups = [
  { name: '选题库', kind: 'topic' },
  { name: '文书模板', kind: 'form' },
  { name: '汇报提纲', kind: 'slides' },
  { name: '术语卡', kind: 'term' },
  { name: '自测', kind: 'quiz' },
  { name: '科研工具', kind: 'tools' },
].map((group) => Object.assign(group, { count: all.filter((x) => x.category === group.name).length }));
const clinical = packaged ? require('./clinical') : nursingClinical;
const combined = clinical.records.concat(all);
const categories = groups.concat(clinical.tabs.map(t=>({name:t.name,count:t.count,kind:'book-'+t.key})));
const byId = Object.assign({}, clinical.byId);
const kind = {};
groups.forEach((group) => { kind[group.name] = group.kind; });
all.forEach((x) => { byId[x.id] = x; });
function lookup(id) {
  return typeof id === 'string' && /^(?:nb\d{3}|c[ctsfj]\d{2})$/.test(id) ? byId[id] : undefined;
}
function validIds(value) {
  return Array.isArray(value) ? Array.from(new Set(value.filter(lookup))) : [];
}
function items(ids, section, query, likes) {
  const request = retrieval.parse(query);
  const rows = ids ? ids.map(lookup).filter(Boolean) : !section && request.empty ? all : combined;
  const result=[];
  for(const x of rows){
    if(section && section!=='全部' && x.category!==section)continue;
    const hit = retrieval.match(x,request);
    if(!hit)continue;
    let summary=x.summary;
    if(hit.excerpt) {
      summary=hit.excerpt.trim().replace(/^\d+[.　]\s*/,'').replace(/_+/g,'').replace(/\n+/g,' · ');
      if(summary.length>130)summary=summary.slice(0,130)+'…';
    }
    result.push({
      id:x.id,title:x.title,category:x.category,kind:kind[x.category]||'book',
      summary,liked:likes.includes(x.id),rank:hit.rank,
    });
  }
  if (!request.empty) result.sort((a,b)=>b.rank-a.rank);
  return result;
}
const glossary = [];
const quizzes = {};
all.forEach((x) => {
  if (x.category === '术语卡') {
    x.lines.forEach((line, i) => {
      const parts = line.split('　');
      glossary.push({ key: x.id + '-' + i, id: x.id, term: parts[0], definition: parts.slice(1).join('　') });
    });
  }
  if (x.category === '自测') {
    quizzes[x.id] = x.lines.map((line) => {
      const parts = line.split('\n');
      const answer = parts.pop().match(/^参考答案 ([ABC])　(.+)$/);
      return { question: parts.shift().replace(/^\d+\.\s*/, ''), choices: parts,
        correct: 'ABC'.indexOf(answer[1]), why: answer[2] };
    });
  }
});
function terms(q) {
  const request=retrieval.parse(q);
  return glossary.filter(x=>retrieval.match({title:x.term,summary:x.definition},request));
}
function paragraphs(x) {
  return x.lines.map((s, i) => {
    const text = s.replace(/^\d+[.　]\s*/, '').replace(/[_]{3,}/g, '').trim();
    const parts = text.split(x.category === '术语卡' ? '　' : '\n');
    const title = parts.shift();
    return { n: i + 1, title, body: parts.join('\n').replace(/^填写区$/, '').trim() };
  });
}
return { all, combined, categories, groups, kind, lookup, validIds, items, terms, quizzes, paragraphs };
})();
if(typeof module!=='undefined')module.exports=nursingLibrary;
