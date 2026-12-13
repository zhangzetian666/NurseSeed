const wordData = require('../../lib/word-data');
const all = require('../../lib/buddy-data');
const categories = ['全部', ...new Set(all.map((i) => i.category))];
const lookup = (id) => all.find((i) => i.id === id);
Page({
  data: {
    count: all.length,
    tabs: ['首页', '分类', '收藏', '我的'],
    tab: 0,
    q: '',
    sections: categories,
    section: '全部',
    items: [],
    likes: [],
    recent: [],
    current: null,
    fields: ['研究对象', '干预或暴露', '对照条件', '结局及时间'],
    pico: ['', '', '', ''],
    result: '',
    tool: false,
  },
  onLoad() {
    this.setData({ likes: wx.getStorageSync('likes') || [], recent: wx.getStorageSync('recent') || [] });
    this.refresh();
  },
  refresh() {
    let { q, tab, likes, recent, section } = this.data;
    let source = tab === 3 ? recent.map(lookup).filter(Boolean) : all;
    const term = q.trim().toLowerCase();
    const items = source
      .filter(
        (x) =>
          (tab !== 2 || likes.includes(x.id)) &&
          (section === '全部' || x.category === section) &&
          (!term || [x.title, x.summary, ...x.lines].join(' ').toLowerCase().includes(term)),
      )
      .map(({ id, title, summary, category }) => ({
        id,
        title,
        summary,
        category,
        liked: likes.includes(id),
      }));
    this.setData({ items });
  },
  go(e) {
    this.setData({
      tab: Number(e.currentTarget.dataset.tab),
      current: null,
      tool: false,
      q: '',
      section: '全部',
    });
    this.refresh();
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  search(e) {
    this.setData({ q: e.detail.value });
    this.refresh();
  },
  category(e) {
    this.setData({ section: e.currentTarget.dataset.category });
    this.refresh();
  },
  select(e) {
    let current = lookup(e.currentTarget.dataset.id);
    if (!current) return;
    this.setData({ current, liked: this.data.likes.includes(current.id) });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  close() {
    this.setData({ current: null, tool: false });
    this.refresh();
  },
  toggle(e) {
    let id = e.currentTarget.dataset.id,
      likes = this.data.likes.includes(id)
        ? this.data.likes.filter((k) => k !== id)
        : this.data.likes.concat(id);
    this.setData({ likes, liked: likes.includes(id) });
    wx.setStorageSync('likes', likes);
    this.refresh();
  },
  copy() {
    const x = this.data.current;
    wx.setClipboardData({ data: x ? [x.title, x.summary, ...x.lines].join('\n') : this.data.result });
  },
  download() {
    const x = this.data.current;
    if (!x) return;
    const disk = wx.getFileSystemManager(),
      filePath = wx.env.USER_DATA_PATH + '/' + x.id + '.docx';
    const fail = () =>
      wx.showModal({
        title: '未能打开文档',
        content: '请确认微信版本及剩余存储空间。也可点击复制全文。',
        showCancel: false,
      });
    // The file is part of the application. Repeated opens reuse the same private copy.
    disk.writeFile({
      filePath,
      data: wordData[x.id],
      encoding: 'base64',
      fail,
      success: () =>
        wx.openDocument({
          filePath,
          fileType: 'docx',
          showMenu: true,
          fail,
          success: () => {
            const recent = [x.id, ...this.data.recent.filter((v) => v !== x.id)];
            this.setData({ recent });
            wx.setStorageSync('recent', recent);
          },
        }),
    });
  },
  showTool() {
    this.setData({ tool: true });
  },
  fill(e) {
    const i = e.currentTarget.dataset.i;
    this.setData({ ['pico[' + i + ']']: e.detail.value, result: '' });
  },
  generate() {
    const [a, b, c, d] = this.data.pico.map((s) => s.trim());
    if (!a || !b || !c || !d) return wx.showToast({ title: '请填写四项内容', icon: 'none' });
    this.setData({ result: `在${a}中，${b}与${c}相比，${d}有何差异？` });
  },
});
