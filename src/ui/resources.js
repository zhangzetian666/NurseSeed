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
// Site-wide codes are separate from project data and local overrides. Login,
// foreground resume and the regular account check carry only a content hash.
let managedMini = null, pendingMini = null;
const miniSource = () => managedMini?.image || S.nursebuddyQR || 'buddy.png';
const miniCaption = () => managedMini ? 'nursebuddy · 后台小程序码'
  : S.nursebuddyQR ? 'nursebuddy · 本机小程序码' : 'nursebuddy · GitHub 资料网页码';
function syncMiniCode(sha256) {
  if (typeof sha256 !== 'string' || (sha256 !== '' && !/^[a-f0-9]{64}$/.test(sha256))) return;
  if (pendingMini?.sha256 === sha256) return;
  pendingMini = null; // Supersede an older, slower download, including upon withdrawal.
  if ((managedMini?.sha256 || '') === sha256) return;
  function display(code) {
    managedMini = code;
    // Don't redraw a page with unsaved form edits just to change this icon.
    document.querySelectorAll('[data-x="mini"] .qrThumb img').forEach((el) => { el.src = miniSource(); });
    if ($('modal').open && $('modal').querySelector('.qrDetail[data-mini]')) showQr('mini');
    const settings = $('miniSettings');
    if (settings) settings.outerHTML = miniSettings();
    icons();
  }
  if (!sha256) return display(null);
  const current = { sha256 };
  pendingMini = current;
  host('miniCode', current).then(async (image) => {
    if (current !== pendingMini || typeof image !== 'string' || image.length > 1400000 ||
        !/^data:image\/(?:png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(image)) return;
    const check = new Image();
    check.src = image;
    await check.decode();
    if (check.naturalWidth <= 2048 && check.naturalHeight <= 2048 && current === pendingMini)
      display({ sha256, image });
  }).catch(() => {
    // Keep the last good image and retry at the next authorized check.
  }).finally(() => { if (pendingMini === current) pendingMini = null; });
}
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
  () => `<section class="hero hubHero"><img src="hero.svg" alt=""><div class="eyebrow">${icon('sparkles')}　护研智核　/　NURSESEED</div><h1>医护资源 · 一站聚合</h1><p>护理科研、医护 PPT 模板与 AI 演示生成</p><div class="row wrap">${primary('新建科研任务', 'start', '', 'plus')}${btn('联网查文献', 'onlineQuery', '', 'search')}${p ? goBtn('继续上次项目', 'card', 'folder-open') : btn('体验示例', 'sample', '', 'play-circle')}</div></section>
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
    `<div class="qrDetail" ${id === 'mini' ? 'data-mini' : ''}>${src ? `<img alt="${x.name}入口" src="${esc(src)}">` : '<p>请在设置中导入可用的nursebuddy 小程序码。</p>'}<strong>${x.url || miniCaption()}</strong></div>${note(id === 'mini' && (managedMini || S.nursebuddyQR) ? '可保存图片，在微信扫一扫中从相册选择。请核对小程序名称。' : x.tip)}${x.url ? '<small>第三方服务的账户、费用及资料授权由对应网站管理。</small>' : ''}`,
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
  const description = managedMini ? '使用后台统一发布的小程序码，登录后自动检查更新。'
    : S.nursebuddyQR ? '使用本机导入的图片。后台发布后优先使用后台版本。' : '当前使用资料网页码。可在本机导入正式小程序码。';
  const controls = managedMini ? btn('查看小程序码', 'buddyQR', '', 'qr-code')
    : (S.nursebuddyQR ? btn('恢复默认', 'resetMini') : '') + btn('导入小程序码', 'loadMini', '', 'image-plus');
  return `<section id="miniSettings" class="card between wrap"><div><h3>nursebuddy 小程序码</h3><p class="muted">${description}</p></div><div class="row">${controls}</div></section>`;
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
  `<div class="card between wrap"><div class="row"><span class="avatar">L${S.level}</span><div><h3>${roles[S.role]}</h3><small>${levels[S.level]}　·　${S.model ? '已配置模型' : '内置助手'}</small></div></div>${btn('修改偏好', 'profile', '', 'sliders-horizontal', 'soft')}</div><div class="trio mt">${[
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
    buddy = nursingLibrary.combined.filter((x) => isFavorite(x.id));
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
const buddyCategories = ['全部',...nursingClinical.tabs.map(x=>x.name),...nursingLibrary.groups.map(x=>x.name),'已收藏'];
const buddyFile = id=>nursingLibrary.lookup(id);
const buddyExamples=['心理弹性','自护理论','Morse','作者：Bandura','压疮 AND Braden'];
let buddyLimit=18;
function buddyRows(){
  const favorites=buddyType==='已收藏';
  const list=nursingLibrary.items(favorites?S.favorites || []:null,favorites?'全部':buddyType,buddySearch,S.favorites || []);
  if(!list.length)return '<div class="card empty"><h3>这里没有匹配的资料</h3>'+
    (buddyType!=='全部'?btn('在全部资料中查找','buddyType','全部','library','link'):'<p>可试试简称、少量关键词，或点「联网查文献」查询公开学术索引。</p>')+
    btn('重置筛选','buddyExample','','rotate-ccw','link')+'</div>';
  const cards=list.slice(0,buddyLimit).map(row=>{
    const x=buddyFile(row.id);
    return '<section class="card stack buddyHit"><div class="between">'+tag(x.category,'green')+
      btn(row.liked?'已收藏':'收藏','star',x.id,'star',row.liked?'link saved':'link')+'</div>'+
      '<div><h3>'+esc(x.title)+'</h3>'+(x.type?'<small>'+esc(x.abbr)+'</small>':'')+'</div>'+
      '<p class="grow">'+esc(row.summary)+'</p>'+
      '<div class="between wrap">'+btn(x.type?'正文与出处':'查看内容','buddyView',x.id,'book-open','link')+
      btn('下载 Word','buddyWord',x.id,'download','soft')+'</div></section>';
  }).join('');
  return '<div class="between wrap"><h3>'+esc(buddyType)+' · '+list.length+' 份</h3>'+(list.length>buddyLimit?'<small>显示前 '+buddyLimit+' 份</small>':'')+'</div>'+
    '<div class="trio">'+cards+'</div>'+(list.length>buddyLimit?'<div class="empty">'+btn('继续浏览','buddyMore','','chevron-down')+'</div>':'');
}
pages.buddy = () =>
  title('nursebuddy · 护理科研资料库',
    nursingLibrary.combined.length+' 份本机资料，含 '+nursingClinical.tabs[0].count+' 个概念、'+nursingClinical.tabs[1].count+' 个理论、量表导读及教学文档。',
    btn('手机扫码','buddyQR','','qr-code')+goBtn('开始选题','topic','lightbulb','primary'))+
  '<div class="stack"><section class="card stack"><div class="buddySearchLine">'+
  inp('buddySearch',buddySearch,'概念、理论、作者、题名片段、DOI 或 PMID','type="search" maxlength="220" aria-label="搜索本机资料"')+
  primary('联网查文献','buddyOnline','','search')+'</div>'+
  '<small>输入时仅查本机。空格或 AND 同时匹配多个词，OR 匹配其中一个。点击「联网查文献」会向公开索引发送检索词，请勿填写身份信息。</small>'+
  '<div class="pillset"><small>试试</small>'+buddyExamples.map(s=>btn(s,'buddyExample',s,'','chip')).join('')+'</div></section>'+
  '<div class="pillset">'+buddyCategories.map(s=>btn(s,'buddyType',s,'','chip '+(s===buddyType?'active':''))).join('')+
  '</div><div class="stack" id="buddyList">'+buddyRows()+'</div></div>';
actions.buddyOnline = () => actions.onlineQuery(val('buddySearch'));
actions.buddyQR = () => showQr('mini');
actions.buddyType = (v) => {buddyType=v;buddyLimit=18;render();};
actions.buddyExample = v => {buddySearch=v;actions.buddyType('全部');};
function refreshLibrary(){
  $('buddyList').innerHTML=buddyRows();
  icons();
}
actions.buddyMore=()=>{buddyLimit+=18;refreshLibrary();};
inputs.buddySearch = (v) => {buddySearch=v;buddyLimit=18;refreshLibrary();};
function cardReferences(x){
  return '<section class="readerRefs"><h3>来源与原文</h3><small>查摘要只发送这条文献的公开编号。部分原文需订阅。</small>'+
    nursingClinical.provenance(x).map((ref,i)=>{
      const openable=/^https:\/\/(?:pubmed\.ncbi\.nlm\.nih\.gov|doi\.org|pmc\.ncbi\.nlm\.nih\.gov|www\.ncbi\.nlm\.nih\.gov)\//i.test(ref.url);
      return '<div class="readerRef"><strong>'+(i+1)+'. '+esc(ref.title)+'</strong>'+
        '<div class="address">'+esc(ref.url)+'</div><div class="row wrap">'+
        (ref.query&&!/^PMC\d+$/i.test(ref.query)?btn('查摘要','onlineQuery',ref.query,'search','link'):'')+
        (openable?btn(ref.label,'open',ref.url,'external-link','link'):'')+
        btn('复制出处','copySource',x.id+'|'+i,'copy','link')+'</div></div>';
    }).join('')+'</section>';
}
actions.copySource=async key=>{
  const [id,n]=key.split('|'),ref=buddyFile(id)?.refs?.[+n];
  if(!ref)return;
  const source=ref.title+'\n'+ref.url;
  try {await navigator.clipboard.writeText(source);toast('出处与链接已复制');}
  catch(_){
    const box=document.createElement('textarea');
    box.readOnly=true;box.value=source;
    $('modalError').replaceChildren(box);
    box.focus();box.select();
    if(document.execCommand('copy')){box.remove();toast('出处与链接已复制');}
    else toast('请复制下方已选中的出处');
  }
};
let readingTrail=[];
actions.buddyRelated=id=>{readingTrail.push($('readingId').dataset.id);showReading(id);};
actions.buddyPrevious=()=>showReading(readingTrail.pop());
actions.buddyView=id=>{readingTrail=[];showReading(id);};
function showReading(id){
  const x=buddyFile(id);
  if(!x)return;
  const foot=btn('关闭','close')+primary('下载 Word','buddyWord',id,'download');
  if(!x.type){
    modal(x.title,
      note(x.summary)+(x.lines.some(line=>line.includes('PMID 18332052'))?
      '<div class="pillset">'+btn('在线查看题录与摘要','onlineQuery','10.1136/bmj.39499.546030.BE','search','chip')+
      paperButtons({pmid:'18332052',doi:'10.1136/bmj.39499.546030.BE',full:'https://pmc.ncbi.nlm.nih.gov/articles/PMC2287238/'})+'</div>':'')+
      '<div class="text">'+esc(x.lines.join('\n\n'))+'</div>',foot);
    return;
  }
  const neighbors=nursingClinical.neighbors(x);
  const section = (t,b)=>'<section class="readerSection"><h3>'+esc(t)+'</h3><div class="text">'+esc(b)+'</div></section>';
  modal(x.name,'<article id="readingId" data-id="'+esc(x.id)+'"><div class="between wrap">'+
    (readingTrail.length?btn('返回上篇','buddyPrevious','','chevron-left','link'):'')+
    tag(x.group,'green')+'<small>'+esc(x.abbr)+'</small>'+btn('查看出处','showSources','','bookmark','link')+'</div>'+
    '<p class="readerLead">'+esc(x.intro)+'</p>'+
    x.sections.map(s=>section(s.title,s.body)).join('')+
    (x.fields?section('记录项目 · 教学练习',x.fields.map(f=>f.label+'　'+f.options.join(' / ')).join('\n')):'')+
    cardReferences(x)+(neighbors.length?'<div class="readerSection"><h3>相关资料</h3><div class="pillset">'+
      neighbors.map(n=>btn(n.name,'buddyRelated',n.id,'','chip')).join('')+'</div></div>':'')+
    '<small>仅供科研与教学参考，请核对原文、量表授权和本机构规范。</small></article>',foot);
}
actions.showSources=()=>$('readingId').querySelector('.readerRefs').scrollIntoView({block:'start'});
actions.buddyWord = async (id) => {
  const x=buddyFile(id);
  if(!x)return;
  if ($('modal').open) closeModal();
  const content=x.type?[x.abbr+' · '+x.group,x.intro,...x.sections.flatMap(s=>['## '+s.title,s.body]),
    ...(x.fields?['## 记录项目 · 教学练习',...x.fields.map(f=>f.label+'　'+f.options.join(' / '))]:[]),
    '## 来源与原文',...x.refs.map((r,i)=>(i+1)+'. '+r.title+'\n'+r.url),
    '本资料供科研与教学参考，请核对原文、授权和本机构规范。']:[x.summary,...x.lines];
  await word('nursebuddy · '+x.title,content.join('\n\n'));
};
