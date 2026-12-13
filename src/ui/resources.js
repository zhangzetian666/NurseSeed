// These are launchers. No project data, model tokens or browser sessions are shared.
names.buddy = 'nursebuddy';
const hubTabs = [
  ['home', '首页', 'house'],
  ['gallery', '分类', 'layout-grid'],
  ['favorites', '收藏', 'star'],
  ['mine', '我的', 'user-round'],
];
const hubPages = hubTabs.map(([k]) => k);
for (let [k, label] of hubTabs) names[k] = label;
function hubMenu() {
  return `<nav class="hubMenu">${hubTabs.map(([k, label, i]) => goBtn(label, k, i, k === page ? 'chosen' : '')).join('')}</nav>`;
}
const services = [
  {
    id: 'mini',
    name: 'nursebuddy',
    desc: '护理科研资料 · 不限下载次数',
    type: '自有资料库',
    tone: 'green',
    tip: '扫描网页二维码进入 nursebuddy 的 GitHub 资料目录，点击文档名获取 Word 文件。也可在本机打开资料库。',
  },
  {
    id: 'gallery',
    name: '医护 PPT 模板库',
    desc: '12 个场景 · 120 套原创模板',
    type: '本机模板',
    tone: 'blue',
  },
  {
    id: 'yixiao',
    name: '医小演 AI',
    desc: '输入主题，生成医护演示文稿',
    type: '外部网页',
    tone: 'orange',
    url: 'https://yixiaoyan.com/?distId=655',
    tip: '用手机扫码，或在电脑浏览器打开医小演。请先核对网站的隐私与计费说明，再输入已脱敏的主题。',
  },
];
const miniSource = () => S.nursebuddyQR || 'buddy.png';
const resourceImage = (x) => (x.id === 'gallery' ? '' : x.url ? x.id + '.png' : miniSource());
const isFavorite = (id) => S.favorites?.includes(id) || false;
function star(id, name) {
  let on = isFavorite(id),
    label = esc((on ? '取消收藏' : '收藏') + ' ' + name);
  return btn(
    '',
    'star',
    id,
    'star',
    'plain saveStar' + (on ? ' saved' : ''),
    `aria-pressed="${on}" aria-label="${label}" title="${label}"`,
  );
}
actions.star = (id) => {
  S.favorites = isFavorite(id) ? S.favorites.filter((x) => x !== id) : [...(S.favorites || []), id];
  persist('更新收藏');
  render();
};
function resourceCards(items) {
  return `<div class="resourceCards">${items.map((x) => `<article class="resource card"><button class="resourceOpen" ${act('resource', x.id)}><span class="qrThumb">${resourceImage(x) ? `<img alt="${x.name}二维码" src="${esc(resourceImage(x))}">` : x.id === 'gallery' ? '<span class="galleryIcon">' + icon('presentation') + '</span>' : icon('qr-code')}</span><span class="grow"><h3>${x.name}</h3><small>${x.desc}</small>${tag(x.type, x.tone)}</span><span class="toDetail">${x.id === 'gallery' ? '进入模板库' : x.url ? '查看与打开' : '浏览资料'} ${icon('chevron-right')}</span></button>${star(x.id, x.name)}</article>`).join('')}</div>`;
}
pages.home =
  () => `<section class="hero hubHero"><img src="hero.svg" alt=""><div class="eyebrow">${icon('sparkles')}　护研智核　/　NURSESEED</div><h1>医护资源 · 一站聚合</h1><p>护理科研、医护 PPT 模板与 AI 演示生成</p><div class="row">${primary('新建科研任务', 'start', '', 'plus')}${p ? goBtn('继续上次项目', 'card', 'folder-open') : btn('体验示例', 'sample', '', 'play-circle')}</div></section>
<div class="sectionTitle between wrap"><h2>常用入口</h2><div class="row">${goBtn('我的收藏', 'favorites', 'star', 'link')}${btn('生成演示', 'startAI', '', 'sparkles', 'link')}</div></div>${resourceCards(services)}<div class="externalNote">${icon('info')} 医小演 AI 在默认浏览器打开，软件不会将项目内容传给网站。请勿上传可识别的患者信息。</div>${quickTasks()}`;
actions.resource = (id) => {
  if (id === 'gallery') return go('gallery');
  if (id === 'mini') return go('buddy');
  return showQr(id);
};
function showQr(id) {
  const x = services.find((x) => x.id === id);
  const src = resourceImage(x);
  modal(
    x.name,
    `<div class="qrDetail">${src ? `<img alt="${x.name}入口" src="${esc(src)}">` : '<p>请在设置中导入可用的nursebuddy 小程序码。</p>'}<strong>${x.url || (S.nursebuddyQR ? 'nursebuddy · 自定义小程序码' : 'nursebuddy · GitHub 资料网页码')}</strong></div>${note(id === 'mini' && S.nursebuddyQR ? '使用微信扫一扫，请核对小程序名称。' : x.tip)}${x.url ? '<small>第三方服务的账户、费用及资料授权由对应网站管理。</small>' : ''}`,
    btn('关闭', 'close') +
      (src ? btn('保存图片', 'saveQR', id, 'download') : '') +
      (x.url
        ? primary('浏览器打开', 'resourceLink', id, 'external-link')
        : src
          ? primary('打开资料库', 'go', 'buddy', 'library')
          : goBtn('去设置', 'settings', 'settings-2', 'primary')),
  );
}
actions.resourceLink = async (id) => {
  const x = services.find((x) => x.id === id);
  if (!x?.url) return;
  await host('open', { url: x.url });
  closeModal();
};
actions.saveQR = async (id) => {
  const x = services.find((x) => x.id === id),
    img = document.querySelector('.qrDetail img');
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  canvas.getContext('2d').drawImage(img, 0, 0);
  const ok = await host('export', { name: x.name + '入口.png', data: canvas.toDataURL().split(',')[1] });
  if (ok) {
    closeModal();
    toast('已保存入口图片');
  }
};
function miniSettings() {
  return `<section class="card between wrap"><div><h3>nursebuddy 小程序码</h3><p class="muted">${S.nursebuddyQR ? '使用本机导入的图片' : '默认使用资料网页码。可导入正式微信小程序码替换。'}</p></div><div class="row">${S.nursebuddyQR ? btn('恢复默认', 'resetMini') : ''}${btn('导入小程序码', 'loadMini', '', 'image-plus')}</div></section>`;
}
actions.loadMini = async () => {
  let src = await host('mini');
  if (!src) return;
  S.nursebuddyQR = src;
  await persist('导入小程序码');
  render();
  showQr('mini');
};
actions.resetMini = () =>
  ask('恢复默认资料网页码', note('将移除本机导入的图片。'), '恢复默认', () => {
    delete S.nursebuddyQR;
    persist('恢复默认小程序码');
    render();
  });
