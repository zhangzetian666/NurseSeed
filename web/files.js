// Browser bridge for the existing desktop file operations. Files never leave this tab.
(() => {
  'use strict';
  const MB = 1024 * 1024;
  const maxRows = 50001; // One header row and 50,000 observations.
  const maxColumns = 250;
  const maxSize = 9000000;
  const full = '请限制在 250 列、5 万行以内。';
  const large = '表格过大，请拆分后重试。';
  const invalid = '无法读取首张工作表，请用 Excel 重新保存为 XLSX 或 CSV。';
  const legacy = '请先将旧版 XLS 文件另存为 XLSX 或 CSV。';
  const inputs = {
    sheet: ['.xlsx,.csv,.tsv', 20, '请将表格分为每个文件不超过 20 MB。'],
    bibliography: ['.ris,.enw,.txt,.nbib,.net,.ref,.csv,.tsv', 3, '请分批导入，每批文件不超过 3 MB。'],
    mini: ['.png,.jpg,.jpeg', 2, '请使用 2 MB 以内的小程序码图片。'],
    coverPhoto: ['.png,.jpg,.jpeg', 12, '照片应在 12 MB 以内。'],
  };
  const outputTypes = {
    png: 'image/png',
    svg: 'image/svg+xml',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain;charset=utf-8',
    csv: 'text/csv;charset=utf-8',
    pdf: 'application/pdf',
    zip: 'application/zip',
    json: 'application/json',
    r: 'text/plain;charset=utf-8',
  };
  const sources = new Set([
    'openalex.org', 'europepmc.org', 'pubmed.ncbi.nlm.nih.gov', 'doi.org', 'pmc.ncbi.nlm.nih.gov',
    'www.ncbi.nlm.nih.gov', 'meshb.nlm.nih.gov', 'www.cnki.net', 'kns.cnki.net', 'www.cqvip.com',
    'qikan.cqvip.com', 'www.yiigle.com', 'rs.yiigle.com', 'www.wanfangdata.com.cn',
    's.wanfangdata.com.cn', 'd.wanfangdata.com.cn',
  ]);

  function openSource(raw) {
    const error = '仅可打开受支持的文献来源或资源主页。';
    let url;
    try {
      url = new URL(raw);
    } catch {
      throw Error(error);
    }
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        (!sources.has(url.hostname) && url.href !== 'https://yixiaoyan.com/?distId=655')) {
      throw Error(error);
    }
    window.open(url.href, '_blank', 'noopener,noreferrer');
    return true;
  }

  function safeName(raw) {
    if (typeof raw !== 'string') throw Error('缺少文件名。');
    const name = raw.replace(/[\\/:*?"<>|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '_').trim();
    const dot = name.lastIndexOf('.');
    const ext = name.slice(dot + 1).toLowerCase();
    if (dot <= 0 || !Object.hasOwn(outputTypes, ext)) throw Error('不支持该格式。');
    return { name: name.slice(0, dot).slice(0, 100) + name.slice(dot), type: outputTypes[ext] };
  }

  function download(msg) {
    const { name, type } = safeName(msg.name);
    if (typeof msg.data !== 'string') throw Error('导出文件内容无效。');
    const chunks = [];
    // Decode in aligned base64 blocks without retaining a second complete binary string.
    for (let pos = 0; pos < msg.data.length; pos += 65536) {
      const binary = atob(msg.data.slice(pos, pos + 65536));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      chunks.push(bytes);
    }
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob(chunks, { type }));
    link.href = url;
    link.download = name;
    link.rel = 'noopener';
    document.body.append(link);
    try {
      link.click();
      return true;
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  }

  async function printDocument(msg) {
    const section = document.getElementById('print');
    if (!section?.hasChildNodes()) throw Error('暂无可打印的内容。');
    const previous = document.title;
    const { name, type } = safeName(msg.name);
    if (type !== 'application/pdf') throw Error('请选择 PDF 格式。');
    await document.fonts?.ready;
    await Promise.all(Array.from(section.querySelectorAll('img'), (img) => img.decode()));
    try {
      document.title = name.slice(0, -4);
      window.print();
      // A browser cannot report whether the user saved, printed, or cancelled.
      return false;
    } finally {
      document.title = previous;
    }
  }

  function choose(accept) {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.hidden = true;
      const finish = () => {
        window.removeEventListener('focus', refocus);
        input.remove();
        resolve(input.files[0] || null);
      };
      const refocus = () => setTimeout(finish, 600);
      input.onchange = input.oncancel = finish;
      if (!('oncancel' in HTMLInputElement.prototype)) {
        window.addEventListener('focus', refocus, { once: true });
      }
      document.body.append(input);
      try {
        input.click();
      } catch (error) {
        window.removeEventListener('focus', refocus);
        input.remove();
        reject(error);
      }
    });
  }

  function textFile(data) {
    const encoding = data[0] === 255 && data[1] === 254 ? 'utf-16le' :
      data[0] === 254 && data[1] === 255 ? 'utf-16be' : 'utf-8';
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(data);
    } catch {
      return new TextDecoder('gb18030').decode(data);
    }
  }

  class Table {
    rows = [];
    columns = 0;
    size = 0;

    add(row) {
      if (row.length > maxColumns) throw Error(full);
      if (!row.some(Boolean)) return;
      if (this.rows.length >= maxRows) throw Error(full);
      this.columns = Math.max(this.columns, row.length);
      for (const value of row) this.size += value.length;
      if (this.size + 3 * this.columns * (this.rows.length + 1) > maxSize) throw Error(large);
      this.rows.push(row);
    }

    result(name) {
      if (this.rows.length < 2) throw Error('首张表需包含表头及至少一行数据。');
      for (const row of this.rows) while (row.length < this.columns) row.push('');
      return { name, rows: this.rows };
    }
  }

  function separator(text) {
    const counts = { ',': 0, '\t': 0, ';': 0 };
    let quoted = false;
    for (const c of text) {
      if (c === '"') quoted = !quoted;
      if (quoted) continue;
      if (Object.hasOwn(counts, c)) counts[c]++;
      if ((c === '\n' || c === '\r') && Object.values(counts).some(Boolean)) break;
    }
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  }

  function delimited(data, table, tsv) {
    const text = textFile(data);
    if (text.includes('\0')) throw Error('请选择 CSV、TSV 或 XLSX 文件。');
    const delimiter = tsv ? '\t' : separator(text);
    let start = 0, quoted = false, row = [];
    for (let i = 0; i <= text.length; i++) {
      const ch = text[i];
      if (i - start > maxSize) throw Error(large);
      if (ch === '"') {
        if (quoted && text[i + 1] === '"') i++;
        else if (quoted || i === start) quoted = !quoted;
      } else if (!quoted && (ch === delimiter || ch === '\r' || ch === '\n' || i === text.length)) {
        let value = text.slice(start, i).trim();
        if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1).replace(/""/g, '"').trim();
        row.push(value);
        if (row.length > maxColumns) throw Error(full);
        if (ch !== delimiter) {
          table.add(row);
          row = [];
          if (ch === '\r' && text[i + 1] === '\n') i++;
        }
        start = i + 1;
      }
    }
    if (quoted) throw Error('表格引号不完整，请检查原文件。');
  }

  const elements = (parent, name) => parent.getElementsByTagNameNS('*', name);
  const first = (parent, name) => elements(parent, name)[0];

  // Use a shared inflated-byte budget for the few package parts needed here.
  // Stop reading on overflow instead of trusting the archive's declared lengths.
  function xmlReader(zip) {
    let remaining = 48 * MB;
    return async (name, optional = false) => {
      const entry = zip.file(name);
      if (!entry && optional) return null;
      if (!entry || (entry.unsafeOriginalName && entry.unsafeOriginalName !== name)) throw Error(invalid);
      const decoder = new TextDecoder('utf-8', { fatal: true });
      const chunks = [];
      await new Promise((resolve, reject) => {
        const stream = entry.internalStream('uint8array');
        stream.on('error', reject).on('end', resolve).on('data', (bytes) => {
          try {
            remaining -= bytes.length;
            if (remaining < 0) throw Error(large);
            chunks.push(decoder.decode(bytes, { stream: true }));
          } catch (err) {
            stream.pause();
            reject(err);
          }
        });
        stream.resume();
      });
      const xml = chunks.join('') + decoder.decode();
      if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error(invalid);
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      if (first(doc, 'parsererror')) throw Error(invalid);
      return doc;
    };
  }

  function strings(doc) {
    const items = [];
    let size = 0;
    if (doc) for (const entry of elements(doc, 'si')) {
      const text = richText(entry);
      size += text.length + 3;
      if (size > maxSize || items.length >= 250000) throw Error(large);
      items.push(text);
    }
    return items;
  }

  function richText(node) {
    let text = '';
    for (const part of elements(node, 't')) {
      if (part.parentNode.localName === 'rPh') continue;
      text += part.textContent;
      if (text.length > 65536) throw Error(large);
    }
    return text.trim();
  }

  function dateStyles(doc) {
    const styles = new Set();
    if (!doc) return styles;
    const formats = new Set();
    for (const item of elements(doc, 'numFmt')) {
      const format = (item.getAttribute('formatCode') || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
      if (/[yd]/i.test(format)) formats.add(Number(item.getAttribute('numFmtId')));
    }
    const xfs = first(doc, 'cellXfs');
    if (xfs) {
      let index = 0;
      for (const item of elements(xfs, 'xf')) {
        const n = Number(item.getAttribute('numFmtId'));
        if ((n >= 14 && n <= 22) || (n >= 27 && n <= 36) || (n >= 45 && n <= 47) ||
            (n >= 50 && n <= 58) || formats.has(n)) styles.add(index);
        if (++index > 65536) throw Error(large);
      }
    }
    return styles;
  }

  function cellValue(cell, shared, dates, date1904) {
    const type = cell.getAttribute('t');
    if (type === 'inlineStr') return richText(cell);
    // Use only the saved result of a formula. Never evaluate spreadsheet expressions.
    const value = first(cell, 'v')?.textContent.trim() || '';
    if (!value) return '';
    if (type === 's') {
      if (!/^\d+$/.test(value) || !Object.hasOwn(shared, Number(value))) throw Error(invalid);
      return shared[Number(value)];
    }
    if (type === 'b') return value === '1' || value === 'true' ? 'True' : 'False';
    if (type === 'd') return value.slice(0, 10);
    if ((!type || type === 'n') && dates.has(Number(cell.getAttribute('s')))) {
      const days = Math.floor(Number(value));
      if (days >= 0 && days <= 2958465) {
        const base = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, days > 59 ? 30 : 31);
        return new Date(base + days * 86400000).toISOString().slice(0, 10);
      }
    }
    return value;
  }

  async function workbook(data, table) {
    if (!window.JSZip) await window.nurseWeb.archive();
    const zip = await window.JSZip.loadAsync(data);
    if (Object.keys(zip.files).length > 4096) throw Error(invalid);
    const xml = xmlReader(zip);
    const book = await xml('xl/workbook.xml');
    const date1904 = /^(1|true)$/i.test(first(book, 'workbookPr')?.getAttribute('date1904'));
    const sheet = first(book, 'sheet');
    const id = Array.from(sheet.attributes).find((a) => a.localName === 'id')?.value;
    const rels = await xml('xl/_rels/workbook.xml.rels');
    const relation = Array.from(elements(rels, 'Relationship')).find((r) => r.getAttribute('Id') === id);
    if (!id || !relation?.getAttribute('Type')?.endsWith('/worksheet') ||
        /^external$/i.test(relation.getAttribute('TargetMode'))) throw Error(invalid);
    const target = relation.getAttribute('Target');
    if (!target || /[:\\?#]/.test(target) || target.startsWith('//')) throw Error(invalid);
    // Resolve archive-local paths only; this URL is never requested.
    const path = new URL(target, 'https://workbook.invalid/xl/workbook.xml').pathname;
    if (!path.startsWith('/xl/')) throw Error(invalid);
    const shared = strings(await xml('xl/sharedStrings.xml', true));
    const dates = dateStyles(await xml('xl/styles.xml', true));
    const dataNode = first(await xml(path.slice(1)), 'sheetData');
    for (const record of elements(dataNode, 'row')) {
      const row = [];
      for (const cell of elements(record, 'c')) {
        const ref = cell.getAttribute('r');
        if (ref) {
          const letters = /^([A-Z]+)\d+$/.exec(ref)?.[1];
          if (!letters) throw Error(invalid);
          let index = 0;
          for (const letter of letters) {
            index = index * 26 + letter.charCodeAt(0) - 64;
            if (index > maxColumns) throw Error(full);
          }
          if (index <= row.length) throw Error(invalid);
          while (row.length < index - 1) row.push('');
        }
        if (row.length >= maxColumns) throw Error(full);
        row.push(cellValue(cell, shared, dates, date1904));
      }
      table.add(row);
    }
  }

  async function readSheet(file, data) {
    const table = new Table();
    if (/\.xls$/i.test(file.name) || (data[0] === 208 && data[1] === 207)) throw Error(legacy);
    if (/\.xlsx$/i.test(file.name) || (data[0] === 80 && data[1] === 75 && data[2] === 3)) {
      try {
        await workbook(data, table);
      } catch (err) {
        if (err.message === large || err.message === full) throw err;
        throw Error(invalid);
      }
    } else delimited(data, table, /\.tsv$/i.test(file.name));
    return table.result(file.name);
  }

  function checkImage(width, height, mini) {
    if (mini && Math.max(width, height) > 2400) throw Error('图片尺寸不能超过 2400 像素。');
    if (!width || !height || width * height > 40000000) throw Error('照片尺寸过大，请缩小后重试。');
  }

  function inspectImage(bytes, mini) {
    // Check raster dimensions before requesting a potentially large decoded bitmap.
    const view = new DataView(bytes.buffer);
    if (bytes.length > 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a &&
        view.getUint32(12) === 0x49484452) {
      checkImage(view.getUint32(16), view.getUint32(20), mini);
      return 'image/png';
    }
    if (bytes[0] === 255 && bytes[1] === 216) {
      let i = 2;
      while (i + 8 < bytes.length && bytes[i] === 255) {
        while (bytes[i] === 255) i++;
        const marker = bytes[i++];
        if (i + 7 >= bytes.length || marker === 218 || marker === 217) break;
        const length = view.getUint16(i);
        if (length < 2 || i + length > bytes.length) break;
        if (marker >= 192 && marker <= 207 && ![196, 200, 204].includes(marker)) {
          checkImage(view.getUint16(i + 5), view.getUint16(i + 3), mini);
          return 'image/jpeg';
        }
        i += length;
      }
    }
    throw Error('请选择有效的 PNG 或 JPEG 图片。');
  }

  async function photo(bytes, mini) {
    const type = inspectImage(bytes, mini);
    const src = URL.createObjectURL(new Blob([bytes], { type }));
    const image = new Image();
    try {
      image.src = src;
      await image.decode();
      const { naturalWidth: width, naturalHeight: height } = image;
      checkImage(width, height, mini);
      const scale = mini ? 1 : Math.min(1, 1920 / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(width * scale));
      canvas.height = Math.max(1, Math.floor(height * scale));
      const context = canvas.getContext('2d');
      if (!mini) {
        context.fillStyle = 'white';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.imageSmoothingQuality = 'high';
      }
      // A fresh canvas keeps orientation but removes EXIF, including location.
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL(mini ? 'image/png' : 'image/jpeg', 0.88);
      if (result === 'data:,') throw Error('图片保存失败，请缩小照片后重试。');
      return result;
    } finally {
      URL.revokeObjectURL(src);
    }
  }

  window.nurseFiles = async (op, msg = {}) => {
    if (op === 'open') return openSource(msg.url);
    if (op === 'export') return download(msg);
    if (op === 'pdf') return printDocument(msg);
    if (!Object.hasOwn(inputs, op)) throw Error('不支持此文件操作。');
    const [accept, limit, error] = inputs[op];
    const file = await choose(accept);
    if (!file) return null;
    if (file.size > limit * MB) throw Error(error);
    const suffix = file.name.match(/\.[^.]+$/)?.[0].toLowerCase();
    if (op === 'sheet' && suffix === '.xls') throw Error(legacy);
    if (!accept.split(',').includes(suffix)) throw Error('请选择支持的文件格式。');
    const data = new Uint8Array(await file.arrayBuffer());
    if (op === 'sheet') return readSheet(file, data);
    if (op === 'bibliography') return textFile(data);
    return photo(data, op === 'mini');
  };
})();
