// A single 1280 × 720 scene drives gallery covers, editable slides and PowerPoint.
const photos = [0, 1, 2, 9, 7, 11, 8, 10, 4, 6, 3, 5];
const seriesTitles = [
  'NURSING ROUNDS',
  'CASE REVIEW',
  'RESEARCH PROPOSAL',
  'THESIS DEFENSE',
  'JOURNAL CLUB',
  'QUALITY CIRCLE',
  'HEALTH EDUCATION',
  'CLINICAL TEACHING',
  'CAREER REVIEW',
  'SPECIALTY TRAINING',
  'QUALITY & SAFETY',
  'TEAM REPORT',
];
const pictureCache = new Map();
const pictureFile = (n) => (n < 6 ? 'clinical.png' : 'editorial.png');
function slideImage(id, round) {
  const key = id + '-' + round;
  if (!pictureCache.has(key))
    pictureCache.set(
      key,
      (async () => {
        const img = new Image();
        img.src = pictureFile(id);
        await img.decode();
        let tile = img.width / 3;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = tile;
        const ctx = canvas.getContext('2d');
        if (round) {
          ctx.beginPath();
          ctx.arc(tile / 2, tile / 2, tile / 2, 0, 2 * Math.PI);
          ctx.clip();
        }
        ctx.drawImage(
          img,
          (id % 3) * tile + 2,
          Math.floor((id % 6) / 3) * tile + 2,
          tile - 4,
          tile - 4,
          0,
          0,
          tile,
          tile,
        );
        return canvas.toDataURL(round ? 'image/png' : 'image/jpeg', 0.94);
      })(),
    );
  return pictureCache.get(key);
}
const sequenceNumber = (n) => String(n).padStart(2, '0');
function slideScene(slide, idx, total, design) {
  const { theme = 0, layout = 0, variant = 0 } = design,
    category = deckSeries[layout][0],
    photo = design.photo ?? photos[layout],
    a = [];
  const [dark, accent, light] = palettes[theme],
    white = 'FFFFFF',
    ink = '1C3345',
    muted = '536D7B',
    mode = (layout + variant) % 6;
  function shape(type, x, y, w, h, color) {
    a.push({ type, x, y, w, h, color });
  }
  const box = (...coords) => shape('rect', ...coords),
    disc = (x, y, d, c) => shape('ellipse', x, y, d, d, c);
  const pic = (id, x, y, size, round = false) =>
    a.push({ type: 'image', id, x, y, w: size, h: size, round });
  const tx = (content, x, y, w, h, size, color = dark, bold = false, align = 'left') => {
    const value = String(content || '');
    if (!value) return;
    const lines = value.split('\n');
    let chars = (s) => Array.from(s).reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.56), 0);
    while (
      size > 11 &&
      lines.reduce((n, s) => n + Math.max(1, Math.ceil((chars(s) * size) / (w * 0.95))), 0) * size * 1.39 >
        h
    )
      size--;
    a.push({ type: 'text', value, x, y, w, h, size, color, bold, align });
  };
  const plus = (x, y, d, c) => {
    box(x, y + d * 0.35, d, d * 0.3, c);
    box(x + d * 0.35, y, d * 0.3, d, c);
  };
  const kicker = seriesTitles[layout];
  let short = slide.b.split('\n').filter((v) => v.trim());
  box(0, 0, 1280, 720, light);
  if (idx === 0) {
    let bg = [1, 3, 5].includes(mode) ? dark : light,
      fg = bg === light ? dark : white;
    box(0, 0, 1280, 720, bg);
    let x = 76,
      w = 610;
    if (mode === 0) {
      box(720, 0, 560, 720, accent);
      disc(622, 56, 606, white);
      pic(photo, 635, 69, 580, true);
      disc(682, 490, 125, dark);
      plus(710, 518, 69, white);
      w = 525;
    }
    if (mode === 1) {
      pic(photo, 560, 0, 720);
      box(0, 0, 642, 720, dark);
      box(634, 95, 16, 530, accent);
      box(592, 534, 98, 98, accent);
      plus(613, 555, 56, white);
      w = 513;
    }
    if (mode === 2) {
      box(0, 0, 1280, 20, accent);
      box(0, 670, 1280, 50, dark);
      box(682, 90, 501, 501, accent);
      pic(photo, 710, 61, 501);
      box(683, 490, 258, 72, dark);
      tx(category, 698, 501, 228, 50, 26, white, true, 'center');
      w = 568;
    }
    if (mode === 3) {
      disc(674, 40, 606, accent);
      pic(photo, 702, 68, 550, true);
      disc(663, 460, 158, white);
      pic((photo + 3) % 6, 672, 469, 140, true);
      w = 574;
    }
    if (mode === 4) {
      box(0, 0, 550, 720, dark);
      pic(photo, 46, 66, 490);
      box(46, 556, 490, 93, accent);
      tx(kicker, 73, 572, 446, 57, 24, white, true);
      x = 610;
      w = 610;
    }
    if (mode === 5) {
      box(720, 0, 560, 720, accent);
      pic(photo, 641, 71, 570);
      box(616, 47, 112, 13, white);
      box(616, 47, 13, 112, white);
      box(1125, 648, 107, 13, white);
      box(1219, 553, 13, 108, white);
      w = 514;
    }
    plus(x, 77, 36, fg);
    tx('N U R S E S E E D    /    ' + category, x + 50, 68, w - 48, 54, 21, fg, true);
    tx(slide.t, x, 173, w, 186, 60, fg, true);
    box(x, 378, 76, 7, accent);
    tx(kicker, x, 399, w, 42, 22, fg, true);
    tx(slide.b, x, 452, w, 148, 25, fg);
    tx('护研智核   ·   AI 辅助创作   /   请人工复核', x, mode === 2 ? 610 : 642, w, 36, 15, fg);
    return a;
  }
  const heading = () => {
    box(0, 0, 1280, 12, accent);
    plus(70, 60, 38, accent);
    tx(slide.t, 131, 30, 906, 99, 43, dark, true);
    tx(sequenceNumber(idx + 1), 1080, 38, 120, 76, 39, accent, true, 'right');
    box(72, 137, 1136, 2, 'D9E6E8');
  };
  const footer = () => {
    box(72, 646, 1136, 2, 'D9E6E8');
    tx('NURSESEED     /     ' + kicker, 72, 659, 490, 34, 16, muted, true);
    tx(marking, 595, 659, 610, 34, 16, muted, false, 'right');
  };
  heading();
  footer();
  let lines = short.length ? short : ['请补充本页内容'];
  const extended = lines.length > 4 || slide.b.length > 150 || lines.some((s) => s.length > 63);
  if (extended) {
    box(72, 170, 1136, 443, white);
    box(72, 170, 9, 443, accent);
    tx(slide.b, 110, 191, 1048, 400, 27, ink);
    return a;
  }
  let count = lines.length,
    side = (idx + variant) % 2,
    style = idx === total - 1 ? 6 : (idx - 1) % 6;
  const visual = idx === 1 || style === 6 ? photo : [3, 4, 5, 7, 10, 11][(idx + layout) % 6];
  if (count === 1 && style !== 6) style = 0;
  if (style === 0 || style === 6) {
    let px = side ? 72 : 764,
      lx = side ? 563 : 72;
    box(px + 13, 186, 425, 425, accent);
    pic(visual, px, 172, 425);
    let bh = 432 / count;
    lines.forEach((s, i) => {
      let y = 173 + bh * i;
      box(lx, y, 633, bh - 12, white);
      disc(lx + 21, y + (bh - 63) / 2, 51, dark);
      tx(sequenceNumber(i + 1), lx + 21, y + (bh - 63) / 2, 51, 51, 20, white, true, 'center');
      tx(s, lx + 94, y + 8, 513, bh - 28, 26, ink, i === 0);
    });
  } else if (style === 1) {
    let w = 1136 / count;
    box(72 + w / 2, 315, 1136 - w, 5, accent);
    lines.forEach((s, i) => {
      let cx = 72 + w * (i + 0.5);
      disc(cx - 62, 255, 124, light);
      disc(cx - 47, 270, 94, i % 2 ? accent : dark);
      tx(sequenceNumber(i + 1), cx - 47, 270, 94, 94, 32, white, true, 'center');
      tx(
        (layout <= 1 ? ['起点', '过程', '复核', '随访'] : ['第一项', '第二项', '第三项', '第四项'])[i],
        cx - 90,
        173,
        180,
        60,
        27,
        dark,
        true,
        'center',
      );
      box(cx - w / 2 + 10, 394, w - 20, 194, white);
      tx(s, cx - w / 2 + 30, 407, w - 60, 161, 25, ink, false, 'center');
    });
  } else if (style === 2) {
    let w = 1156 / count;
    lines.forEach((s, i) => {
      let x = 72 + w * i;
      box(x, 180, w - 20, 414, white);
      box(x, 180, w - 20, 10, i % 2 ? dark : accent);
      pic([3, 7, 11, 4][i], x + w / 2 - 81, 212, 142, true);
      tx('0' + (i + 1), x + 20, 201, 70, 38, 20, accent, true);
      tx(s, x + 20, 366, w - 60, 203, 26, ink, true, 'center');
    });
  } else if (style === 3) {
    box(72, 181, 1136, 418, white);
    disc(112, 218, 337, dark);
    pic(visual, 129, 235, 303, true);
    let h = 380 / count;
    lines.forEach((s, i) => {
      let y = 196 + h * i;
      box(498, y + 9, 7, h - 19, i % 2 ? dark : accent);
      tx(s, 538, y, 625, h - 4, 27, ink, i === 0);
    });
  } else if (style === 4) {
    let metrics = lines.map((s) => s.match(/^(.{1,24})[|｜]\s*(\d+(?:\.\d+)?)\s*$/));
    let graph = metrics.every(Boolean) && Math.max(...metrics.map((m) => +m[2])) > 0;
    box(72, 174, 1136, 438, white);
    if (graph) {
      let max = Math.max(...metrics.map((m) => +m[2]));
      metrics.forEach((m, i) => {
        let y = 190 + (400 / count) * (i + 0.5);
        tx(m[1], 97, y - 44, 245, 88, 24, ink, true);
        box(355, y - 21, 683, 42, light);
        box(355, y - 21, Math.max(1, (683 * +m[2]) / max), 42, i % 2 ? accent : dark);
        tx(m[2], 1060, y - 35, 130, 70, 25, dark, true);
      });
    } else {
      let h = 404 / count;
      lines.forEach((s, i) => {
        let y = 192 + h * i;
        box(95, y, 180, h - 10, i % 2 ? accent : dark);
        tx('0' + (i + 1), 95, y, 180, h - 10, 32, white, true, 'center');
        box(275, y, 905, h - 10, light);
        tx(s, 308, y + 4, 833, h - 18, 25, ink);
      });
    }
  } else {
    let w = 1158 / count;
    lines.forEach((s, i) => {
      let x = 72 + i * w;
      box(x, 217, w - 22, 341, i === 1 ? dark : white);
      disc(x + w / 2 - 56, 173, 90, i === 1 ? accent : dark);
      tx(sequenceNumber(i + 1), x + w / 2 - 56, 173, 90, 90, 32, white, true, 'center');
      tx(s, x + 26, 274, w - 74, 253, 27, i === 1 ? white : dark, true, 'center');
      if (i < count - 1) tx('›', x + w - 42, 300, 61, 121, 58, accent, true, 'center');
    });
  }
  return a;
}
function slideHtml(slide, index, total, design) {
  return `<div class="scene">${slideScene(slide, index, total, design)
    .map((o) => {
      let pos = `left:${o.x / 12.8}%;top:${o.y / 7.2}%;width:${o.w / 12.8}%;height:${o.h / 7.2}%;`;
      if (o.type === 'image')
        return `<span style="${pos}background:url(${pictureFile(o.id)}) ${(o.id % 3) * 50}% ${o.id % 6 < 3 ? 0 : 100}% / 302.4% 201.6%;border-radius:${o.round ? '50%' : '0'}"></span>`;
      if (o.type === 'text')
        return `<span style="${pos}font-size:${o.size / 12.8}cqw;font-weight:${o.bold ? 700 : 400};color:#${o.color};text-align:${o.align}">${esc(o.value)}</span>`;
      return `<span style="${pos}background:#${o.color};${o.type === 'ellipse' ? 'border-radius:50%' : ''}"></span>`;
    })
    .join('')}</div>`;
}
async function paintPpt(deck, slide, items) {
  for (const o of items) {
    let pos = { x: o.x / 96, y: o.y / 96, w: o.w / 96, h: o.h / 96 };
    if (o.type === 'image')
      slide.addImage({ ...pos, data: await slideImage(o.id, o.round), altText: '原创医护主题配图' });
    else if (o.type === 'text')
      slide.addText(o.value, {
        ...pos,
        color: o.color,
        fontSize: o.size * 0.72,
        fontFace: 'Microsoft YaHei',
        bold: o.bold,
        align: o.align,
        valign: 'middle',
        margin: 0,
        fit: 'shrink',
        paraSpaceBefore: 0,
        paraSpaceAfter: 0,
      });
    else
      slide.addShape(deck.ShapeType[o.type], {
        ...pos,
        fill: { color: o.color },
        line: { transparency: 100 },
      });
  }
}
function editorPreview() {
  let s = { t: val('st'), b: val('sb') };
  $('liveDeck').innerHTML = slideHtml(s, slideNo, p.slides.length, p);
}
function deckDesign(t) {
  let variant = topicOrder(t);
  return {
    theme: t.theme,
    variant,
    layout: t.series,
    photo:
      variant % 3 === 0
        ? photos[t.series]
        : variant % 3 === 1
          ? [1, 0, 9, 2, 3, 4, 6, 7, 0, 10, 11, 4][t.series]
          : [4, 8, 3, 5, 2, 10, 1, 6, 5, 0, 4, 11][t.series],
  };
}
let templatePage = 0;
function slideBrowser(t) {
  let slides = makeDeck(t, t.name, false);
  const design = deckDesign(t);
  return `<div id="bigSlide">${slideHtml(slides[templatePage], templatePage, slides.length, design)}</div><div class="between previewControls">${btn('上一页', 'turnDeck', t.id + '|-1', 'chevron-left', 'chip')}<b>${templatePage + 1} / 8　${esc(slides[templatePage].t)}</b>${btn('下一页', 'turnDeck', t.id + '|1', 'chevron-right', 'chip')}</div><div class="film">${slides.map((s, i) => `<button ${act('turnDeck', t.id + '|=' + i)} class="${i === templatePage ? 'active' : ''}" title="${esc(s.t)}">${slideHtml(s, i, slides.length, design)}</button>`).join('')}</div>`;
}
actions.turnDeck = (arg) => {
  let [id, to] = arg.split('|');
  templatePage = to[0] === '=' ? +to.slice(1) : (templatePage + Number(to) + 8) % 8;
  $('slideBrowser').innerHTML = slideBrowser(findDeck(id));
  icons();
};
document.addEventListener('keydown', (e) => {
  if (!$('slideBrowser') || e.target.closest('input,textarea,select')) return;
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    let dir = e.key === 'ArrowLeft' ? 0 : 1;
    $('slideBrowser').querySelectorAll('.previewControls button')[dir].click();
  }
});
