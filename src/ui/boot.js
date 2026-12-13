let signedInPhone = '';
(() => {
  const button = $('signIn'),
    notice = $('accessNotice'),
    retry = $('recheck');
  let checking = false,
    ready = false,
    quitting = false,
    checkedAt = 0;
  let slow;
  function progress(message) {
    clearTimeout(slow);
    notice.textContent = message;
    if (window.nurseWeb) {
      slow = setTimeout(() => {
        notice.textContent = message + ' 网络较慢，如使用代理，可尝试将本站设为直连。';
      }, 5000);
    }
  }
  function lock(message, reconnect) {
    if ($('modal').open) closeModal();
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    document.body.classList.add('locked');
    $('root').inert = true;
    retry.hidden = !reconnect;
    button.textContent = ready ? '退出当前账号' : '登录';
    for (const el of $('credentials').querySelectorAll('label,.accessHelp')) el.hidden = ready;
    $('account').required = !ready;
    notice.textContent = message;
  }
  async function enter(account) {
    if (window.nurseWeb) {
      progress('已验证，正在加载科研工具…');
      await window.nurseWeb.workspace();
    }
    signedInPhone = account.phone || '';
    const info = await host('init');
    QA = info.test;
    hasKey = info.hasKey;
    S = info.state ? JSON.parse(info.state) : initial();
    p = S.projects.find((x) => x.id === S.active);
    render();
    ready = true;
    $('root').inert = false;
    document.body.classList.remove('locked');
    $('credentials').reset();
    if (QA) await selfTest();
  }
  async function check(login = false) {
    if (checking || quitting) return;
    checking = button.disabled = retry.disabled = true;
    let authenticated = false;
    try {
      const phone = val('account');
      if (login && !/^1[3-9][0-9]{9}$/.test(phone)) throw Error('请核对 11 位手机号。');
      if (login) progress('正在登录…');
      else if (window.nurseWeb && !ready) progress('正在检查登录状态…');
      const result = await host(login ? 'login' : 'session', login ? { phone } : {});
      if (quitting) return;
      checkedAt = Date.now();
      if (!result.authenticated) {
        if (ready) return location.reload();
        lock('', false);
      } else if (!ready) {
        authenticated = true;
        await enter(result);
      } else {
        $('root').inert = false;
        document.body.classList.remove('locked');
      }
      if (result.authenticated && ready && !quitting) syncMiniCode(result.miniCodeSha);
    } catch (err) {
      lock(err.message, !login || authenticated);
      if (!window.nurseWeb && location.search.startsWith('?qa=1')) await host('finish', { text: err.stack || String(err) });
    } finally {
      clearTimeout(slow);
      checking = button.disabled = retry.disabled = false;
    }
  }
  $('credentials').onsubmit = (e) => {
    e.preventDefault();
    if (ready) signOut();
    else check(true);
  };
  retry.onclick = () => check();
  async function signOut() {
    quitting = true;
    lock('正在退出…', false);
    button.disabled = true;
    try {
      await host('logout');
    } finally {
      location.reload();
    }
  }
  actions.logout = () =>
    ask('退出登录', '退出后本机项目和设备绑定会保留。换机时请联系管理员解绑。', '确认退出', signOut);
  setInterval(() => {
    if (ready && !QA && !document.hidden) check();
  }, 45000);
  function resume() {
    if (ready && !QA && !document.hidden) {
      if (Date.now() - checkedAt < 1000) return;
      if (Date.now() - checkedAt > 45000) lock('正在重新验证账号…', false);
      check();
    }
  }
  document.addEventListener('visibilitychange', resume);
  if (!window.nurseWeb) window.nurseResume = resume;
  if (window.nurseWeb) window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      if (ready) lock('正在重新验证账号…', false);
      check();
    }
  });
  check();
})();
