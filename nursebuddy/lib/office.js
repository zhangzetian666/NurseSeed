// Small, synchronous OOXML writer shared by WeChat and the offline preview.
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS = 'http://schemas.openxmlformats.org/';
const REL = NS + 'officeDocument/2006/relationships';
const WORD = NS + 'wordprocessingml/2006/main';
const EXCEL = NS + 'spreadsheetml/2006/main';

function plain(value) {
  return String(value == null ? '' : value).replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '\ufffd');
}

function escapeXml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function utf8(text) {
  const bytes = new Uint8Array(text.length * 3);
  let p = 0;
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdfff) {
      const next = text.charCodeAt(i + 1);
      if (c < 0xdc00 && next >= 0xdc00 && next <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + next - 0xdc00;
        i++;
      } else c = 0xfffd;
    }
    if (c < 128) {
      bytes[p++] = c;
      continue;
    }
    if (c >= 0x10000) {
      bytes[p++] = 240 | (c >>> 18);
      bytes[p++] = 128 | ((c >>> 12) & 63);
    } else if (c >= 0x800) bytes[p++] = 224 | (c >>> 12);
    if (c >= 0x800) bytes[p++] = 128 | ((c >>> 6) & 63);
    else bytes[p++] = 192 | (c >>> 6);
    bytes[p++] = 128 | (c & 63);
  }
  return bytes.subarray(0, p);
}

function base64(bytes) {
  if (typeof wx !== 'undefined' && wx && typeof wx.arrayBufferToBase64 === 'function') {
    try {
      const result = wx.arrayBufferToBase64(bytes.buffer);
      if (typeof result === 'string' && result) return result;
    } catch (_) { /* Older runtimes can use the same fallback as the preview. */ }
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const chunks = [];
  let chunk = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    chunk += chars[n >>> 18] + chars[(n >>> 12) & 63]
      + (i + 1 < bytes.length ? chars[(n >>> 6) & 63] : '=')
      + (i + 2 < bytes.length ? chars[n & 63] : '=');
    if (chunk.length >= 8192) { chunks.push(chunk); chunk = ''; }
  }
  return chunks.join('') + chunk;
}

const crcTable = new Uint32Array(256);
for (let i = 0; i < crcTable.length; i++) {
  let n = i;
  for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  crcTable[i] = n;
}

// Fixed DOS date (1980-01-01), no compression. Only the part contents come from users.
function zip(parts) {
  let local = 0;
  let central = 0;
  const files = Object.keys(parts).map(function (path) {
    const name = utf8(path);
    const data = utf8(XML + parts[path]);
    let crc = -1;
    for (let i = 0; i < data.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 255];
    local += 30 + name.length + data.length;
    central += 46 + name.length;
    return { name: name, data: data, crc: ~crc };
  });
  const bytes = new Uint8Array(local + central + 22);
  const view = new DataView(bytes.buffer);
  let pos = 0;
  function put16(n) { view.setUint16(pos, n, true); pos += 2; }
  function put32(n) { view.setUint32(pos, n, true); pos += 4; }
  function write(data) { bytes.set(data, pos); pos += data.length; }
  function header(file) {
    put16(20); put16(0x800); put16(0); put16(0); put16(33);
    put32(file.crc); put32(file.data.length); put32(file.data.length);
    put16(file.name.length); put16(0);
  }
  files.forEach(function (file) {
    file.offset = pos;
    put32(0x04034b50); header(file); write(file.name); write(file.data);
  });
  files.forEach(function (file) {
    put32(0x02014b50); put16(20); header(file);
    put16(0); put16(0); put16(0); put32(0); put32(file.offset); write(file.name);
  });
  put32(0x06054b50); put16(0); put16(0); put16(files.length); put16(files.length);
  put32(central); put32(local); put16(0);
  return base64(bytes);
}

function relationship(id, type, target) {
  return '<Relationship Id="rId' + id + '" Type="' + REL + '/' + type + '" Target="' + escapeXml(target)
    + '"' + (type === 'hyperlink' ? ' TargetMode="External"' : '') + '/>';
}

function relationships(content) {
  return '<Relationships xmlns="' + NS + 'package/2006/relationships">' + content + '</Relationships>';
}

function packageParts(main, types) {
  const ext = 'application/vnd.openxmlformats-officedocument.';
  const overrides = Object.keys(types).map(function (path) {
    return '<Override PartName="/' + path + '" ContentType="' + ext + types[path] + '+xml"/>';
  });
  return {
    '[Content_Types].xml': '<Types xmlns="' + NS + 'package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>' + overrides.join('') + '</Types>',
    '_rels/.rels': relationships(relationship(1, 'officeDocument', main))
  };
}

