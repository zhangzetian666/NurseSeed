// Keep the native transport private to the app's packaged pages.
(() => {
  if (!window.NurseSeedAndroid) return;
  const listeners = new Set();
  if (
    !window.crypto.randomUUID ||
    !window.structuredClone ||
    !Array.prototype.findLastIndex ||
    !CSS.supports('selector(:has(*))')
  ) {
    document.getElementById('credentials').innerHTML =
      '<h2>请更新安卓系统 WebView</h2><p>当前网页组件版本过旧。请在应用商店更新 Android System WebView 或 Chrome 后重新打开。</p>';
    return;
  }
  window.chrome = window.chrome || {};
  window.chrome.webview = {
    postMessage: (request) => window.NurseSeedAndroid.postMessage(JSON.stringify(request)),
    addEventListener(event, listener) {
      if (event === 'message') listeners.add(listener);
    },
  };
  window.nurseReceive = (data) => listeners.forEach((listener) => listener({ data }));
})();
