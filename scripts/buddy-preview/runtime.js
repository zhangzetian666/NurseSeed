// Browser-only adapter for the WeChat APIs used on the nursebuddy library page.
const phone = document.getElementById('phone');
const viewport = document.getElementById('viewport');
const app = document.getElementById('app');
const header = document.getElementById('native-nav');
const pageTitle = document.getElementById('native-title');
const popup = document.getElementById('preview-message');
const mask = document.getElementById('preview-modal');
const ok = document.getElementById('preview-ok');
const cancel = document.getElementById('preview-cancel');
const size = () => {
  phone.style.setProperty('--rpx', viewport.clientWidth / 750 + 'px');
  phone.style.setProperty('--vw', viewport.clientWidth / 100 + 'px');
  phone.style.setProperty('--vh', viewport.clientHeight / 100 + 'px');
};
size();
new ResizeObserver(size).observe(viewport);
header.style.backgroundColor = settings.navigationBarBackgroundColor;
header.style.color = settings.navigationBarTextStyle;
pageTitle.textContent = settings.navigationBarTitleText;

const memory = new Map();
const words = new Map();
let timer;
function toast(title, delay = 1800) {
  clearTimeout(timer);
  popup.textContent = title;
  popup.hidden = false;
  timer = setTimeout(() => { popup.hidden = true; }, delay);
}
function modal(options) {
  const { title, content, showCancel = true, confirmText, cancelText } = options;
  document.getElementById('preview-heading').textContent = title || '提示';
  document.getElementById('preview-text').textContent = content || '';
  ok.textContent = confirmText || '确定';
  cancel.hidden = !showCancel;
  cancel.textContent = cancelText || '取消';
  ok.style.color = options.confirmColor || '';
  mask.hidden = false;
  viewport.inert = true;
  header.inert = true;
  const finish = (confirm) => {
    mask.hidden = true;
    header.inert = viewport.inert = false;
    const result = { confirm, cancel: !confirm };
    options.success?.(result);
    options.complete?.(result);
  };
  ok.onclick = () => finish(true);
  cancel.onclick = () => finish(false);
  (showCancel ? cancel : ok).focus();
}
document.addEventListener('keydown', (e) => {
  if (!mask.hidden && e.key === 'Escape') (cancel.hidden ? ok : cancel).click();
});
document.getElementById('preview-more').onclick = () => modal({
  title: '本地交互预览',
  content: '本地资料可离线浏览，Word 文件由浏览器下载。联网查文献需连接 Crossref 或 Europe PMC。收藏和记录保存在当前浏览器中。微信转发需在小程序中体验。',
  showCancel: false,
});
document.getElementById('preview-home').onclick = () => modal({
  title: '重新打开预览？',
  content: '将回到首页，尚未保存的输入会丢失。',
  confirmText: '重新打开',
  success: ({ confirm }) => { if (confirm) location.reload(); },
});
const wx = {
  env: { USER_DATA_PATH: '/local' },
  request({ url, method, success, fail, timeout }) {
    const target = new URL(url);
    const cross = target.origin === 'https://api.crossref.org' && /^\/works(?:\/[^/]+)?$/.test(target.pathname);
    const europe = target.origin === 'https://www.ebi.ac.uk' && target.pathname === '/europepmc/webservices/rest/search';
    if (method !== 'GET' || target.username || target.password || !(cross || europe)) {
      fail({ errMsg: 'request:fail domain' });
      return;
    }
    const controller = new AbortController();
    const limit = setTimeout(() => controller.abort(), timeout);
    fetch(target.href, {
      method: 'GET', mode: 'cors', referrerPolicy: 'no-referrer', credentials: 'omit',
      cache: 'no-store', redirect: 'error', signal: controller.signal,
    })
      .then(async (response) => ({ statusCode: response.status, data: await response.text() }))
      .then(success, (error) => fail({ errMsg: error.name === 'AbortError' ? 'request:fail timeout' : 'request:fail' }))
      .finally(() => clearTimeout(limit));
    return { abort() { controller.abort(); } };
  },
  getStorageSync(key) {
    try {
      const stored = localStorage.getItem('nursebuddy:' + key);
      if (stored !== null) return JSON.parse(stored);
    } catch { /* Browser disallows local file storage. */ }
    return memory.get(key) ?? '';
  },
  setStorageSync(key, value) {
    memory.set(key, value);
    try { localStorage.setItem('nursebuddy:' + key, JSON.stringify(value)); }
    catch { toast('存储受限，本次修改仅在当前页面保留。'); }
  },
  removeStorageSync(key) {
    memory.delete(key);
    try { localStorage.removeItem('nursebuddy:' + key); } catch {}
  },
  pageScrollTo({ scrollTop, selector, duration }) {
    queueMicrotask(() => {
      const node = selector && app.querySelector(selector);
      const top = node ? node.getBoundingClientRect().top - app.getBoundingClientRect().top + app.scrollTop : scrollTop;
      app.scrollTo({ top: top || 0, behavior: duration ? 'smooth' : 'instant' });
    });
  },
  setNavigationBarTitle({ title }) { pageTitle.textContent = title; },
  showShareMenu() {},
  showToast({ title, duration }) { toast(title, duration); },
  showModal: modal,
  showLoading({ title }) { toast(title || '正在加载…', 30000); },
  hideLoading() { popup.hidden = true; },
  async setClipboardData(options) {
    try {
      await navigator.clipboard.writeText(options.data);
      toast('已复制');
      options.success?.();
    } catch {
      const text = document.createElement('textarea');
      text.value = options.data;
      document.body.append(text);
      text.select();
      const copied = document.execCommand('copy');
      text.remove();
      if (copied) { toast('已复制'); options.success?.(); }
      else { toast('浏览器未允许复制，请选中文本手动复制。'); options.fail?.(); }
    } finally { options.complete?.(); }
  },
  getFileSystemManager() {
    return {
      writeFile({ filePath, encoding, data, success, fail, complete }) {
        try {
          if (encoding !== 'base64') throw Error('Unsupported encoding');
          words.set(filePath, Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
        } catch (e) { fail?.(e); complete?.(); return; }
        success?.();
        complete?.();
      },
    };
  },
  openDocument({ filePath, success, fail, complete }) {
    if (!words.has(filePath)) { fail?.(); complete?.(); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([words.get(filePath)], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }));
    a.download = filePath.split('/').pop();
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    toast('已发起 Word 下载');
    success?.();
    complete?.();
  },
};

