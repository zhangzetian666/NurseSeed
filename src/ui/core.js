'use strict';
const $ = (id) => document.getElementById(id),
  val = (id) => $(id)?.value.trim() || '',
  esc = (x) =>
    String(x ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
const actions = {},
  pages = {},
  inputs = {},
  changes = {},
  pending = new Map();
let seq = 0,
  timer,
  S,
  p,
  page = 'home',
  hasKey = false,
  QA = false;
function host(op, fields = {}) {
  if (window.nurseWeb) return window.nurseWeb.request(op, fields);
  return new Promise((resolve, reject) => {
    pending.set(++seq, { resolve, reject });
    window.chrome.webview.postMessage({ id: seq, op, ...fields });
  });
}
if (!window.nurseWeb) window.chrome.webview.addEventListener('message', ({ data: { id, error, value } }) => {
  const h = pending.get(id);
  if (!h) return;
  pending.delete(id);
  error ? h.reject(Error(error)) : h.resolve(value);
});
const icon = (name) => (name ? `<i data-lucide="${name}"></i>` : ''),
  icons = () => lucide.createIcons(),
  act = (a, x = '') => `data-a="${a}" data-x="${esc(x)}"`;
const btn = (s, a, x = '', i = '', c = 'btn', attr = '') =>
  `<button ${act(a, x)} class="${c}" ${attr}>${icon(i)}${esc(s)}</button>`;
const primary = (s, a, x, i, attr) => btn(s, a, x, i, 'primary', attr),
  goBtn = (s, x, i, c = 'btn') => btn(s, 'go', x, i, c),
  tag = (s, c = '') => `<span class="tag ${c}">${esc(s)}</span>`;
const tones = [
  ['#e0f7f1', '#008d79'],
  ['#e9f1ff', '#4274d3'],
  ['#eeeaff', '#7659ca'],
  ['#fff1db', '#d88922'],
  ['#fce9ed', '#d55e7f'],
  ['#e5f5fb', '#2c91af'],
];
const badge = (i, n = 0) =>
  `<span class="badge" style="--tone:${tones[n % 6][0]};--color:${tones[n % 6][1]}">${icon(i)}</span>`;
const title = (s, d = '', r = '') =>
  `<div class="between headline wrap"><div><h1>${esc(s)}</h1><p>${esc(d)}</p></div><div class="row wrap">${r}</div></div>`;
const note = (s, w = false) =>
  `<div class="callout ${w ? 'warn' : ''}">${icon(w ? 'shield-alert' : 'info')} ${esc(s)}</div>`;
const field = (s, h) => `<label class="field">${esc(s)}${h}</label>`,
  inp = (id, v = '', ph = '', attr = '') =>
    `<input id="${id}" value="${esc(v)}" placeholder="${esc(ph)}" maxlength="600" ${attr}>`,
  area = (id, v = '', ph = '', n = 4, attr = '') =>
    `<textarea id="${id}" rows="${n}" placeholder="${esc(ph)}" ${attr}>${esc(v)}</textarea>`;
const sel = (id, arr, v, cl = '') =>
  `<select class="${cl}" id="${id}">${arr
    .map((item) => {
      let [x, y] = Array.isArray(item) ? item : [item, item];
      return `<option value="${esc(x)}" ${String(x) === String(v) ? 'selected' : ''}>${esc(y)}</option>`;
    })
    .join('')}</select>`;
const table = (cols, rows) =>
  `<div class="scroll"><table><thead><tr>${cols.map((s) => `<th>${esc(s)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((s) => `<td>${s}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const today = () => new Date().toLocaleDateString('sv-SE'),
  stamp = () => new Date().toLocaleString('zh-CN', { hour12: false }),
  uid = () => crypto.randomUUID();
const levels = ['L0 · 零基础', 'L1 · 入门', 'L2 · 执行', 'L3 · 熟练', 'L4 · 专家'],
  modes = ['普惠学习版', '科研进阶版', '机构 / 专家版'];
const roles = ['临床护理人员', '护理研究生', '带教 / 质控老师', '科研负责人 / PI'];
const tasks = [
  ['选题设计', 'lightbulb', '形成可研究的问题', 'topic'],
  ['文献检索', 'book-open', '检索与整理证据', 'lit'],
  ['数据统计', 'chart-column', '检查数据并制图', 'stats'],
  ['论文写作', 'notebook-pen', '搭建论文与综述', 'write'],
  ['汇报 PPT', 'presentation', '制作可编辑演示', 'ppt'],
];
const nav = [
  ['home', '医护资源', 'layout-dashboard'],
  ['projects', '我的项目', 'folder-closed'],
  ['chat', '科研助手', 'messages-square'],
  '科研流程',
  ...tasks.map(([s, i, , a]) => [a, s, i]),
  '拓展工具',
  ['qc', '品管圈', 'chart-no-axes-combined'],
  ['tools', '成果工具箱', 'blocks'],
  ['learn', '学习中心', 'graduation-cap'],
  ['vault', '知识与授权', 'library-big'],
];
const names = Object.fromEntries(nav.filter(Array.isArray).map(([k, v]) => [k, v]));
Object.assign(names, {
  wizard: '新建科研任务',
  settings: '设置',
  card: '科研任务卡',
  audit: '操作记录',
  kit: '成果工具箱',
});
const projectPages = ['topic', 'lit', 'stats', 'write', 'ppt', 'card', 'qc', 'kit'];
function project(base) {
  return {
    id: uid(),
    created: today(),
    updated: Date.now(),
    topic: '',
    role: 0,
    dept: '内科',
    task: 0,
    materials: [0],
    purpose: '科室质量改进',
    term: '1 个月内',
    limit: '',
    chosen: 0,
    pico: [],
    papers: [],
    docs: {},
    versions: [],
    checks: {},
    drafts: {},
    chat: [],
    ...base,
  };
}
function initial() {
  return {
    version: 1,
    projects: [],
    active: '',
    level: 1,
    mode: 0,
    role: 0,
    auto: true,
    logs: [],
    library: [],
    quiz: [],
    paths: {},
    messages: [],
    url: '',
    model: '',
    feedback: [],
  };
}
function persist(event = '', touch = false) {
  if (touch && p) p.updated = Date.now();
  if (event) {
    S.logs.unshift([stamp(), event, p?.topic || '']);
    S.logs.length = Math.min(S.logs.length, 600);
  }
  return host('save', { state: JSON.stringify(S) }).catch((e) => {
    toast('无法保存项目 · ' + e.message);
    throw e;
  });
}
function toast(s) {
  if ($('modal').open && $('modalError')) {
    $('modalError').textContent = s;
    return;
  }
  clearTimeout(timer);
  $('toast').textContent = s;
  $('toast').className = 'show';
  timer = setTimeout(() => ($('toast').className = ''), 4100);
}
function modal(t, content, foot = '') {
  let m = $('modal');
  m.innerHTML = `<div class="between strip"><h2>${esc(t)}</h2>${btn('', 'close', '', 'x', 'plain', 'aria-label="关闭"')}</div><div class="stack">${content}<div id="modalError"></div></div><div class="end wrap">${foot}</div>`;
  icons();
  if (!m.open) m.showModal();
  m.scrollTop = 0;
}
function closeModal() {
  $('modal').close();
  $('modal').innerHTML = '';
}
actions.close = closeModal;
let onConfirm;
function ask(t, body, yes, fn, danger = false) {
  onConfirm = fn;
  modal(t, body, btn('取消', 'close') + btn(yes, 'confirm', '', '', danger ? 'danger' : 'primary'));
}
actions.confirm = () => {
  closeModal();
  return onConfirm();
};
function validate(txt) {
  if (sensitive(txt)) throw Error('检测到可能的身份信息。请移除姓名、联系方式或病历标识。');
  return txt;
}
function sensitive(s) {
  return /姓名\s*[:：]|(?:住院号|床号|病历号|身份证|电话|手机号|家庭住址)\s*[:：]?\s*[a-zA-Z0-9一-龥]|(?<!\d)(?:1[3-9]\d{9}|\d{17}[0-9Xx])(?!\d)|[\w.%-]+@[\w.-]+\.\w+/.test(
    s,
  );
}
function go(to) {
  closeModal();
  if (to === 'lit' && !p) {
    const library = project({ topic: '文献检索', role: S.role, task: 1, purpose: '文献整理' });
    S.projects.push(library);
    return activate(library, 'lit');
  }
  if (to === 'ppt' && !p) {
    page = 'gallery';
    render();
    document.querySelector('main').scrollTop = 0;
    return;
  }
  if (projectPages.includes(to) && !p) {
    start(
      tasks.findIndex((t) => t[3] === to),
      to,
    );
    return;
  }
  page = to;
  render();
  document.querySelector('main').scrollTop = 0;
  if (page === 'chat') scrollChat();
}
actions.go = go;
function render() {
  const navLink = ([key, label, i]) =>
    btn(
      label,
      'go',
      key,
      i,
      'nav ' + ((hubPages.includes(page) ? 'home' : page === 'kit' ? 'tools' : page) === key ? 'on' : ''),
      `title="${label}"`,
    );
  $('side').innerHTML =
    `<div class="brand"><img src="mark.svg"><div><h2>护研智核</h2><span>NURSESEED</span></div></div>${nav.map((r) => (Array.isArray(r) ? navLink(r) : `<div class="navhead">${r}</div>`)).join('')}<div class="spacer"></div><div class="foot">${navLink(['audit', '操作记录', 'history'])}${navLink(['settings', '设置', 'settings-2'])}</div>`;
  $('bar').innerHTML =
    `<div class="row grow">${hubPages.includes(page) ? hubMenu() : `<h2>${names[page]}</h2>`}${p && page !== 'wizard' && !hubPages.includes(page) ? `<span class="divider"></span><button ${act('switcher')} class="muted" style="max-width:42%">${icon('folder')}<span class="truncate">${esc(p.topic)}</span>${icon('chevron-down')}</button>` : ''}</div><div class="row">${btn('', 'help', '', 'circle-help', 'plain', 'title="使用帮助"')}<span class="tag green"><i></i>${S.url && S.model ? '模型已配置' : '内置助手'}</span><div class="divider"></div><button ${act('profile')}><span class="avatar">L${S.level}</span><span class="sideInfo">${levels[S.level].split(' · ')[1]}</span>${icon('chevron-down')}</button></div>`;
  $('view').innerHTML = pages[page]();
  icons();
}
document.addEventListener('click', async (e) => {
  const el = e.target.closest('button[data-a]');
  if (!el || el.disabled) return;
  let label = el.innerHTML;
  try {
    let r = actions[el.dataset.a](el.dataset.x, el);
    if (r instanceof Promise) {
      el.disabled = true;
      el.textContent = '处理中…';
      await r;
    }
  } catch (err) {
    toast(err.message);
    if (QA) host('qa', { text: String(err.stack) });
  } finally {
    if (el.isConnected && el.disabled) {
      el.innerHTML = label;
      el.disabled = false;
    }
  }
});
for (const [evt, list] of [
  ['input', inputs],
  ['change', changes],
])
  document.addEventListener(evt, (e) => {
    try {
      list[e.target.id]?.(e.target.value, e.target);
    } catch (err) {
      toast(err.message);
    }
  });
const track = (n) => `<div class="track"><i style="width:${n}%"></i></div>`;
function projectRows(n = 1000) {
  return [...S.projects]
    .sort((a, b) => b.updated - a.updated)
    .slice(0, n)
    .map((x) => {
      let k = [
        true,
        !!x.pico[0],
        x.papers.length > 0,
        !!x.analysis,
        !!Object.keys(x.docs).length,
        !!x.slides,
      ].filter(Boolean).length;
      return `<div class="row"><button class="projectRow grow" ${act('switch', x.id)}>${badge(tasks[x.task][1], x.task)}<div class="grow"><strong class="truncate">${esc(x.topic)}</strong><small>${esc(x.dept)}　·　${new Date(x.updated).toLocaleDateString('zh-CN')} 更新</small></div><div class="score"><small>${k} / 6 项成果</small>${track((k / 6) * 100)}</div>${icon('chevron-right')}</button>${page === 'projects' ? btn('', 'remove', x.id, 'trash-2', 'plain', 'title="删除项目"') : ''}</div>`;
    })
    .join('');
}
function emptyProjects() {
  return `<div class="row mt glow" style="padding:20px;border-radius:12px">${badge('folder-plus', 5)}<div class="grow"><h4>还没有科研项目</h4><p class="muted small">跟随引导，或用示例熟悉完整流程。</p></div>${btn('体验示例', 'sample', '', '', 'soft')}</div>`;
}
function quickTasks() {
  return `<div class="sectionTitle between"><h2>常用任务</h2>${goBtn('全部工具', 'tools', 'layout-grid', 'link')}</div><div class="grid" style="--cols:5">${tasks.map(([s, i, d, a], n) => `<button class="task" ${act('go', a)}>${badge(i, n)}<span class="corner">${icon('arrow-up-right')}</span><h3>${s}</h3><small>${d}</small></button>`).join('')}</div>
<div class="projects mt" style="margin-top:24px"><section class="card"><div class="between"><h2>最近项目</h2>${goBtn('查看全部', 'projects', 'chevron-right', 'link')}</div>${projectRows(3) || emptyProjects()}</section><section class="card"><div class="between"><h2>科研小课堂</h2>${tag('今日一课', 'green')}</div><div class="row mt">${badge('book-open-check', 2)}<div><h4>怎样把问题拆成 PICO？</h4><small>研究设计　·　3 分钟学习</small></div></div><div class="between mt">${btn('阅读知识卡', 'picoHelp', '', 'arrow-right', 'link')}${goBtn('去测验', 'learn', '', 'chip')}</div></section></div>
<div class="pageNote">${icon('shield-check')} 项目在本机加密保存。请在分享或导出前核对隐私和授权。</div>`;
}

pages.projects = () =>
  title(
    '我的项目',
    `共 ${S.projects.length} 个项目 · 点击项目打开任务卡`,
    btn('示例项目', 'sample', '', 'book-open') + primary('新建任务', 'start', '', 'plus'),
  ) + `<section class="card">${projectRows() || emptyProjects()}</section>`;
actions.switcher = () =>
  modal(
    '切换项目',
    projectRows(),
    goBtn('管理项目', 'projects') + primary('新建任务', 'start', '', 'plus'),
  );
function activate(x, to = 'card') {
  p = x;
  S.active = p.id;
  persist('打开项目', true);
  go(to);
}
actions.switch = (id) => activate(S.projects.find((x) => x.id === id));
actions.sample = () => {
  let x = S.projects.find((x) => x.demo);
  if (!x) {
    x = project({
      topic: '老年住院患者跌倒预防',
      demo: true,
      materials: [1],
      pico: ['老年住院患者', '分层宣教与复述确认', '常规宣教', '住院期间跌倒发生率'],
    });
    S.projects.push(x);
  }
  activate(x);
};
actions.remove = (id) =>
  ask(
    '删除项目',
    note(`将永久删除「${S.projects.find((x) => x.id === id).topic}」及其本机文稿和文献记录。`, true),
    '确认删除',
    () => {
      S.projects = S.projects.filter((x) => x.id !== id);
      if (p?.id === id) {
        p = S.projects[0];
        S.active = p?.id || '';
      }
      delete sheets[id];
      persist('删除项目');
      render();
    },
    true,
  );
actions.help = () =>
  modal(
    '使用护研智核',
    `<p>在首页点击「新建科研任务」。完成六步后，从任务卡进入选题，选好研究问题后检索文献，再导入脱敏数据、生成文稿和 PPT。</p>${note('从首页点「联网查文献」可直接检索和预览题录，无需配置模型。内置助手能查找资料和生成项目草稿，可另接兼容的模型接口。')}<p>${window.nurseWeb ? '项目仅在当前浏览器中加密保存。清除站点数据前请先导出。' : window.NurseSeedAndroid ? '项目在当前应用的私有目录加密保存。' : '项目在当前 Windows 用户的本地应用数据目录 NurseSeed 下加密存储。'}原始表格仅在本次会话内保留。导出文件可自由编辑，请自行妥善保管。</p><p>本工具用于研究和教学。研究设计、临床内容、伦理与版权均需专业人员复核。</p>`,
    goBtn('设置', 'settings') + primary('新建任务', 'start', '', 'plus'),
  );
actions.profile = () =>
  modal(
    '我的科研偏好',
    field(
      '使用版本 · 用于设置默认难度',
      sel(
        'mode',
        modes.map((s, i) => [i, s]),
        S.mode,
      ),
    ) +
      field(
        '角色',
        sel(
          'role',
          roles.map((s, i) => [i, s]),
          S.role,
        ),
      ) +
      field(
        '回答难度',
        sel(
          'level',
          levels.map((s, i) => [i, s]),
          S.level,
        ),
      ) +
      `<label class="check"><input type="checkbox" id="auto" ${S.auto ? 'checked' : ''}>新任务和新提问时，按角色和术语自动调整难度</label>` +
      note('本机版本开放全部工具。各级使用相同的证据核验标准。'),
    primary('保存偏好', 'saveProfile'),
  );
changes.mode = (v) => ($('level').value = [1, 2, 4][+v]);
actions.saveProfile = () => {
  S.mode = +val('mode');
  S.level = +val('level');
  S.role = +val('role');
  S.auto = $('auto').checked;
  persist('更新偏好');
  closeModal();
  render();
};
pages.settings = () =>
  `<div class="stack narrow">${title('设置', window.nurseWeb ? '护研智核 · 网页版 1.6' : '护研智核 · NurseSeed 1.6　/　' + (window.NurseSeedAndroid ? 'Android' : 'Windows x64'))}${signedInPhone ? `<section class="card between"><div><h3>已登录 · ${esc(signedInPhone)}</h3><p>当前账号的项目仅保存在本机。</p></div>${btn('退出登录', 'logout', '', 'log-out')}</section>` : ''}<section class="card between"><div><h3>科研偏好</h3><p>${modes[S.mode]}　·　${roles[S.role]}　·　${levels[S.level]}</p></div>${btn('修改', 'profile', '', 'sliders-horizontal')}</section><section class="card stack"><h2>连接语言模型 ${tag(S.model ? '已配置' : '可选', 'green')}</h2>${note(window.nurseWeb ? '模型由浏览器直接访问，需支持 HTTPS 和跨域请求。请核对发送预览和服务费用。刷新或关闭网页后需重新填写密钥。' : '兼容 Chat Completions。科研助手和 AI 演示只会在你确认后发送预览内容。请使用获准的服务，外部服务可能计费。')} ${field('接口根地址 · 包含 /v1，程序会追加 /chat/completions', inp('url', S.url, window.nurseWeb ? 'https://api.example.com/v1' : 'http://localhost:11434/v1'))}<div class="duo">${field('模型名称', inp('model', S.model, '按服务商提供的名称填写'))}${field(window.nurseWeb ? 'API 密钥 · 仅当前标签页有效' : 'API 密钥 · 当前 Windows 用户加密保存', inp('key', '', hasKey ? '已保存，留空保持原值' : window.nurseWeb ? '服务无需密钥时可留空' : '本地服务可留空', 'type="password" autocomplete="off"'))}</div><div class="end">${btn('断开并清除密钥', 'disconnect')}${primary('保存设置', 'saveModel', '', 'save')}</div></section>${miniSettings()}${feedbackBox()}<section class="card"><h3>本机数据</h3><p>${window.nurseWeb ? '项目与设置在此浏览器中加密保存，不跨设备同步。清除站点数据或退出隐私浏览前，请先导出所需成果。' : '项目与设置位于 %LOCALAPPDATA%\\NurseSeed，使用 Windows 当前用户加密。切换账户或重装系统前请导出所需成果。'}导出的文件未加密。</p>${goBtn('查看操作记录', 'audit', 'history', 'link')}</section></div>`;
actions.saveModel = async () => {
  const url = val('url').replace(/\/+$/, ''),
    model = val('model'),
    key = val('key');
  if (window.nurseWeb) window.nurseWeb.target(url);
  let a = new URL(url);
  if (
    (a.protocol !== 'https:' &&
      !(a.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(a.hostname))) ||
    a.search ||
    a.hash ||
    a.username ||
    a.password ||
    !model
  )
    throw Error('请检查接口地址与模型名。');
  if (key || S.url !== url) {
    await host('credentials', { key, url });
    hasKey = !!key;
  }
  S.url = url;
  S.model = model;
  await persist('设置模型服务');
  render();
  toast('已保存，尚未发送任何内容');
};
actions.disconnect = async () => {
  await host('credentials', { key: '' });
  S.url = S.model = '';
  hasKey = false;
  persist('清除模型设置');
  render();
};
pages.audit = () =>
  title(
    '操作记录',
    window.nurseWeb ? '当前浏览器 · 最近 600 条记录' : '当前 Windows 用户 · 最近 600 条本机记录',
    btn('导出 CSV', 'auditCSV', '', 'download'),
  ) +
  `<div class="card">${table(
    ['时间', '操作', '项目'],
    S.logs.map((r) => r.map(esc)),
  )}</div>`;
actions.auditCSV = () => csv('操作记录', [['时间', '操作', '项目'], ...S.logs]);
