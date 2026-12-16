// node scripts/package-buddy.cjs [--appid wx0123456789abcdef]
// A release contains the importable project at the ZIP root, never the whole working tree.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const JSZip = require('../src/vendor/jszip.js');

const version = '2.2';
const name = 'nursebuddy-微信小程序-' + version + '.zip';
const manifest = 'SHA256SUMS-nursebuddy-' + version + '.txt';
const files = [
  'project.config.json', 'app.js', 'app.json', 'app.wxss', 'sitemap.json', 'README.md',
  'pages/index/index.js', 'pages/index/index.json', 'pages/index/index.wxml', 'pages/index/index.wxss',
  'lib/buddy-data.js', 'lib/word-data.js', 'lib/library.js', 'lib/literature.js',
  'lib/retrieval.js', 'lib/clinical.js', 'lib/clinical-library.js', 'lib/clinical-more.js',
  'lib/clinical-forms.js', 'lib/clinical-scales.js', 'lib/office.js',
  'lib/calculations.js', 'lib/workbench.js', 'lib/survey.js',
];

function checkPath(file, directory = false, optional = false) {
  const info = fs.lstatSync(file, { throwIfNoEntry: !optional });
  if (!info) return;
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile() || info.nlink !== 1)) {
    throw Error('拒绝链接或文件类型异常的路径 ' + file);
  }
}

async function packageBuddy(source, output, args = []) {
  const appid = args[1];
  if (args.length && (args.length !== 2 || args[0] !== '--appid' || !/^wx[0-9a-fA-F]{16}$/.test(appid))) {
    throw Error('用法 node scripts/package-buddy.cjs [--appid wx0123456789abcdef]');
  }
  for (const dir of ['', 'lib', 'pages', 'pages/index', 'assets']) checkPath(path.join(source, dir), true);
  const assets = fs.readdirSync(path.join(source, 'assets'))
    .filter((entry) => /^[a-z0-9][a-z0-9_-]*\.png$/i.test(entry))
    .sort().map((entry) => 'assets/' + entry);
  if (!assets.length) throw Error('缺少小程序 PNG 资源');

  const zip = new JSZip();
  const contents = new Map();
  for (const entry of [...files, ...assets]) {
    const target = path.join(source, entry);
    checkPath(target);
    let bytes = fs.readFileSync(target);
    if (entry === 'project.config.json') {
      const config = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
      if (config.appid !== 'touristappid') throw Error('源码应保留 touristappid，正式 AppID 请用 --appid 传入。');
      if (appid) bytes = Buffer.from(JSON.stringify({ ...config, appid }, null, 2) + '\n');
    }
    contents.set(entry, bytes);
    // Deterministic timestamps allow comparing builds made on different machines.
    zip.file(entry, bytes, { date: new Date('2000-01-01T00:00:00Z'), createFolders: false });
  }
  const archive = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const unpacked = await JSZip.loadAsync(archive, { checkCRC32: true });
  if (Object.keys(unpacked.files).length !== contents.size) throw Error('压缩包文件清单不一致');
  for (const [entry, expected] of contents) {
    const file = unpacked.file(entry);
    if (!file || !(await file.async('nodebuffer')).equals(expected)) throw Error('解压校验失败 ' + entry);
  }

  fs.mkdirSync(output, { recursive: true });
  checkPath(output, true);
  const filename = path.join(output, name);
  const sums = path.join(output, manifest);
  for (const item of [filename, sums]) checkPath(item, false, true);
  const sha256 = createHash('sha256').update(archive).digest('hex');
  fs.writeFileSync(filename, archive);
  if (!fs.readFileSync(filename).equals(archive)) throw Error('压缩包写入校验失败');
  fs.writeFileSync(sums, sha256 + '  ' + name + '\n');
  return { filename, sums, count: contents.size, sha256 };
}

module.exports = packageBuddy;
if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  packageBuddy(path.join(root, 'nursebuddy'), path.join(root, '交付'), process.argv.slice(2))
    .then(({ filename, count, sha256 }) => console.log(filename, count, 'files verified', sha256))
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });
}
