(async () => {
  try {
    const info = await host('init');
    QA = info.test;
    hasKey = info.hasKey;
    S = info.state ? JSON.parse(info.state) : initial();
    p = S.projects.find((x) => x.id === S.active);
    render();
    if (QA) await selfTest();
  } catch (err) {
    $('view').innerHTML =
      `<div class="card"><h2>暂时无法加载工作台</h2><p class="text">${esc(err.message)}</p><p>请确认使用的是创建项目时的 Windows 账户。程序不会重置已有数据。</p></div>`;
    if (location.search.startsWith('?qa=1')) await host('finish', { text: err.stack || String(err) });
  }
})();
