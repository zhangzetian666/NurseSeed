// Build a standalone preview from the same WXML, WXSS and Page module as WeChat.
// Only repository sources are compiled. Form input and browser storage are always data.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Script } = require('node:vm');
const root = path.resolve(__dirname, '..');
const project = path.join(root, 'nursebuddy');
const read = (name) => fs.readFileSync(name, 'utf8').replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
const source = (name) => read(path.join(project, name));
const frame = (name) => read(path.join(__dirname, 'buddy-preview', name));

const entities = { '&gt;': '>', '&lt;': '<', '&amp;': '&', '&quot;': '"', '&apos;': "'", '&nbsp;': '\xa0' };
const decode = (s) => s.replace(/&\w+;/g, (token) => entities[token] ?? token);
function parse(wxml) {
  const stack = [{ children: [] }];
  const tokens = /<\/?[\w:-]+(?:[^"'><]|"[^"]*"|'[^']*')*>|\{\{.*?\}\}|[^<{]+|./gs;
  for (const token of wxml.replace(/<!--.*?-->/gs, '').match(tokens)) {
    const list = stack.at(-1).children;
    if (token.startsWith('</')) {
      if (stack.length === 1 || stack.pop().tag !== token.slice(2, -1).trim()) throw Error(token);
    } else if (token.startsWith('<') && token.length > 1) {
      const [, tag, rest, end] = token.match(/^<([\w:-]+)(.*?)(\/?)>$/s);
      const attrs = {};
      for (const [, name, d, s] of rest.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
        attrs[name] = decode(d ?? s ?? 'true');
      }
      const node = { tag, attrs, children: [] };
      list.push(node);
      if (!end) stack.push(node);
    } else if (list.at(-1)?.text !== undefined) list.at(-1).text += token;
    else list.push({ text: token });
  }
  if (stack.length !== 1) throw Error('Unclosed WXML tag ' + stack.at(-1).tag);
  return stack[0].children;
}

// Compile the small subset of WXML used by this project into ordinary static JS.
// A stable key lets the renderer preserve text selection, focus and scroll positions.
function compile(nodes) {
  const variables = new Set();
  function expression(value) {
    const parts = value.split(/(\{\{.*?\}\})/s).filter(Boolean);
    const fragments = parts.map((part) => {
      if (!part.startsWith('{{')) return JSON.stringify(part);
      const code = part.slice(2, -2).trim();
      const bare = code.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '');
      for (const [name] of bare.matchAll(/(?<![\w$.])[$a-zA-Z_][\w$]*/g)) {
        if (!/^(?:true|false|undefined|null|typeof)$/.test(name)) variables.add(name);
      }
      return '(' + code + ')';
    });
    return fragments.length === 1 ? fragments[0] : '[' + fragments.join(',') + '].join("")';
  }
  let next = 0;
  function emit(children, target, key) {
    let code = '';
    for (const { tag, attrs: a, text, children: inner } of children) {
      const n = ++next;
      if (!tag) {
        const label = decode(text.replace(/^\s*\n\s*|\s*\n\s*$/g, ''));
        if (/[^ \t\n]/.test(label)) code += target + '.push({key:' + key + '+"' + n + '",text:' + expression(label) + '});\n';
        continue;
      }
      let prefix = key, suffix = '';
      if (a['wx:for']) {
        const item = a['wx:for-item'] ?? 'item', index = a['wx:for-index'] ?? 'index';
        const id = a['wx:key'];
        const ref = id === '*this' ? item : id && /^\w+$/.test(id) ? item + '[' + JSON.stringify(id) + ']' : index;
        prefix = '$key' + n;
        code += 'Array.from(' + expression(a['wx:for']) + ' || []).forEach((' + item + ',' + index + ')=>{\n' +
          'const ' + prefix + '=' + key + '+"' + n + '/"+(' + ref + '??' + index + ')+"/";\n';
        suffix = '});\n';
      }
      if (a['wx:if'] || a['wx:elif'] || a['wx:else']) {
        const condition = a['wx:if'] || a['wx:elif'];
        if (!a['wx:if']) code += 'else ';
        if (condition) code += 'if (' + expression(condition) + ') ';
        code += '{\n';
        suffix = '}\n' + suffix;
      }
      if (tag === 'block') code += emit(inner, target, prefix);
      else {
        const args = Object.entries(a).filter(([k]) => !k.startsWith('wx:'))
          .map(([k, v]) => JSON.stringify(k) + ':' + expression(v)).join(',');
        const slot = '$slot' + n;
        code += 'const ' + slot + '=[];\n' + emit(inner, slot, prefix) +
          target + '.push({tag:"' + tag + '",key:' + prefix + '+"' + n + '",attrs:{' +
          args + '},children:' + slot + '});\n';
      }
      code += suffix;
    }
    return code;
  }
  const body = emit(nodes, '$nodes', '""');
  return 'function template($data){const {' + [...variables].join(',') +
    '}=$data, $nodes=[];\n' + body + 'return $nodes;}\n';
}

const modules = new Map();
function bundle(id) {
  if (modules.has(id)) return id;
  if (!/^(?:lib\/[\w/-]+|pages\/index\/index)$/.test(id)) throw Error('Unexpected module ' + id);
  modules.set(id, '');
  const js = source(id + '.js').replace(/\brequire\(['"](\.[^'"]+)['"]\)/g, (_, request) => {
    const dep = path.posix.join(path.posix.dirname(id), request.replace(/\.js$/, ''));
    return 'require(' + JSON.stringify(bundle(dep)) + ')';
  });
  modules.set(id, JSON.stringify(id) + ': function(module,exports,require){\n' + js + '\n}');
  return id;
}
const entry = bundle('pages/index/index');
const images = {};
if (fs.existsSync(path.join(project, 'assets'))) {
  for (const name of fs.readdirSync(path.join(project, 'assets'), { recursive: true })) {
    if (!name.endsWith('.png')) continue;
    const bytes = fs.readFileSync(path.join(project, 'assets', name));
    images['/assets/' + name.replaceAll('\\', '/')] = 'data:image/png;base64,' + bytes.toString('base64');
  }
}
const settings = JSON.parse(source('app.json')).window;
const script = [
  "(() => {'use strict';",
  'const images=' + JSON.stringify(images) + ', settings=' + JSON.stringify(settings) + ';',
  compile(parse(source(entry + '.wxml'))),
  frame('runtime.js'),
  'const modules={' + [...modules.values()].join(',\n') + '}, cache=new Map();',
  'function require(id){if(!cache.has(id)){const m={exports:{}}; cache.set(id,m); modules[id](m,m.exports,require);}return cache.get(id).exports;}',
  'require(' + JSON.stringify(entry) + ');',
  '})();',
].join('\n').replace(/<\/script/gi, '<\\/script');
new Script(script, { filename: 'nursebuddy-preview.js' }); // Parse only, before replacing a working preview.
const hash = createHash('sha256').update(script).digest('base64');
const wxss = [fs.existsSync(path.join(project, 'app.wxss')) ? source('app.wxss') : '', source(entry + '.wxss')]
  .join('\n').replace(/(-?\d*\.?\d+)rpx\b/g, 'calc(var(--rpx) * $1)')
  .replace(/(-?\d*\.?\d+)vh\b/g, 'calc(var(--vh) * $1)')
  .replace(/(-?\d*\.?\d+)vw\b/g, 'calc(var(--vw) * $1)')
  .replace(/(?<![.\w-])image\b/g, 'img');
const html = frame('frame.html')
  .replace('/* WXSS */', () => wxss)
  .replace('SCRIPT_HASH', hash)
  .replace('/* RUNTIME */', () => script);
const delivery = path.join(root, '交付');
fs.mkdirSync(delivery, { recursive: true });
const filename = path.join(delivery, 'nursebuddy-交互预览.html');
fs.writeFileSync(filename, html);
console.log('Wrote', filename, Buffer.byteLength(html), 'bytes');