pages.mine = () =>
  title('我的', window.nurseWeb ? '项目和偏好保存在当前浏览器' : '当前 Windows 用户 · 项目和偏好保存在本机', goBtn('设置', 'settings', 'settings-2')) +
  `<div class="card between wrap"><div class="row"><span class="avatar">L${S.level}</span><div><h3>${roles[S.role]}</h3><small>${levels[S.level]}　·　${S.model ? '已配置模型' : '本地模式'}</small></div></div>${btn('修改偏好', 'profile', '', 'sliders-horizontal', 'soft')}</div><div class="trio mt">${[
    ['projects', '我的项目', S.projects.length, 'folders'],
    ['favorites', '我的收藏', S.favorites?.length || 0, 'star'],
    ['vault', '知识与授权', S.library.length, 'library-big'],
  ]
    .map(
      ([k, label, n, i], j) =>
        `<button class="option" ${act('go', k)}>${badge(i, j)}<div><h3>${label}</h3><small>${n} 条记录</small></div></button>`,
    )
    .join(
      '',
    )}</div><section class="card mt"><div class="between"><h2>最近项目</h2>${goBtn('操作记录', 'audit', 'history', 'link')}</div>${projectRows(5) || emptyProjects()}</section>`;
pages.favorites = () => {
  const web = services.filter((x) => isFavorite(x.id)),
    local = deckTemplates.filter((x) => isFavorite(x.id)),
    buddy = buddyItems.filter((x) => isFavorite(x.id));
  return (
    title(
      '我的收藏',
      `已收藏 ${web.length} 个资源入口、${local.length} 套本机模板和 ${buddy.length} 份资料`,
      goBtn('浏览分类', 'gallery', 'layout-grid'),
    ) +
    (web.length ? resourceCards(web) : '') +
    (local.length ? `<div class="sectionTitle"><h2>本机模板</h2></div>${templateCards(local)}` : '') +
    (buddy.length ? btn('查看 nursebuddy 收藏资料（' + buddy.length + '）', 'likedDocs', '', 'star') : '') +
    (web.length + local.length + buddy.length
      ? ''
      : `<div class="card empty">${badge('star', 3)}<h3>还没有收藏</h3><p>点击资源或模板上的星标，即可在这里找到它。</p></div>`)
  );
};
actions.likedDocs = () => {
  buddySearch = '';
  buddyType = '已收藏';
  go('buddy');
};
let buddyType = '全部',
  buddySearch = '';