function wordStyles() {
  function style(id, name, size, color, props, bold) {
    const parent = id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>';
    return '<w:style w:type="paragraph" w:styleId="' + id + '"' + (!parent ? ' w:default="1"' : '') + '>'
      + '<w:name w:val="' + name + '"/>' + parent + '<w:qFormat/><w:pPr>' + props + '</w:pPr><w:rPr>'
      + '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="微软雅黑"/>' + (bold ? '<w:b/>' : '')
      + '<w:color w:val="' + color + '"/><w:sz w:val="' + size + '"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/>'
      + '</w:rPr></w:style>';
  }
  return '<w:styles xmlns:w="' + WORD + '">'
    + style('Normal', 'Normal', 22, '203A40', '<w:widowControl/><w:spacing w:after="135" w:line="360" w:lineRule="auto"/>')
    + style('Title', 'Title', 38, '143E42', '<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="7" w:color="248579"/></w:pBdr><w:spacing w:after="300"/>', true)
    + style('Heading1', 'heading 1', 28, '14695F', '<w:keepNext/><w:keepLines/><w:spacing w:before="215" w:after="100"/><w:outlineLvl w:val="0"/>', true)
    + style('Source', 'Source', 20, '3F565B', '<w:spacing w:before="90" w:after="35"/>')
    + '</w:styles>';
}

