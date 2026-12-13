// Browser and Android share the compact navigation, slide reader and swipe controls.
(() => {
  if (!window.NurseSeedAndroid && !window.nurseWeb) return;
  const narrow = window.nurseWeb ? matchMedia('(max-width: 959px)') : null;
  const html = document.documentElement,
    side = $('side'),
    frame = $('frame'),
    bar = $('bar'),
    view = $('view'),
    dialog = $('modal');
  html.classList.toggle('nurseMobile', !narrow || narrow.matches);
  const tabs = [
    ['home', '首页', 'house'],
    ['lit', '文献', 'book-open'],
    ['gallery', '模板', 'presentation'],
    ['projects', '项目', 'folders'],
    ['mine', '我的', 'user-round'],
  ];
  frame.insertAdjacentHTML(
    'beforeend',
    `<nav id="mobileTabs" aria-label="主要功能">${tabs.map(([dest, name, i]) => goBtn(name, dest, i, 'mobileTab')).join('')}</nav>`,
  );
  side.insertAdjacentHTML(
    'afterend',
    '<button aria-label="关闭菜单" tabindex="-1" id="mobileShade" hidden></button>',
  );
  const shade = $('mobileShade');
  side.setAttribute('aria-label', '所有功能');
  function drawer(open) {
    html.classList.toggle('drawerOpen', open);
    side.inert = !open && (!narrow || narrow.matches);
    frame.inert = open;
    shade.hidden = !open;
    $('mobileMenu')?.setAttribute('aria-expanded', String(open));
    if (open) {
      side.scrollTop = 0;
      $('mobileClose')?.focus({ preventScroll: true });
    } else if (side.contains(document.activeElement)) $('mobileMenu')?.focus({ preventScroll: true });
  }
  drawer(false);
  narrow?.addEventListener('change', () => {
    html.classList.toggle('nurseMobile', narrow.matches);
    drawer(false);
    if (narrow.matches) refresh();
    else {
      if (reader.open) reader.close();
      const extra = view.querySelector('.mobileTools');
      if (extra) extra.replaceWith(...extra.lastChild.children);
      $('mobileMenu')?.remove();
      $('mobileClose')?.remove();
      bar.querySelector('.mobileHeading')?.remove();
      side.querySelectorAll('.extraMobileNav').forEach(el => el.remove());
    }
  });
  shade.addEventListener('click', () => drawer(false));
  side.addEventListener('click', (e) => {
    if (e.target.closest('button')) drawer(false);
  });
  const focusChip = (el) => {
    const holder = el?.parentElement;
    if (holder && holder.scrollWidth > holder.clientWidth) {
      holder.scrollLeft =
        el.getBoundingClientRect().left -
        holder.getBoundingClientRect().left +
        holder.scrollLeft -
        (holder.clientWidth - el.offsetWidth) / 2;
    }
  };
  // Localize only application labels. Never rewrite editable fields, user content or literature.
  function replaceLabel(selector, old, value, scope = view) {
    const el = scope.querySelector(selector);
    if (!el) return;
    for (const node of el.childNodes)
      if (node.nodeType === 3) node.textContent = node.textContent.replace(old, value);
  }
  const actionsBar = $('mobileTabs');
  actionsBar.addEventListener('click', (e) => {
    const target = e.target.closest('button')?.dataset.x;
    if (target === page) {
      e.stopPropagation();
      document.querySelector('main').scrollTop = 0;
    }
    if (target === 'gallery' && page === 'ppt') {
      e.stopPropagation();
      try {
        actions.openGallery();
      } catch (err) {
        toast(err.message);
      }
    }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.mobileTools'))
      view.querySelector('.mobileTools[open]')?.removeAttribute('open');
  });
  document.addEventListener('focusin', (e) => {
    if (e.target.matches('input,textarea'))
      setTimeout(() => {
        if (e.target === document.activeElement)
          e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }, 300);
  });
  let lastPage;
  function refresh() {
    if (narrow && !narrow.matches) return;
    if (!$('side').querySelector('.brand') || $('mobileMenu')) return;
    html.dataset.mobilePage = page;
    bar.insertAdjacentHTML(
      'afterbegin',
      `<button id="mobileMenu" aria-label="打开菜单" aria-controls="side" aria-expanded="false">${icon('menu')}</button>`,
    );
    $('mobileMenu').addEventListener('click', () => drawer(true));
    side
      .querySelector('.brand')
      .insertAdjacentHTML(
        'beforeend',
        `<button id="mobileClose" aria-label="关闭菜单">${icon('x')}</button>`,
      );
    side
      .querySelector('.spacer')
      .insertAdjacentHTML(
        'beforebegin',
        goBtn('我的收藏', 'favorites', 'star', 'nav extraMobileNav') + goBtn('nursebuddy', 'buddy', 'library', 'nav extraMobileNav'),
      );
    const hub = bar.querySelector('.hubMenu');
    if (hub)
      hub.insertAdjacentHTML('beforebegin', `<h2 class="mobileHeading">${esc(page === 'home' ? '护研智核' : page === 'gallery' ? '医护模板' : names[page])}</h2>`);
    const active =
      page === 'ppt'
        ? 'gallery'
        : page === 'settings' || page === 'audit' || page === 'favorites'
          ? 'mine'
          : page === 'buddy'
            ? 'home'
            : tabs.some((x) => x[0] === page)
              ? page
              : 'projects';
    for (const tab of actionsBar.children) {
      if (tab.dataset.x === active) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    if (page === 'lit') {
      $('query')?.setAttribute('enterkeyhint', 'search');
      const tools = view.querySelector('.headline>.row');
      if (tools) {
        const extra = document.createElement('details');
        extra.className = 'mobileTools';
        extra.innerHTML = '<summary>更多</summary><div></div>';
        const importButton = tools.querySelector('[data-a="cnImport"]');
        if (importButton) importButton.textContent = '导入';
        for (const control of [...tools.children])
          if (control !== importButton) extra.lastChild.append(control);
        tools.append(extra);
      }
      const advanced = view.querySelector('.searchAdvanced'),
        sources = view.querySelector('.literatureSearch>.between>.row');
      if (advanced && sources) advanced.querySelector('summary').after(sources);
    }
    if (page === 'stats') replaceLabel('.empty > p', '.xlsx、.xls、.csv', '.xlsx、.csv');
    if (page === 'home') {
      const resourceBlock = view.querySelector('.resourceCards');
      const taskGrid = view.querySelector('.grid');
      if (resourceBlock && taskGrid) {
        const heading = taskGrid.previousElementSibling;
        resourceBlock.previousElementSibling.before(heading, taskGrid);
      }
    }
    if (page === 'settings' && !window.nurseWeb) {
      replaceLabel('.headline p', 'Windows x64', 'Android');
      replaceLabel('label:has(#key)', '当前 Windows 用户加密保存', '本机加密保存');
      replaceLabel(
        '.card:last-child > p',
        /项目与设置位于.*?导出的文件未加密。/,
        '项目与设置使用 Android Keystore 保护，保存在应用私有目录。卸载应用或清除数据前请导出所需成果。导出的文件未加密。',
      );
    }
    if (page === 'mine' || page === 'audit') replaceLabel('.headline p', '当前 Windows 用户', '当前设备');
    if (page === 'ppt') focusChip(view.querySelector('[data-a="slide"].active'));
    if (page === 'gallery') {
      focusChip(view.querySelector('[data-a="category"].active'));
      replaceLabel('.headline p', ' / 套 · ', ' / 套\n');
    }
    if (page === 'wizard') focusChip(view.querySelector('.steps .current'));
    if (page === 'buddy') focusChip(view.querySelector('[data-a="buddyType"].active'));
    if (lastPage !== page) {
      drawer(false);
      $('toast').className = '';
    }
    lastPage = page;
    addZoom($('liveDeck'));
    icons();
  }
  function addZoom(target) {
    if (narrow && !narrow.matches) return;
    if (!target || target.querySelector('.mobileZoom')) return;
    target.insertAdjacentHTML(
      'beforeend',
      `<button class="mobileZoom" aria-label="放大预览">${icon('maximize-2')}</button>`,
    );
  }
  const syncDialog = () => {
    if (narrow && !narrow.matches) return;
    if (dialog.open) {
      replaceLabel(
        '.stack > p:nth-of-type(2)',
        '项目在当前 Windows 用户的本地应用数据目录 NurseSeed 下加密存储。',
        '项目在本机加密存储，卸载应用前请先导出成果。PDF 可通过系统打印另存为文件。',
        dialog,
      );
      replaceLabel('.deckBrowserLayout .callout', '左右键翻页', '左右滑动翻页', dialog);
      replaceLabel('.previewControls b', /^(\d+ \/ \d+)　/, '$1\n', dialog);
      replaceLabel(
        '.stack > .callout',
        '用手机扫码，或在电脑浏览器打开医小演。',
        '可直接用浏览器打开医小演。',
        dialog,
      );
      const current = $('bigSlide');
      if (current && !current.querySelector('.mobileZoom')) {
        addZoom(current);
        focusChip(dialog.querySelector('.film .active'));
        icons();
      }
    }
  };
  // Observe only direct children of the toolbar. The desktop renderer replaces them on every route.
  new MutationObserver(refresh).observe(bar, { childList: true });
  new MutationObserver(syncDialog).observe(dialog, { childList: true, subtree: true });
  new MutationObserver(() => {
    if (narrow && !narrow.matches) return;
    if ($('liveDeck') && !$('liveDeck').querySelector('.mobileZoom')) {
      addZoom($('liveDeck'));
      icons();
    }
  }).observe(view, { childList: true, subtree: true });
  refresh();
  // Show the same slide at reading size, preserving native text and diagram labels.
  const reader = document.createElement('dialog');
  reader.id = 'mobileReader';
  reader.innerHTML = `<header><strong>幻灯片预览</strong><small>拖动查看细节</small><button aria-label="关闭预览" data-read="close">${icon('x')}</button></header><div class="readerPan"></div><footer><button data-read="less" aria-label="缩小">${icon('minus')}</button><span></span><button data-read="more" aria-label="放大">${icon('plus')}</button><button data-read="fit">适应屏幕</button></footer>`;
  document.body.append(reader);
  const pan = reader.querySelector('.readerPan');
  // The full-screen reader is outside #root. Hide it immediately when the session is locked.
  new MutationObserver(() => {
    if (!document.body.classList.contains('locked')) return;
    if (reader.open) reader.close();
    drawer(false);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  let zoom = 1;
  function scale(next) {
    const cx = (pan.scrollLeft + pan.clientWidth / 2) / pan.scrollWidth,
      cy = (pan.scrollTop + pan.clientHeight / 2) / pan.scrollHeight;
    zoom = Math.max(1, Math.min(4, next));
    pan.firstElementChild.style.width = zoom * 100 + '%';
    reader.querySelector('footer span').textContent = Math.round(zoom * 100) + '%';
    pan.scrollLeft = cx * pan.scrollWidth - pan.clientWidth / 2;
    pan.scrollTop = cy * pan.scrollHeight - pan.clientHeight / 2;
  }
  reader.addEventListener('click', (e) => {
    const key = e.target.closest('[data-read]')?.dataset.read;
    if (key === 'close') reader.close();
    else if (key) scale(key === 'fit' ? 1 : zoom + (key === 'more' ? 0.5 : -0.5));
  });
  reader.addEventListener('close', () => pan.replaceChildren());
  document.addEventListener('click', (e) => {
    const button = e.target.closest('.mobileZoom');
    if (!button) return;
    pan.replaceChildren(button.parentElement.querySelector('.scene').cloneNode(true));
    reader.showModal();
    scale(innerWidth < 640 ? 2.5 : 1);
    pan.scrollLeft = pan.scrollTop = 0;
  });
  let swipe;
  dialog.addEventListener(
    'touchstart',
    (e) => {
      swipe = e.touches.length === 1 && e.target.closest('#bigSlide .scene') ? e.touches[0] : null;
    },
    { passive: true },
  );
  dialog.addEventListener(
    'touchend',
    (e) => {
      if (!swipe) return;
      const x = e.changedTouches[0].clientX - swipe.clientX,
        y = e.changedTouches[0].clientY - swipe.clientY;
      swipe = null;
      if (Math.abs(x) > 54 && Math.abs(x) > 2 * Math.abs(y))
        dialog.querySelectorAll('.previewControls button')[x > 0 ? 0 : 1]?.click();
    },
    { passive: true },
  );
  window.nurseMobileBack = () => {
    if (reader.open) reader.close();
    else if (dialog.open) closeModal();
    else if (html.classList.contains('drawerOpen')) drawer(false);
    else if (view.querySelector('.mobileTools[open]')) view.querySelector('.mobileTools').open = false;
    else if (page !== 'home') go('home');
    else return false;
    return true;
  };
})();