let page;
function dataset(el) {
  const data = {};
  for (const [name, value] of Object.entries(el?.$attrs || {})) {
    if (name.startsWith('data-')) data[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
  }
  return { id: el.id, dataset: data };
}
function connect(el, attrs) {
  for (const name of Object.keys(attrs)) {
    const event = /^(bind|catch):?(tap|input|confirm|focus|blur|change|scroll)$/.exec(name);
    if (!event) continue;
    const type = event[2];
    el.setAttribute('data-wx-' + type, attrs[name]);
    el.addEventListener(({ tap: 'click', confirm: 'keydown' })[type] || type, (e) => {
      if (type === 'confirm' && (e.key !== 'Enter' || e.isComposing)) return;
      if (event[1] === 'catch') e.stopPropagation();
      const method = el.$attrs[name];
      if (!method) return;
      const detail = { value: el.value, cursor: el.selectionStart, scrollTop: el.scrollTop };
      page[method]({ type, detail, currentTarget: dataset(el), target: dataset(e.target) });
    });
  }
  if ('bindtap' in attrs || 'catchtap' in attrs || 'bind:tap' in attrs || 'catch:tap' in attrs) {
    el.style.cursor = 'pointer';
    if (el.localName !== 'button') {
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.addEventListener('keydown', (e) => {
        if (e.target === el && ['Enter', ' '].includes(e.key)) { e.preventDefault(); el.click(); }
      });
    }
  }
  if (attrs['open-type'] === 'share') {
    el.addEventListener('click', () => {
      page.onShareAppMessage?.({ from: 'button', target: dataset(el) });
      toast('请在微信小程序内转发给好友。', 2600);
    });
  }
  if (el.localName === 'scroll-view') {
    el.addEventListener('wheel', (e) => {
      if (el.scrollWidth > el.clientWidth && !e.deltaX) {
        el.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    }, { passive: false });
  }
}

function update(el, attrs) {
  const prior = el.$attrs || {};
  el.$attrs = attrs;
  for (const [k, v] of Object.entries(attrs)) {
    if (v === prior[k] && k !== 'value') continue;
    const value = String(v ?? '');
    const enabled = !!v && value !== 'false';
    if (k === 'value') {
      if (el.value !== value) el.value = value;
    } else if (k === 'src') {
      const id = value.replace(/^(?:\.\.\/)+/, '/');
      const uri = images[id] || images['/' + id];
      if (uri) el.src = uri;
      else el.removeAttribute('src');
    } else if (k === 'mode') {
      el.style.objectFit = v === 'aspectFill' ? 'cover' : v === 'aspectFit' ? 'contain' : 'fill';
    } else if (k === 'hidden' || k === 'disabled') {
      el[k] = enabled;
    } else if (k === 'focus' && enabled) {
      queueMicrotask(() => el.focus());
    } else if (k === 'scroll-x' || k === 'scroll-y') {
      el.style[k === 'scroll-x' ? 'overflowX' : 'overflowY'] = enabled ? 'auto' : 'hidden';
    } else if (k === 'style') {
      el.style.cssText = value.replace(/(-?\d*\.?\d+)rpx\b/g, 'calc(var(--rpx) * $1)');
    } else if (/^(?:id|class|type|open-type|placeholder|aria-[\w-]+|data-[\w-]+|title|role|alt)$/.test(k)) {
      el.setAttribute(k, value);
    } else if (k === 'maxlength' && +v > 0) el.maxLength = +v;
  }
}
function patch(parent, nodes) {
  const old = new Map(Array.from(parent.childNodes, (el) => [el.$key, el]));
  for (const node of nodes) {
    if (!old.has(node.key)) continue;
    node.existing = old.get(node.key);
    old.delete(node.key);
  }
  for (const child of old.values()) child.remove();
  nodes.forEach((node, i) => {
    let el = node.existing;
    if (!node.tag) {
      el ??= document.createTextNode('');
      const value = String(node.text ?? '');
      if (value !== el.data) el.data = value;
    } else {
      if (!el) {
        el = document.createElement(node.tag === 'image' ? 'img' : node.tag);
        connect(el, node.attrs);
      }
      update(el, node.attrs);
      patch(el, node.children);
    }
    el.$key = node.key;
    if (el !== parent.childNodes[i]) parent.insertBefore(el, parent.childNodes[i] || null);
  });
}
function Page(definition) {
  page = definition;
  app.addEventListener('scroll', () => page.onPageScroll?.({ scrollTop: app.scrollTop }));
  let dirty = false;
  const render = () => { dirty = false; patch(app, template(page.data)); };
  page.setData = (changes, done) => {
    for (const [field, value] of Object.entries(changes)) {
      const path = field.replace(/\[(\d+)\]/g, '.$1').split('.');
      if (path.some((k) => ['__proto__', 'constructor', 'prototype'].includes(k))) throw Error(field);
      let target = page.data;
      for (const key of path.slice(0, -1)) target = target[key];
      target[path.at(-1)] = value;
    }
    if (!dirty) { dirty = true; queueMicrotask(render); }
    if (done) queueMicrotask(() => done.call(page));
  };
  page.onLoad?.(Object.fromEntries(new URLSearchParams(location.search)));
  page.onShow?.();
  if (!dirty) render();
  queueMicrotask(() => page.onReady?.());
}
