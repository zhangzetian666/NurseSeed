// node tests/buddy-office.cjs [--sdk]
// --sdk validates the document and both workbook variants with a built tests/OfficeCheck and pwsh.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const JSZip = require('../src/vendor/jszip.js');
const library = require('../nursebuddy/lib/clinical-library.js');
const src = fs.readFileSync(require.resolve('../nursebuddy/lib/office.js'), 'utf8');
const references = library.flatMap((entry) => entry.refs);

function load(wx) {
  const context = { module: { exports: {} } };
  if (wx) context.wx = wx;
  vm.runInNewContext(src, context, { filename: 'office.js' });
  return context.module.exports;
}

function validatePackages(docx, xlsx, survey) {
  const command = String.raw`
$ErrorActionPreference = 'Stop'
$bin = 'tests/OfficeCheck/bin/Debug/net10.0'
foreach ($file in 'System.IO.Packaging.dll', 'DocumentFormat.OpenXml.Framework.dll', 'DocumentFormat.OpenXml.dll') {
  [void][Reflection.Assembly]::LoadFrom((Get-Item -LiteralPath (Join-Path $bin $file)).FullName)
}
$validator = [DocumentFormat.OpenXml.Validation.OpenXmlValidator]::new()
foreach ($ext in 'docx','xlsx','survey') {
  $bytes = [Convert]::FromBase64String([Console]::ReadLine())
  $stream = [IO.MemoryStream]::new($bytes)
  if ($ext -eq 'docx') {
    $file = [DocumentFormat.OpenXml.Packaging.WordprocessingDocument]::Open($stream, $false)
    if (@($file.MainDocumentPart.HyperlinkRelationships).Length -lt 1) { throw 'Missing links' }
  } else {
    $file = [DocumentFormat.OpenXml.Packaging.SpreadsheetDocument]::Open($stream, $false)
    $tabs = @($file.WorkbookPart.Workbook.Sheets.ChildElements)
    $count = if ($ext -eq 'survey') { 2 } else { 1 }
    if ($tabs.Count -ne $count -or @($file.WorkbookPart.WorksheetParts).Count -ne $count) { throw 'Wrong sheet count' }
    foreach ($tab in $tabs) {
      $part = $file.WorkbookPart.GetPartById($tab.Id.Value)
      if (-not $part.Worksheet) { throw 'Broken worksheet relationship' }
    }
    if ($count -eq 2 -and $tabs[1].Name.Value -ne '数据录入') { throw 'Missing entry tab' }
  }
  $issues = @($validator.Validate($file))
  if ($issues.Length) { throw ($issues | ForEach-Object { $_.Description + ' ' + $_.Path.XPath }) }
  $file.Dispose()
  $stream.Dispose()
}
`;
  execFileSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', command], {
    cwd: path.resolve(__dirname, '..'), input: docx + '\n' + xlsx + '\n' + survey + '\n', windowsHide: true
  });
}