const buddyCategories = ['全部', ...new Set(buddyItems.map((x) => x.category)), '已收藏'];
function buddyRows() {
  const term = buddySearch.trim().toLowerCase();
  let list = buddyItems.filter(
    (x) =>
      (buddyType === '全部' || (buddyType === '已收藏' ? isFavorite(x.id) : x.category === buddyType)) &&
      [x.title, x.summary, ...x.lines].join(' ').toLowerCase().includes(term),
  );
  return list.length
    ? `<div class="trio">${list.map((x) => `<section class="card stack"><div class="between">${tag(x.category, 'green')}${btn(isFavorite(x.id) ? '已收藏' : '收藏', 'star', x.id, 'star', isFavorite(x.id) ? 'link saved' : 'link')}</div><h3>${esc(x.title)}</h3><small class="grow">${esc(x.summary)}</small><div class="between">${btn('查看内容', 'buddyView', x.id, 'book-open', 'link')}${btn('下载 Word', 'buddyWord', x.id, 'download', 'soft')}</div></section>`).join('')}</div>`
    : note('没有找到资料，试试其他关键词或分类。');
}
pages.buddy = () =>
  title(
    'nursebuddy · 护理科研资料库',
    `${buddyItems.length} 份原创资料，支持在本机预览、收藏和重复下载。`,
    btn('手机扫码', 'buddyQR', '', 'qr-code') + goBtn('开始选题', 'topic', 'lightbulb', 'primary'),
  ) +
  `<div class="stack">${inp('buddySearch', buddySearch, '搜索专科、工具或科研术语', 'type="search"')}<div class="pillset">${buddyCategories.map((s) => btn(s, 'buddyType', s, '', 'chip ' + (s === buddyType ? 'active' : ''))).join('')}</div><div id="buddyList">${buddyRows()}</div></div>`;
actions.buddyQR = () => showQr('mini');
actions.buddyType = (v) => {
  buddyType = v;
  render();
};
inputs.buddySearch = (v) => {
  buddySearch = v;
  $('buddyList').innerHTML = buddyRows();
  icons();
};
const buddyFile = (id) => buddyItems.find((x) => x.id === id);
actions.buddyView = (id) => {
  let x = buddyFile(id);
  modal(
    x.title,
    note(x.summary) + `<div class="text">${esc(x.lines.join('\n\n'))}</div>`,
    btn('返回', 'close') + primary('下载 Word', 'buddyWord', id, 'download'),
  );
};
actions.buddyWord = async (id) => {
  let x = buddyFile(id);
  if ($('modal').open) closeModal();
  await word('nursebuddy · ' + x.title, [x.summary, ...x.lines].join('\n\n'));
};
