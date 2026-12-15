// Use actual pictures, editable tables, charts, lines and internal links in the exported document.
const deckImageCache = new Map();
async function deckImageData(o) {
  const key = [o.src, o.w, o.h].join(':');
  if (deckImageCache.has(key)) return deckImageCache.get(key);
  const img = new Image();
  img.src = o.src;
  await img.decode();
  const scale = Math.max(o.w / img.naturalWidth, o.h / img.naturalHeight);
  const w = o.w / scale,
    h = o.h / scale,
    canvas = document.createElement('canvas');
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
  const data = canvas.toDataURL('image/jpeg', 0.95);
  if (o.id !== 'personal') deckImageCache.set(key, data);
  return data;
}
function pointSize(px) {
  return Math.floor(px * 1.46) / 2;
}
function deckTable(slide, o, pos) {
  const none = { type: 'none', pt: 0, color: o.white },
    border = { type: 'solid', pt: 0.75, color: o.rule };
  const rows = o.rows.map((r, i) =>
    r.map((text, j) => ({
      text,
      options: {
        color: i === 0 ? o.white : j === 0 ? o.dark : o.ink,
        bold: i === 0 || j === 0,
        fill: { color: i === 0 ? o.dark : i % 2 === 0 ? o.light : o.white },
        border: [none, none, border, none],
      },
    })),
  );
  slide.addTable(rows, {
    ...pos,
    colW: o.widths.map((w) => w / 96),
    rowH: o.h / rows.length / 96,
    autoPage: false,
    fontFace: 'Microsoft YaHei',
    fontSize: pointSize(o.size),
    align: 'center',
    valign: 'middle',
    margin: [0.02, 0.06, 0.02, 0.06],
    paraSpaceAfter: 0,
    paraSpaceBefore: 0,
    objectName: '对照表',
  });
}
async function paintPpt(deck, slide, items) {
  for (const [i, o] of items.entries()) {
    const pos = { x: o.x / 96, y: o.y / 96, w: o.w / 96, h: o.h / 96 };
    if (o.type === 'image')
      slide.addImage({ ...pos, data: await deckImageData(o), objectName: 'NS-' + i, altText: '场景示意照片' });
    else if (o.type === 'chart') paintDeckChart(deck, slide, o, pos);
    else if (o.type === 'table') deckTable(slide, o, pos);
    else if (o.type === 'text')
      slide.addText(o.value, {
        ...pos,
        color: o.color,
        fontSize: pointSize(o.size),
        fontFace: o.serif ? 'SimSun' : 'Microsoft YaHei',
        bold: o.bold,
        italic: !!o.italic,
        align: o.align,
        valign: 'middle',
        margin: 0,
        fit: 'shrink',
        paraSpaceBefore: 0,
        paraSpaceAfter: 0,
        objectName: o.role || '正文 ' + i,
      });
    else if (o.type === 'line')
      slide.addShape(deck.ShapeType.line, {
        ...pos,
        flipV: o.flip,
        line: { width: o.width * 0.75, color: o.color },
      });
    else if (o.type === 'jump')
      slide.addShape(deck.ShapeType.rect, {
        ...pos,
        objectName: '跳转至第 ' + o.to + ' 页',
        fill: { color: 'FFFFFF', transparency: 100 },
        line: { transparency: 100 },
        hyperlink: { slide: o.to },
      });
    else
      slide.addShape(o.type === 'ellipse' ? deck.ShapeType.ellipse : deck.ShapeType.rect, {
        ...pos,
        objectName: 'NS-' + i,
        fill: { color: o.color || 'FFFFFF' },
        line: { transparency: 100 },
      });
  }
}
// The JS library has no gradient or Bézier fill API. Replace only our named shapes,
// keeping the slide relationships and all other PowerPoint objects untouched.
function deckGradient(o) {
  const gs = o.stops
    .map(
      ([offset, color, alpha]) =>
        '<a:gs pos="' +
        offset * 1000 +
        '"><a:srgbClr val="' +
        color +
        '"><a:alpha val="' +
        alpha * 1000 +
        '"/></a:srgbClr></a:gs>',
    )
    .join('');
  return (
    '<a:gradFill rotWithShape="1"><a:gsLst>' +
    gs +
    '</a:gsLst><a:lin ang="' +
    o.angle * 60000 +
    '" scaled="0"/></a:gradFill>'
  );
}
function deckWave(o) {
  const pt = (x, y) => '<a:pt x="' + x + '" y="' + y + '"/>',
    [x, y, a, b, c, d, e, f] = waveCoordinates(o);
  return (
    '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst><a:path w="' +
    o.w +
    '" h="' +
    o.h +
    '" stroke="0"><a:moveTo>' +
    pt(x, y) +
    '</a:moveTo><a:cubicBezTo>' +
    pt(a, b) +
    pt(c, d) +
    pt(e, f) +
    '</a:cubicBezTo><a:lnTo>' +
    pt(o.w, o.h) +
    '</a:lnTo><a:lnTo>' +
    pt(0, o.h) +
    '</a:lnTo><a:close/></a:path></a:pathLst></a:custGeom>'
  );
}
// Crop native pictures and editable fills to the same polygon used in the preview.
function studioGeometry(o) {
  if (o.cut === 'round') return '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>';
  const commands = studioFrames[o.cut]
    .map(([x, y], i) => {
      const tag = i ? 'lnTo' : 'moveTo';
      return '<a:' + tag + '><a:pt x="' + x + '" y="' + y + '"/></a:' + tag + '>';
    })
    .join('');
  return (
    '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst><a:path w="100" h="100" stroke="0">' +
    commands +
    '<a:close/></a:path></a:pathLst></a:custGeom>'
  );
}
async function finalizeDeckLayout(zip, scenes) {
  // PowerPoint needs distinct theme parts for the slide and notes masters.
  const types = '[Content_Types].xml',
    notes = 'ppt/notesMasters/_rels/notesMaster1.xml.rels';
  if (!zip.file('ppt/theme/theme2.xml') && zip.file(notes)) {
    zip.file('ppt/theme/theme2.xml', await zip.file('ppt/theme/theme1.xml').async('string'));
    zip.file(
      types,
      (await zip.file(types).async('string')).replace(
        '</Types>',
        '<Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>',
      ),
    );
    zip.file(notes, (await zip.file(notes).async('string')).replace('theme1.xml', 'theme2.xml'));
  }
  for (const [i, items] of scenes.entries()) {
    const name = 'ppt/slides/slide' + (i + 1) + '.xml',
      xml = await zip.file(name).async('string');
    zip.file(
      name,
      xml.replace(/<p:(sp|pic)>.*?<\/p:\1>/gs, (s) => {
        const id = s.match(/<p:cNvPr[^>]*\bname="NS-(\d+)"/)?.[1];
        const o = items[id];
        if (o?.cut) s = s.replace(/<a:prstGeom\b[^>]*(?:\/>|>.*?<\/a:prstGeom>)/s, () => studioGeometry(o));
        if (o?.type === 'gradient') return s.replace(/<a:solidFill>.*?<\/a:solidFill>/s, deckGradient(o));
        if (o?.type === 'wave') return s.replace(/<a:prstGeom\b.*?<\/a:prstGeom>/s, deckWave(o));
        return s;
      }),
    );
  }
}
