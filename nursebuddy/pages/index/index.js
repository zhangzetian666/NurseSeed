const lib = require('../../lib/library');
const literature = require('../../lib/literature');
const retrieval = require('../../lib/retrieval');
const words = require('../../lib/word-data');
const featuredIds = ['nb016', 'nb027', 'nb041', 'nb003', 'nb018', 'nb042'];
const example = ['老年住院患者', '宣教后复述确认', '病区常规宣教', '住院期间每千患者日跌倒次数'];
const empty = () => ['', '', '', ''];
function toast(title) {
  wx.showToast({ title, icon: 'none' });
}
function read(key) {
  try { return wx.getStorageSync(key); } catch (_) { return null; }
}
function store(key, value) {
  try { wx.setStorageSync(key, value); return true; }
  catch (_) { toast('本机空间不足，未保存更改'); return false; }
}
const moveFirst = (id, ids) => [id].concat(ids.filter((other) => other !== id));
const scroll = (scrollTop = 0) => wx.pageScrollTo({ scrollTop, duration: 0 });
const newSearch = () => ({ papers: [], paperErrors: [], paperBusy: false, paperSent: false, paperHasMore: false, paperRetry:false, paperCanSkip:false, paperCapped:false, openPaper: -1 });
const snippet = (text, size) => text.length > size ? text.slice(0, size) + '…' : text;
const bench = require('../../lib/workbench');
Page(Object.assign({}, bench.methods, {
  data: Object.assign(newSearch(), bench.data, {
    count: lib.combined.length,
    sampleSearches:['心理弹性','自护理论','Morse','照护负担'],
    tabs: [
      { id:0, name:'首页', icon:'navhome' }, { id:4, name:'量表库', icon:'navscale' },
      { id:5, name:'理论库', icon:'navtheory' }, { id:3, name:'我的', icon:'navuser' },
    ],
    tab: 0, view: 'main', q: '', section: '全部',
    groups: lib.categories,
    quick: [
      { name: '文书模板', kind: 'form' }, { name: '汇报提纲', kind: 'slides' },
      { name: '术语速查', kind: 'term' }, { name: '科研自测', kind: 'quiz' },
    ],
    items: [], featured: [], likes: [], recent: [], viewed: [], history: 'viewed',
    current: null, liked: false, lines: [], downloading: false,
    fields: ['研究对象', '干预或暴露', '对照条件', '结局及时间'],
    letters: ['P', 'I', 'C', 'O'], hints: example, pico: empty(), result: '', draft: false,
    termQuery: '', termRows: [], termCount: lib.terms('').length,
    paperQuery: '', paperField: 0, englishHint:'',
    paperFields: [
      { id: 'any', name: '关键词', hint: '输入中英文关键词', example: '老年患者跌倒' },
      { id: 'title', name: '题名', hint: '输入部分题名', example: 'pressure injury' },
      { id: 'author', name: '作者', hint: '输入作者姓名', example: 'Aiken LH' },
      { id: 'doi', name: 'DOI / PMID', hint: '编号或文章链接', example: '10.1136/bmj.n71' },
    ],
    quiz: null, scores: {}, completed: 0, reveal: false,
  }),
  onLoad(options = {}) {
    this.trail = [];
    this.offset = 0;
    this.searchNumber = 0;
    const saved = read('pico-v2');
    const draft = Array.isArray(saved) && saved.length === 4 &&
      saved.every((x) => typeof x === 'string' && x.length <= 120) && saved.some((x) => x.trim());
    const scores = {};
    const prior = read('quiz-v2') || {};
    Object.keys(lib.quizzes).forEach((id) => {
      const n = prior[id];
      if (Number.isInteger(n) && n >= 0 && n <= lib.quizzes[id].length) scores[id] = n;
    });
    this.setData({
      likes: lib.validIds(read('likes')), recent: lib.validIds(read('recent')),
      viewed: lib.validIds(read('viewed-v2')), draft: !!draft, pico: draft ? saved : empty(),
      scores, completed: Object.keys(scores).length,
    });
    this.refresh();
    if (lib.lookup(options.id)) this.open(options.id);
    else if (options.tool === 'survey') this.startSurvey();
    else if (options.tool === 'calc') this.beginCalc(Number(options.index) || 0);
    else if (options.tool === 'pico') this.showTool();
    else if (options.tool === 'terms') this.showTerms();
    else if (options.tool === 'literature') this.showLiterature();
  },
  onUnload() {
    this.searchNumber++;
  },
  onShareAppMessage() {
    const { current, view } = this.data;
    const path = '/pages/index/index';
    if (view === 'literature') return { title: '联网查文献 · nursebuddy', path: path + '?tool=literature' };
    if (view === 'survey') return {title:'护理问卷设计 · nursebuddy',path:path+'?tool=survey'};
    if (view === 'calc') return {title:this.data.calc.name+' · nursebuddy',path:path+'?tool=calc&index='+this.data.calcIndex};
    if (current) return { title: current.title + ' · nursebuddy', path: path + '?id=' + current.id };
    if (view === 'terms' || view === 'pico') return {
      title: view === 'terms' ? '护理科研术语速查' : 'PICO 研究问题生成器', path: path + '?tool=' + view,
    };
    return { title: 'nursebuddy · 护理科研资料库', path };
  },
  refresh() {
    const { q, tab, likes, section, history } = this.data;
    const ids = tab === 2 ? likes : tab === 3 ? this.data[history] : null;
    this.setData({
      items: lib.items(ids, tab === 0 ? null : section, q, likes),
      featured: lib.items(featuredIds, '全部', '', likes),
    });
  },
  switchTab(tab, section = '全部') {
    this.trail = [];
    this.setData({ libraryQuery:'', libraryHits:[], tab, section, view: 'main', current: null, quiz: null, q: '', history: 'viewed' });
    this.refresh();
    scroll();
  },
  go(e) {
    this.switchTab(Number(e.currentTarget.dataset.tab));
  },
  exampleSearch(e) {
    this.search({detail:{value:e.currentTarget.dataset.query}});
  },
  search(e) {
    this.setData({ q: e.detail.value });
    this.refresh();
  },
  clearQuery() {
    this.setData({ q: '' });
    this.refresh();
  },
  category(e) {
    const section = e.currentTarget.dataset.category;
    this.setData({ section });
    this.refresh();
    scroll();
  },
  browse(e) {
    this.switchTab(1, e.currentTarget.dataset.category || '全部');
  },
  shortcut(e) {
    const name = e.currentTarget.dataset.kind;
    if (name === 'term') return this.showTerms();
    this.switchTab(1, lib.groups.find((x) => x.kind === name).name);
  },
  history(e) {
    const key = e.currentTarget.dataset.key;
    if (key !== 'recent' && key !== 'viewed') return;
    this.setData({ history: key });
    this.refresh();
  },
  onPageScroll(e) {
    this.offset = e.scrollTop;
  },
  select(e) {
    this.open(e.currentTarget.dataset.id);
  },
  open(id) {
    const x = lib.lookup(id);
    if (!x) return;
    const viewed = moveFirst(id, this.data.viewed);
    if (x.type) {
      store('viewed-v2', viewed);
      this.setData({ viewed });
      return this.openClinical(x);
    }
    this.from = this.data.view;
    this.previousOffset = this.offset;
    this.setData({
      current: x, liked: this.data.likes.includes(id), lines: lib.paragraphs(x), view: 'detail',
      viewed, quiz: null, reveal: false, kind: lib.kind[x.category],
    });
    store('viewed-v2', viewed);
    scroll();
  },
  close() {
    if (this.trail.length) return this.previousView();
    const fromDetail = this.data.view === 'detail';
    if (this.data.view === 'literature') this.resetPapers('', 0);
    this.setData({ current: null, quiz: null, view: fromDetail ? (this.from || 'main') : 'main' });
    this.refresh();
    scroll(fromDetail ? this.previousOffset : this.mainOffset);
  },
  toggle(e) {
    const id = e.currentTarget.dataset.id;
    if (!lib.lookup(id)) return;
    const before = this.data.likes;
    const likes = before.includes(id) ? before.filter((k) => k !== id) : [id].concat(before);
    this.setData({ likes, liked: likes.includes(id) });
    store('likes', likes);
    this.refresh();
  },
  copy() {
    const x = this.data.current;
    const data = x ? [x.title, x.summary].concat(x.lines).join('\n') : this.data.result;
    if (data) wx.setClipboardData({ data, fail: () => toast('复制失败，请长按正文选择') });
  },
  download() {
    const x = this.data.current;
    if (!x || this.data.downloading) return;
    if (x.type) return this.exportClinical();
    this.setData({ downloading: true });
    const fail = () => {
      this.setData({ downloading: false });
      wx.showModal({
        title: '未能打开文档',
        content: '请确认微信版本及剩余存储空间。也可点击复制全文。',
        showCancel: false,
      });
    };
    // The document is in the app. Repeated opens reuse one path per id.
    try {
      const filePath = wx.env.USER_DATA_PATH + '/' + x.id + '.docx';
      wx.getFileSystemManager().writeFile({
        filePath, data: words[x.id], encoding: 'base64', fail,
        success: () => wx.openDocument({
          filePath, fileType: 'docx', showMenu: true, fail,
          success: () => {
            const recent = moveFirst(x.id, this.data.recent);
            this.setData({ recent, downloading: false });
            store('recent', recent);
            this.refresh();
          },
        }),
      });
    } catch (_) { fail(); }
  },
  clearHistory() {
    const history = this.data.history;
    wx.showModal({
      title: history === 'recent' ? '清空文档打开记录？' : '清空最近浏览？',
      content: '保留收藏、已保存的文档和其他记录。',
      confirmText: '清空',
      success: (res) => {
        if (res.confirm && store(history === 'recent' ? 'recent' : 'viewed-v2', [])) {
          this.setData({ [history]: [] });
          this.refresh();
        }
      },
    });
  },
  privacy() {
    wx.showModal({
      title: '资料与隐私',
      content: '资料供科研与教学参考，需核对原始依据。收藏、浏览和文档打开记录、自测成绩、主动保存的 PICO 草稿仅存本机。联网检索会向 Crossref 或 Europe PMC 发送检索词，请勿输入患者信息。检索词与结果不写入本机记录。分享只发送资料或工具入口。清除小程序数据会移除本地记录。',
      showCancel: false,
    });
  },
  showLiterature() {
    this.mainOffset = this.offset;
    this.resetPapers(this.data.q, 0);
    this.setData({ view: 'literature', current: null });
    scroll();
  },
  resetPapers(paperQuery, paperField) {
    // An older request can finish after a new query or after the view closes.
    this.searchNumber++;
    this.paperRows = [];
    this.paperSearch = null;
    this.setData(Object.assign(newSearch(), { paperQuery, paperField, sourcePreview:null, englishHint:paperField===0?retrieval.english(paperQuery):'' }));
  },
  choosePaperField(e) {
    const field = Number(e.currentTarget.dataset.index);
    if (field !== this.data.paperField) this.resetPapers(this.data.paperQuery, field);
  },
  paperInput(e) {
    this.resetPapers(e.detail.value, this.data.paperField);
  },
  clearPapers() {
    this.resetPapers('', this.data.paperField);
  },
  fillEnglish(){
    if(this.data.englishHint)this.resetPapers(this.data.englishHint,0);
  },
  fillPaperExample(e) {
    const field = Number(e.currentTarget.dataset.index);
    this.resetPapers(this.data.paperFields[field].example, field);
  },
  findPapers() {return this.runSearch(false);},
  morePapers() {return this.runSearch(true);},
  otherPapers() {return this.runSearch(true,true);},
  runSearch(more,skipFailed=false) {
    const { paperQuery, paperBusy, paperField, paperFields } = this.data;
    if (paperBusy) return;
    if (!paperQuery.trim()) return toast('请先输入检索词');
    if (more && (!this.paperSearch || !this.data.paperHasMore)) return;
    const number = ++this.searchNumber;
    if (!more) {
      this.paperRows = [];
      this.paperSearch = null;
      this.setData(Object.assign(newSearch(), {paperSent:true}));
    }
    this.setData({paperBusy:true});
    const update = ({rows,errors,hasMore,retry,capped,canSkip}) => {
      if(number !== this.searchNumber)return;
      this.paperRows = rows;
      this.renderPapers(this.data.openPaper);
      this.setData({paperErrors:errors,paperHasMore:!!hasMore,paperRetry:!!retry,paperCapped:!!capped,paperCanSkip:!!canSkip});
    };
    const pending = more ? this.paperSearch.more(update,skipFailed) : literature.search(paperQuery,paperFields[paperField].id,update);
    return pending.then(result=>{
      if(number !== this.searchNumber)return;
      this.paperSearch=result;
      if(result && result.rows)update(result);
      this.setData({paperBusy:false});
    }).catch(() => {
      if(number === this.searchNumber)this.setData({paperBusy:false,paperErrors:['未能读取文献，请稍后重试。']});
    });
  },
  renderPapers(openPaper) {
    // Only the expanded abstract needs to cross the mini program's setData bridge in full.
    const papers = this.paperRows.map((paper, index) => {
      const open = openPaper === index;
      return {
        index, open, title: paper.title, source: paper.source, journal: paper.journal, year: paper.year,
        doi: paper.doi, pmid: paper.pmid, link: paper.link, full: paper.full,
        authors: open ? paper.authors : snippet(paper.authors, 75),
        summary: open ? paper.summary : snippet(paper.summary, 125),
      };
    });
    this.setData({ papers, openPaper });
  },
  togglePaper(e) {
    const index = Number(e.currentTarget.dataset.index);
    this.renderPapers(this.data.openPaper === index ? -1 : index);
  },
  copyPaper(e) {
    const { index, kind } = e.currentTarget.dataset;
    const paper = this.paperRows[Number(index)];
    if (!paper) return;
    const data = kind === 'full' ? paper.full : paper.link;
    if (data) wx.setClipboardData({ data, fail: () => {
      this.renderPapers(Number(index));
      toast('请长按链接手动复制');
    } });
  },
  showTool() {
    this.mainOffset = this.offset;
    this.setData({ view: 'pico', current: null });
    scroll();
  },
  fill(e) {
    const i = Number(e.currentTarget.dataset.i);
    this.setData({ ['pico[' + i + ']']: e.detail.value, result: '' });
  },
  useExample() {
    this.setData({ pico: example.slice(), result: '' });
  },
  clearPico() {
    const clear = () => {
      if (store('pico-v2', [])) this.setData({ pico: empty(), result: '', draft: false });
    };
    if (!this.data.draft) return clear();
    wx.showModal({ title: '清空内容并删除草稿？', content: '已保存的本机草稿将一同移除。',
      confirmText: '清空', success: (res) => { if (res.confirm) clear(); } });
  },
  savePico() {
    const pico = this.data.pico.map((s) => s.trim());
    if (!pico.some(Boolean)) return toast('请先填写研究问题');
    if (store('pico-v2', pico)) {
      this.setData({ draft: true });
      toast('草稿已保存在本机');
    }
  },
  generate() {
    const values = this.data.pico.map((s) => s.trim());
    const a = values[0], b = values[1], c = values[2], d = values[3];
    if (!a || !b || !c || !d) return toast('请填写四项内容');
    this.setData({ result: '在' + a + '中，' + b + '与' + c + '相比，' + d + '有何差异？' });
    wx.pageScrollTo({ scrollTop: 10000, duration: 200 });
  },
  showTerms() {
    this.mainOffset = this.offset;
    this.setData({ view: 'terms', termQuery: '', termRows: lib.terms('') });
    scroll();
  },
  filterTerms(e) {
    const termQuery = e.detail.value;
    this.setData({ termQuery, termRows: lib.terms(termQuery) });
  },
  resetTerms() {
    this.filterTerms({ detail: { value: '' } });
  },
  beginQuiz() {
    const list = lib.quizzes[this.data.current.id];
    if (!list) return;
    this.setData({ quiz: { index: 0, total: list.length, score: 0, chosen: -1, item: list[0] } });
    scroll();
  },
  answer(e) {
    const state = this.data.quiz;
    const chosen = Number(e.currentTarget.dataset.choice);
    if (!state || state.done || state.chosen !== -1 || !state.item.choices[chosen]) return;
    const score = state.score + (chosen === state.item.correct ? 1 : 0);
    this.setData({ quiz: Object.assign({}, state, { chosen, score }) });
  },
  nextQuiz() {
    const { quiz, current, scores } = this.data;
    if (!quiz || quiz.done || quiz.chosen < 0) return;
    const index = quiz.index + 1;
    if (index < quiz.total) {
      this.setData({ quiz: Object.assign({}, quiz, { index, item: lib.quizzes[current.id][index], chosen: -1 }) });
    } else {
      const updated = Object.assign({}, scores, { [current.id]: quiz.score });
      this.setData({ quiz: { done: true, score: quiz.score, total: quiz.total },
        scores: updated, completed: Object.keys(updated).length });
      store('quiz-v2', updated);
    }
    scroll();
  },
  readAnswers() {
    this.setData({ quiz: null, reveal: true });
  },
}));
