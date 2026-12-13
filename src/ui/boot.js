let signedInPhone = '';
(() => {
  const button = $('signIn'),
    notice = $('accessNotice'),
    retry = $('recheck');
  let checking = false,
    ready = false,
    quitting = false,
    checkedAt = 0;
  function lock(message, reconnect) {
    closeModal();
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    document.body.classList.add('locked');
    $('root').inert = true;
    retry.hidden = !reconnect;
    button.textContent = ready ? '退出当前账号' : '登录';
    for (const el of $('credentials').querySelectorAll('label,.accessHelp')) el.hidden = ready;
    $('account').required = $('passcode').required = !ready;
    notice.textContent = message;
  }
  async function enter(account) {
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
    try {
      const phone = val('account'),
        code = val('passcode');
      if (login && (!/^1[3-9][0-9]{9}$/.test(phone) || !/^[0-9]{8}$/.test(code)))
        throw Error('请核对手机号和 8 位登录码。');
      if (login) notice.textContent = '正在登录…';
      const result = await host(login ? 'login' : 'session', login ? { phone, code } : {});
      if (quitting) return;
      checkedAt = Date.now();
      if (!result.authenticated) {
        if (ready) return location.reload();
        lock('', false);
      } else if (!ready) {
        await enter(result);
      } else {
        $('root').inert = false;
        document.body.classList.remove('locked');
      }
    } catch (err) {
      lock(err.message, !login);
      if (location.search.startsWith('?qa=1')) await host('finish', { text: err.stack || String(err) });
    } finally {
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
    ask('退出登录', '本机项目会保留。下次登录需要新登录码，设备名额会继续保留。', '确认退出', signOut);
  setInterval(() => {
    if (ready && !QA && !document.hidden) check();
  }, 45000);
  document.addEventListener('visibilitychange', () => {
    if (ready && !QA && !document.hidden) {
      if (Date.now() - checkedAt > 45000) lock('正在重新验证账号…', false);
      check();
    }
  });
  check();
})();
