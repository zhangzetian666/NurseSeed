// The catalogue is the same one used for the Word documents and desktop app.
// Only ids and small user preferences are written to WeChat storage.
const all = require('./buddy-data');
const groups = [
  { name: '选题库', kind: 'topic' },
  { name: '文书模板', kind: 'form' },
  { name: '汇报提纲', kind: 'slides' },
  { name: '术语卡', kind: 'term' },
  { name: '自测', kind: 'quiz' },
  { name: '科研工具', kind: 'tools' },
].map((group) => Object.assign(group, { count: all.filter((x) => x.category === group.name).length }));
const clinical = require('./clinical');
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
const plain = (s) => s.toLowerCase().replace(/[\s·，。、:：]/g, '');
const queries = (s) => s.trim().split(/\s+/).map(plain).filter(Boolean);
function items(ids, section, query, likes) {
  const words = queries(query);
  const rows = ids ? ids.map(lookup).filter(Boolean) : all;
  const matches = words.length && (ids || !section) ? clinical.search('',query) : [];
  const result = [];
  rows.forEach((x) => {
    if (section && section !== '全部' && x.category !== section) return;
    const head = plain(x.category + ' ' + x.title);
    if (x.type && words.length) {
      const hit = matches.find(r=>r.id===x.id);
      if(hit) result.push({id:x.id,title:x.name,category:x.category,kind:'book',summary:x.intro,liked:likes.includes(x.id),rank:hit.rank});
      return;
    }
    const body = plain([x.summary].concat(x.lines).join(' '));
    if (words.some((word) => !head.includes(word) && !body.includes(word))) return;
    const line = words.length && x.lines.find((s) => words.some((word) => plain(s).includes(word)));
    const snippet = line ? line.split('\n')[0].replace(/^\d+[.　]\s*/, '').replace(/_+/g, '').trim() : '';
    result.push({
      id: x.id, title: x.title, category: x.category, kind: kind[x.category] || 'book',
      summary: snippet || x.summary, liked: likes.includes(x.id),
      rank: words.filter((word) => head.includes(word)).length,
    });
  });
  if (!ids && !section && words.length) {
    matches.forEach((x) => result.push({
      id:x.id, title:x.name, category:x.category, kind:'book', summary:x.intro, rank:x.rank, liked:likes.includes(x.id),
    }));
  }
  if (words.length) result.sort((a, b) => b.rank - a.rank);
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
  const words = queries(q);
  return glossary.filter((x) => words.every((word) => plain(x.term + x.definition).includes(word)));
}
function paragraphs(x) {
  return x.lines.map((s, i) => {
    const text = s.replace(/^\d+[.　]\s*/, '').replace(/[_]{3,}/g, '').trim();
    const parts = text.split(x.category === '术语卡' ? '　' : '\n');
    const title = parts.shift();
    return { n: i + 1, title, body: parts.join('\n').replace(/^填写区$/, '').trim() };
  });
}
module.exports = { all, groups, kind, lookup, validIds, items, terms, quizzes, paragraphs };
