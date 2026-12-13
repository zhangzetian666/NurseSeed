// Run with Node.js + Playwright. All network requests are intercepted in memory.
const { chromium } = require('playwright');
const JSZip = require('../src/vendor/jszip.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function book({ external = false, use1904 = false, wide = false, dtd = false } = {}) {
  const zip = new JSZip();
  const worksheet = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet';
  zip.file('xl/workbook.xml', (dtd ? '<!DOCTYPE workbook>' : '') +
    '<workbook xmlns:r="urn:test"><workbookPr date1904="' + Number(use1904) +
    '"/><sheets><sheet r:id="rId7"/><sheet r:id="rId2"/></sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels',
    '<Relationships><Relationship Id="rId7" Type="' + worksheet + '" ' +
    (external ? 'TargetMode="External" ' : '') + 'Target="/xl/worksheets/sheet7.xml"/></Relationships>');
  zip.file('xl/styles.xml',
    '<styleSheet><numFmts><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/></numFmts>' +
    '<cellXfs><xf numFmtId="0"/><xf numFmtId="165"/></cellXfs></styleSheet>');
  zip.file('xl/sharedStrings.xml',
    '<sst><si><r><t>分</t></r><r><t>组</t></r><rPh><t>phonetic</t></rPh></si><si><t>甲</t></si></sst>');
  zip.file('xl/worksheets/sheet7.xml',
    '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>日期</t></is></c>' +
    '<c r="C1" t="str"><v>有效</v></c><c r="D1" t="str"><v>得分</v></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" s="1"><v>61</v></c><c r="C2" t="b"><v>1</v></c>' +
    '<c r="D2"><f>SUM(3,4)</f><v>7</v></c></row><row r="3"><c r="' + (wide ? 'IQ' : 'B') +
    '3" t="d"><v>2026-01-12T23:59:00</v></c><c r="D3"><f>1+3</f></c></row></sheetData></worksheet>');
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

async function test() {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    headless: true,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    const origin = 'https://files.nurseseed.invalid';
    const assets = { '/jszip.js': '../src/vendor/jszip.js', '/files.js': '../web/files.js' };
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/') return route.fulfill({
        contentType: 'text/html;charset=utf-8',
        headers: { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; img-src 'self' data: blob:" },
        body: '<title>文件测试</title><div id="print">打印内容</div>' +
          '<script src="/jszip.js"></script><script src="/files.js"></script>',
      });
      if (!Object.hasOwn(assets, url.pathname)) return route.abort();
      return route.fulfill({ path: path.resolve(__dirname, assets[url.pathname]) });
    });
    await page.goto(origin);
    const run = (op, msg) => page.evaluate(([op, msg]) => window.nurseFiles(op, msg), [op, msg]);
    const pick = async (op, name, contents) => {
      const waiting = page.waitForEvent('filechooser');
      const [result] = await Promise.all([
        run(op),
        waiting.then((chooser) => name ? chooser.setFiles({
          name,
          mimeType: 'application/octet-stream',
          buffer: Buffer.isBuffer(contents) ? contents : Buffer.from(contents),
        }) : chooser.element().dispatchEvent('cancel')),
      ]);
      return result;
    };
    assert.equal(await pick('mini'), null);
    assert.equal(await pick('bibliography', '测试.ris', '\uFEFFTY  - JOUR\r\nTI  - 护理'), 'TY  - JOUR\r\nTI  - 护理');
    assert.equal(await pick('bibliography', '中文.txt', Buffer.from([0xbb, 0xa4, 0xc0, 0xed])), '护理');
    await assert.rejects(pick('bibliography', 'large.ris', Buffer.alloc(3145729)), /3 MB/);
    const csv = await pick('sheet', '表格.csv', '类别;描述;数量\r\n甲;"受试者""反馈"";\n第二行";2\r\n乙;缺失\r\n');
    assert.deepEqual(csv, {
      name: '表格.csv',
      rows: [['类别', '描述', '数量'], ['甲', '受试者"反馈";\n第二行', '2'], ['乙', '缺失', '']],
    });
    assert.deepEqual((await pick('sheet', '表格.tsv', '分组\t得分\n甲\t3')).rows[1], ['甲', '3']);
    await assert.rejects(pick('sheet', 'bad.csv', 'a,b\n1,"2'), /引号/);
    await assert.rejects(pick('sheet', 'old.xls', 'a,b\n1,2'), /XLSX/);
    await assert.rejects(pick('sheet', 'long.csv', 'a\n' + '1\n'.repeat(50001)), /5 万行/);
    await assert.rejects(pick('sheet', 'wide.tsv', 'A\t'.repeat(250) + 'B\n1'), /250 列/);
    const excel = await pick('sheet', '数据.xlsx', await book());
    assert.deepEqual(excel.rows, [
      ['分组', '日期', '有效', '得分'],
      ['甲', '1900-03-01', 'True', '7'],
      ['', '2026-01-12', '', ''],
    ]);
    assert.equal((await pick('sheet', 'mac.xlsx', await book({ use1904: true }))).rows[1][1], '1904-03-02');
    await assert.rejects(pick('sheet', 'external.xlsx', await book({ external: true })), /工作表/);
    await assert.rejects(pick('sheet', 'wide.xlsx', await book({ wide: true })), /250 列/);
    await assert.rejects(pick('sheet', 'dtd.xlsx', await book({ dtd: true })), /工作表/);

    const png = fs.readFileSync(path.resolve(__dirname, '../src/ui/buddy.png'));
    const jpeg = fs.readFileSync(path.resolve(__dirname, '../src/ui/photo-ward.jpg'));
    assert.match(await pick('mini', '二维码.png', png), /^data:image\/png;base64,/);
    assert.match(await pick('coverPhoto', '病区.jpg', jpeg), /^data:image\/jpeg;base64,/);
    await assert.rejects(pick('mini', 'bad.png', '<svg/>'), /PNG/);
    const huge = Buffer.from(png);
    huge.writeUInt32BE(2500, 16);
    await assert.rejects(pick('mini', 'huge.png', huge), /2400/);

    const buffer = Buffer.alloc(150000, 33);
    for (const suffix of ['docx', 'pptx', 'zip', 'R', 'csv', 'svg', 'png']) {
      const name = '测试.' + suffix;
      const wait = page.waitForEvent('download');
      assert(await run('export', { name, data: buffer.toString('base64') }));
      const download = await wait;
      assert.equal(download.suggestedFilename(), name);
      assert.deepEqual(fs.readFileSync(await download.path()), buffer);
      await download.delete();
    }
    await assert.rejects(run('export', { name: '测试.html', data: '' }), /格式/);
    await page.evaluate(() => {
      window.open = (...args) => { window.opened = args; };
      window.print = () => { window.printed = document.title; };
    });
    assert.equal(await run('pdf', { name: '研究结果.pdf' }), false);
    assert.equal(await page.evaluate(() => window.printed), '研究结果');
    assert.equal(await page.title(), '文件测试');
    for (const url of ['https://doi.org/10.0000/test', 'https://yixiaoyan.com/?distId=655']) {
      await run('open', { url });
      assert.deepEqual(await page.evaluate(() => window.opened), [url, '_blank', 'noopener,noreferrer']);
    }
    for (const url of ['http://doi.org/', 'https://doi.org.example/', 'https://name@doi.org/',
      'https://doi.org:8443/', 'javascript:void(0)', 'https://yixiaoyan.com/?distId=656']) {
      await assert.rejects(run('open', { url }), /文献来源/);
    }
    assert.deepEqual(errors, []);
    assert.equal(await page.locator('input[type=file]').count(), 0);
    console.log('Web files passed: imports, table limits, XLSX, images, downloads, print and approved links.');
  } finally {
    await browser.close();
  }
}
test().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