// Avoid dependence on browser URL APIs in mini programs. Accept external HTTPS links only.
function httpsTarget(value) {
  const match = /^https:\/\/([^/?#:\s]+)(?::([0-9]{1,5}))?([/?#].*)?$/i.exec(value);
  if (!match || !/^[a-z0-9\u3400-\u9fff-]+(?:\.[a-z0-9\u3400-\u9fff-]+)*$/i.test(match[1])
    || /(^|\.)-|-(\.|$)/.test(match[1]) || Number(match[2]) > 65535 || /[\s<>"\\\u0000-\u001f\u007f]/.test(value)) return '';
  try {
    const tail = encodeURI(match[3] || '').replace(/%25([a-f0-9]{2})/gi, '%$1');
    return 'https://' + match[1] + (match[2] ? ':' + match[2] : '') + tail;
  } catch (_) { return ''; }
}

function word(title, paragraphs, refs) {
  const parts = packageParts('word/document.xml', {
    'word/document.xml': 'wordprocessingml.document.main',
    'word/styles.xml': 'wordprocessingml.styles',
    'word/footer1.xml': 'wordprocessingml.footer'
  });
  const rels = [relationship(1, 'styles', 'styles.xml'), relationship(2, 'footer', 'footer1.xml')];
  const body = [];
  function paragraph(value, style, keep) {
    body.push('<w:p><w:pPr><w:pStyle w:val="' + style + '"/>' + (keep ? '<w:keepNext/>' : '')
      + '</w:pPr><w:r><w:t xml:space="preserve">' + escapeXml(value) + '</w:t></w:r></w:p>');
  }
  paragraph(plain(title).replace(/\n/g, ' ').trim() || 'nursebuddy', 'Title');
  if (Array.isArray(paragraphs)) paragraphs.forEach(function (value) {
    plain(value).split('\n').forEach(function (line) {
      const heading = /^\s*##\s*/.test(line);
      paragraph(heading ? line.replace(/^\s*##\s*/, '') : line, heading ? 'Heading1' : 'Normal');
    });
  });
  let count = 0;
  if (Array.isArray(refs)) refs.forEach(function (ref) {
    if (!ref) return;
    const label = plain(ref.title).replace(/\n/g, ' ').trim();
    const url = String(ref.url || '').trim();
    const target = httpsTarget(url);
    if (!label && !target) return;
    if (!count) paragraph('原文与出处', 'Heading1');
    count++;
    paragraph('[' + count + '] ' + (label || '来源链接'), 'Source', !!target);
    if (!target) return;
    const id = rels.length + 1;
    rels.push(relationship(id, 'hyperlink', target));
    body.push('<w:p><w:pPr><w:pStyle w:val="Source"/><w:wordWrap w:val="0"/></w:pPr>'
      + '<w:hyperlink r:id="rId' + id + '"><w:r><w:rPr><w:color w:val="146CA4"/><w:u w:val="single"/></w:rPr>'
      + '<w:t>' + escapeXml(url) + '</w:t></w:r></w:hyperlink></w:p>');
  });
  parts['word/_rels/document.xml.rels'] = relationships(rels.join(''));
  parts['word/styles.xml'] = wordStyles();
  parts['word/footer1.xml'] = '<w:ftr xmlns:w="' + WORD + '"><w:p><w:pPr><w:jc w:val="right"/></w:pPr>'
    + '<w:r><w:rPr><w:color w:val="547978"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">nursebuddy   /   </w:t></w:r>'
    + '<w:fldSimple w:instr="PAGE"/></w:p></w:ftr>';
  parts['word/document.xml'] = '<w:document xmlns:w="' + WORD + '" xmlns:r="' + REL + '"><w:body>'
    + body.join('') + '<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/>'
    + '<w:pgMar w:top="1247" w:right="1247" w:bottom="1247" w:left="1247" w:header="610" w:footer="610" w:gutter="0"/>'
    + '</w:sectPr></w:body></w:document>';
  return zip(parts);
}

function excelStyles() {
  function font(header) {
    return '<font>' + (header ? '<b/>' : '') + '<sz val="11"/><color rgb="' + (header ? 'FFFFFFFF' : 'FF203A40')
      + '"/><name val="微软雅黑"/></font>';
  }
  function fill(rgb) {
    return '<fill><patternFill patternType="solid"><fgColor rgb="FF' + rgb + '"/><bgColor indexed="64"/></patternFill></fill>';
  }
  function cellStyle(fontId, fillId) {
    return '<xf numFmtId="49" fontId="' + fontId + '" fillId="' + fillId + '" borderId="1" xfId="0"'
      + ' applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">'
      + '<alignment horizontal="left" vertical="center" wrapText="1"/></xf>';
  }
  const basic = '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"';
  return '<styleSheet xmlns="' + EXCEL + '"><fonts count="2">' + font(false) + font(true) + '</fonts>'
    + '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
    + fill('14695F') + fill('EEF8F6') + '</fills>'
    + '<borders count="2"><border/><border><bottom style="thin"><color rgb="FFD6E8E4"/></bottom></border></borders>'
    + '<cellStyleXfs count="1">' + basic + '/></cellStyleXfs><cellXfs count="4">' + basic + ' xfId="0"/>'
    + cellStyle(1, 2) + cellStyle(0, 0) + cellStyle(0, 3) + '</cellXfs>'
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}

function columnName(index) {
  let name = '';
  while (index > 0) {
    index--;
    name = String.fromCharCode(65 + index % 26) + name;
    index = Math.floor(index / 26);
  }
  return name;
}

function displayWidth(text) {
  let width = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code < 0xdc00 && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff) i++;
    width += code === 9 ? 4 : code > 255 ? 2 : 1;
  }
  return width;
}

// Excel decodes literal _xHHHH_ sequences. Escape the leading underscore first.
function excelText(value) {
  return escapeXml(value.replace(/_(?=x[0-9a-f]{4}_)/gi, '_x005F_'));
}

function worksheet(heading, rows, entry) {
  const data = Array.isArray(rows) && rows.length ? rows : [[]];
  if (data.length > 1048576) throw Error('记录超过 Excel 单表行数上限，请分批导出。');
  const widths = [14];
  const matrix = data.map(function (row, i) {
    if (!Array.isArray(row)) return [];
    if (row.length > 16384) throw Error('记录超过 Excel 列数上限。');
    return row.map(function (cell, j) {
      const value = plain(cell);
      if (value.length > 32767) throw Error('单元格 ' + columnName(j + 1) + (i + 1) + ' 的文字超过 Excel 上限，请拆分。');
      const lengths = value.split('\n').map(displayWidth);
      let width = 14;
      lengths.forEach(function (n) { width = Math.max(width, n + (i ? 3 : 6)); });
      widths[j] = Math.min(56, Math.max(widths[j] || 0, width));
      return { value: value, lengths: lengths };
    });
  });
  const columns = [];
  let totalWidth = 0;
  for (let j = 0; j < widths.length; j++) {
    widths[j] = widths[j] || 14;
    totalWidth += widths[j];
    columns.push('<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + widths[j] + '" customWidth="1"/>');
  }
  const lines = matrix.map(function (row, i) {
    let maxLines = 1;
    const style = i === 0 ? 1 : i % 2 ? 2 : 3;
    const cells = row.map(function (cell, j) {
      let wraps = 0;
      cell.lengths.forEach(function (n) { wraps += Math.max(1, Math.ceil(n / (widths[j] - (i ? 3 : 6)))); });
      maxLines = Math.max(wraps, maxLines);
      // Styled but truly empty cells stay out of Excel's COUNTA until filled.
      if (entry && i > 0) return '<c r="' + columnName(j + 1) + (i + 1) + '" s="' + style + '"/>';
      // Always store as inline text, including leading =, +, -, @ and leading zeros.
      return '<c r="' + columnName(j + 1) + (i + 1) + '" s="' + style + '" t="inlineStr">'
        + '<is><t xml:space="preserve">' + excelText(cell.value) + '</t></is></c>';
    });
    const height = Math.min(409, 19 * maxLines + (i ? 9 : 14));
    return '<row r="' + (i + 1) + '" ht="' + height + '" customHeight="1">' + cells.join('') + '</row>';
  });
  const range = 'A1:' + columnName(widths.length) + matrix.length;
  const header = excelText(heading.slice(0, 105).replace(/[\ud800-\udbff]$/, '').replace(/&/g, '&&'));
  return '<worksheet xmlns="' + EXCEL + '"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
    + '<dimension ref="' + range + '"/><sheetViews><sheetView workbookViewId="0" showGridLines="0">'
    + '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
    + '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'
    + '<sheetFormatPr defaultRowHeight="20"/><cols>' + columns.join('') + '</cols><sheetData>' + lines.join('') + '</sheetData>'
    + (widths.length > 1 && matrix.length > 1 ? '<autoFilter ref="' + range + '"/>' : '')
    + '<pageMargins left="0.35" right="0.35" top="0.75" bottom="0.65" header="0.3" footer="0.3"/>'
    + '<pageSetup paperSize="9" orientation="' + (totalWidth > 95 ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/>'
    + '<headerFooter><oddHeader>&amp;C&amp;B' + header + '</oddHeader><oddFooter>&amp;Lnursebuddy&amp;R&amp;P / &amp;N</oddFooter></headerFooter></worksheet>';
}

function sheet(title, rows, entryHeaders) {
  const heading = plain(title).replace(/[\n\t]/g, ' ').trim() || 'nursebuddy';
  let name = heading.replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31).replace(/[\ud800-\udbff]$/, '').replace(/^[\s']+|[\s']+$/g, '');
  if (!name || /^history$/i.test(name)) name = '护理记录';
  const hasEntry = Array.isArray(entryHeaders) && entryHeaders.length > 0;
  if (hasEntry && name === '数据录入') name = '编码表';
  const sheets = [{ name: name, heading: heading, rows: rows }];
  if (hasEntry) {
    const entryRows = [entryHeaders];
    const blank = entryHeaders.map(function () { return ''; });
    for (let i = 0; i < 10; i++) entryRows.push(blank);
    sheets.push({ name: '数据录入', heading: heading + ' · 数据录入', rows: entryRows, entry: true });
  }
  const types = { 'xl/workbook.xml': 'spreadsheetml.sheet.main', 'xl/styles.xml': 'spreadsheetml.styles' };
  const tabs = [], titles = [], rels = [];
  sheets.forEach(function (tab, i) {
    const id = i + 1;
    tab.path = 'worksheets/sheet' + id + '.xml';
    types['xl/' + tab.path] = 'spreadsheetml.worksheet';
    tabs.push('<sheet name="' + excelText(tab.name) + '" sheetId="' + id + '" r:id="rId' + id + '"/>');
    const repeat = excelText("'" + tab.name.replace(/'/g, "''") + "'!$1:$1");
    titles.push('<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">' + repeat + '</definedName>');
    rels.push(relationship(id, 'worksheet', tab.path));
  });
  rels.push(relationship(sheets.length + 1, 'styles', 'styles.xml'));
  const parts = packageParts('xl/workbook.xml', types);
  parts['xl/workbook.xml'] = '<workbook xmlns="' + EXCEL + '" xmlns:r="' + REL + '"><sheets>' + tabs.join('')
    + '</sheets><definedNames>' + titles.join('') + '</definedNames></workbook>';
  parts['xl/_rels/workbook.xml.rels'] = relationships(rels.join(''));
  parts['xl/styles.xml'] = excelStyles();
  sheets.forEach(function (tab) { parts['xl/' + tab.path] = worksheet(tab.heading, tab.rows, tab.entry); });
  return zip(parts);
}

module.exports = { word: word, sheet: sheet };
