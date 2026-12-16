// All output, including the custom AppID variant, lives in a disposable test directory.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('../src/vendor/jszip.js');
const packageBuddy = require('../scripts/package-buddy.cjs');

async function verify(tmp) {
  const source = path.resolve(__dirname, '../nursebuddy');
  const test = path.join(tmp, 'project');
  const out = path.join(tmp, 'artifacts');
  const entries = [
    'app.js', 'app.json', 'app.wxss', 'project.config.json', 'sitemap.json', 'README.md',
    'lib/buddy-data.js', 'lib/library.js', 'lib/word-data.js', 'lib/literature.js',
    'lib/retrieval.js', 'lib/clinical.js', 'lib/clinical-library.js', 'lib/clinical-more.js',
    'lib/clinical-forms.js', 'lib/clinical-scales.js', 'lib/office.js',
    'lib/calculations.js', 'lib/workbench.js', 'lib/survey.js',
    'pages/index/index.js', 'pages/index/index.json', 'pages/index/index.wxml', 'pages/index/index.wxss',
    ...fs.readdirSync(path.join(source, 'assets')).filter((n) => /\.png$/i.test(n)).map((n) => 'assets/' + n),
  ];
  const first = await packageBuddy(source, out);
  assert.equal(path.basename(first.filename), 'nursebuddy-微信小程序-2.2.zip');
  assert.equal(path.basename(first.sums), 'SHA256SUMS-nursebuddy-2.2.txt');
  assert.equal(first.count, entries.length);
  const archive = fs.readFileSync(first.filename);
  const zip = await JSZip.loadAsync(archive, { checkCRC32: true });
  assert.deepEqual(Object.keys(zip.files).sort(), entries.sort());
  assert.equal(first.sha256, createHash('sha256').update(archive).digest('hex'));
  assert.equal(fs.readFileSync(first.sums, 'utf8'), first.sha256 + '  ' + path.basename(first.filename) + '\n');
  for (const entry of entries) {
    const bytes = await zip.file(entry).async('nodebuffer');
    assert.deepEqual(bytes, fs.readFileSync(path.join(source, entry)));
    const copy = path.join(test, entry);
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    fs.writeFileSync(copy, bytes);
  }
  const config = 'project.config.json';
  const original = await zip.file(config).async('string');
  assert.equal(JSON.parse(original).appid, 'touristappid');
  for (const item of ['project.private.config.json', 'lib/private.js', 'assets/private.txt', 'assets/private.jpg']) {
    fs.writeFileSync(path.join(test, item), 'excluded');
  }
  assert.equal((await packageBuddy(test, out)).sha256, first.sha256);
  for (const args of [['--appid'], ['--appid', 'wxINVALID'], ['--appsecret', 'ignored']]) {
    await assert.rejects(packageBuddy(test, out, args), /--appid/);
  }
  const appid = 'wx0123456789abcdef';
  const icon = 'assets/buddy-test-icon_21.PNG';
  const iconData = fs.readFileSync(path.join(test, 'assets/book.png'));
  fs.writeFileSync(path.join(test, icon), iconData);
  const release = await packageBuddy(test, out, ['--appid', appid]);
  const bound = await JSZip.loadAsync(fs.readFileSync(release.filename));
  assert.deepEqual(Object.keys(bound.files).sort(), entries.concat(icon).sort());
  assert.deepEqual(await bound.file(icon).async('nodebuffer'), iconData);
  assert.deepEqual(JSON.parse(await bound.file(config).async('string')), { ...JSON.parse(original), appid });
  assert.equal(fs.readFileSync(path.join(test, config), 'utf8'), original);
  fs.linkSync(path.join(test, 'app.js'), path.join(test, 'alias'));
  await assert.rejects(packageBuddy(test, out), /拒绝链接/);
  console.log('PASS nursebuddy ZIP,', entries.length, 'files, checksums, allowlist, AppID and link checks.');
}

const parent = fs.realpathSync(os.tmpdir());
const tmp = fs.mkdtempSync(path.join(parent, 'nursebuddy-check-'));
verify(tmp).catch((e) => {
  console.error(e);
  process.exitCode = 1;
}).finally(() => {
  const dir = fs.realpathSync(tmp);
  assert.equal(path.dirname(dir), parent);
  assert.match(path.basename(dir), /^nursebuddy-check-[a-z0-9]{6}$/i);
  fs.rmSync(dir, { recursive: true });
});