async function read(base64) {
  assert.equal(typeof base64, 'string');
  assert.equal(Buffer.from(base64, 'base64').toString('base64'), base64);
  const zip = await JSZip.loadAsync(base64, { base64: true, checkCRC32: true });
  const parts = {};
  for (const name of Object.keys(zip.files)) {
    const bytes = await zip.file(name).async('nodebuffer');
    const xml = bytes.toString('utf8');
    assert.deepEqual(Buffer.from(xml), bytes);
    assert.match(xml, /^<\?xml/);
    assert.doesNotMatch(xml, /[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/);
    parts[name] = xml;
  }
  assert.ok(parts['[Content_Types].xml'] && parts['_rels/.rels']);
  return parts;
}

async function test() {
  const preview = load();
  let nativeCalls = 0;
  const mini = load({ arrayBufferToBase64(buf) {
    nativeCalls++;
    assert.equal(Object.prototype.toString.call(buf), '[object ArrayBuffer]');
    return Buffer.from(buf).toString('base64');
  } });
  const badNative = load({ arrayBufferToBase64() { throw Error('Unavailable'); } });
  const sample = '护理 & <记录> "引号" é 🧑‍⚕️ \ud800末\udc00尾\u0000\uffff';
  const paragraphs = ['##护理交接\r\n独立一段\n## 文献核对', sample, ' 前后空格 ', ''];
  const refs = references.concat([
    { title: 'A & B', url: 'https://example.org/中文?x=1&y=%2F#summary' },
    { title: '保留标题', url: 'javascript:bad()' },
    { title: '跨协议', url: 'http://example.org/' },
    { url: 'https://user@host.invalid' }, { url: 'https://bad.invalid:80000' },
    { url: 'https://host.invalid/"><tag/>' }, null
  ]);
  const docx = preview.word('科研 & 教学', paragraphs, refs);
  assert.equal(mini.word('科研 & 教学', paragraphs, refs), docx);
  assert.equal(badNative.word('科研 & 教学', paragraphs, refs), docx);
  const doc = await read(docx);
  const main = doc['word/document.xml'];
  const rels = doc['word/_rels/document.xml.rels'];
  assert.match(main, /科研 &amp; 教学/);
  assert.match(main, /护理交接.*独立一段.*文献核对/);
  assert.match(main, /护理 &amp; &lt;记录&gt; &quot;引号&quot; é 🧑‍⚕️ �末�尾��/);
  assert.ok(main.includes(' 前后空格 '));
  assert.ok(main.includes('保留标题'));
  assert.ok(main.includes('https://example.org/中文?x=1&amp;y=%2F#summary'));
  assert.ok(rels.includes('https://example.org/%E4%B8%AD%E6%96%87?x=1&amp;y=%2F#summary'));
  assert.doesNotMatch(main + rels, /javascript:bad|http:\/\/example|host\.invalid|bad\.invalid/);
  assert.equal((main.match(/w:val="Heading1"/g) || []).length, 3);
  assert.equal((rels.match(/TargetMode="External"/g) || []).length, references.length + 1);
  for (const link of main.matchAll(/<w:hyperlink r:id="(\w+)"/g)) {
    assert.ok(rels.includes('Id="' + link[1] + '"'));
  }
  assert.ok(doc['word/styles.xml'].includes('微软雅黑'));
  const noRefs = await read(preview.word('简短记录', ['正文']));
  assert.doesNotMatch(noRefs['word/document.xml'], /原文与出处/);

  const headers = Array.from({ length: 28 }, (_, i) => '第' + i + '项');
  const rows = [headers, ['0012', '=1+2', '+SUM(A1)', '-1', '@test', sample, '_x0041_', '多行\r\n记录'],
    ['一', '这是一段更长的记录'.repeat(8), null, undefined], ['=2+3</t></is><f>1</f>']];
  const xlsx = preview.sheet(" '/护理*分组[:]?&A\\O'Neil' ", rows);
  assert.equal(mini.sheet(" '/护理*分组[:]?&A\\O'Neil' ", rows), xlsx);
  assert.equal(nativeCalls, 2);
  const sheet = await read(xlsx);
  const table = sheet['xl/worksheets/sheet1.xml'];
  assert.doesNotMatch(table, /<f[ >]/);
  assert.ok(table.includes('&lt;f&gt;1&lt;/f&gt;'));
  for (const value of ['0012', '=1+2', '+SUM(A1)', '-1', '@test', '_x005F_x0041_', '多行\n记录']) {
    assert.ok(table.includes('>' + value + '</t>'));
  }
  assert.equal((table.match(/t="inlineStr"/g) || []).length, rows.flat().length);
  assert.ok(table.includes('<autoFilter ref="A1:AB4"/>'));
  assert.ok(table.includes('state="frozen"'));
  assert.match(table, /<col min="2" max="2" width="56"/);
  assert.match(sheet['xl/workbook.xml'], /_xlnm.Print_Titles/);
  assert.throws(() => preview.sheet('过长', [['x'.repeat(32768)]]), /A1/);
  await read(preview.sheet('', []));
  assert.ok(!sheet['xl/worksheets/sheet2.xml']);
  assert.equal(preview.sheet('编码表', rows, []), preview.sheet('编码表', rows));
  const entryHeaders = ['记录编号', '问题 A & B', '=SUM(A1)'];
  const survey = preview.sheet('数据录入', rows, entryHeaders);
  assert.equal(survey, mini.sheet('数据录入', rows, entryHeaders));
  const book = await read(survey);
  const entry = book['xl/worksheets/sheet2.xml'];
  assert.match(book['xl/workbook.xml'], /<sheet name="编码表".*<sheet name="数据录入"/);
  assert.match(book['xl/workbook.xml'], /localSheetId="1">&apos;数据录入&apos;!\$1:\$1/);
  assert.match(entry, /记录编号.*问题 A &amp; B.*=SUM\(A1\)/);
  assert.match(entry, /<autoFilter ref="A1:C11"\/>/);
  assert.equal((entry.match(/<row /g) || []).length, 11);
  assert.equal((entry.match(/<c r="\w+" s="[23]"\/>/g) || []).length, 30);
  assert.doesNotMatch(entry, /<f[ >]/);
  assert.match(book['xl/worksheets/sheet1.xml'], /0012/);
  if (process.argv.includes('--sdk')) validatePackages(docx, xlsx, survey);
  console.log('PASS nursebuddy DOCX/XLSX, CRC32, UTF-8, preview + mini, links, cell safety' +
    (process.argv.includes('--sdk') ? ', OpenXML SDK' : ''));
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
