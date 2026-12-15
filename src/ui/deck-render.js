// All preview and PPTX coordinates use the same 1280 × 720 design grid.
const seriesTitles = [
  'NURSING ROUNDS',
  'CASE REVIEW',
  'RESEARCH PROPOSAL',
  'THESIS DEFENSE',
  'JOURNAL CLUB',
  'QUALITY IMPROVEMENT',
  'HEALTH EDUCATION',
  'CLINICAL TEACHING',
  'CAREER REVIEW',
  'SPECIALTY TRAINING',
  'QUALITY & SAFETY',
  'TEAM REPORT',
];
const mediaByScene = [
  ['tower', 'ward', 'rounds', 'monitor', 'hospital', 'writing', 'family', 'assessment', 'scope', 'surgery'],
  ['rounds', 'newborn', 'family', 'monitor', 'surgery', 'assessment', 'heart', 'scope', 'ward', 'writing'],
  ['writing', 'team', 'library', 'rounds', 'scope', 'campus', 'family', 'monitor', 'lab', 'tower'],
  ['campus', 'library', 'writing', 'tower', 'rounds', 'surgery', 'team', 'scope', 'research', 'hospital'],
  ['library', 'rounds', 'writing', 'team', 'lab', 'campus', 'research', 'monitor', 'ward', 'scope'],
  ['hospital', 'team', 'lab', 'writing', 'rounds', 'hygiene', 'ward', 'monitor', 'family', 'scope'],
  ['family', 'ward', 'scope', 'heart', 'newborn', 'hygiene', 'rounds', 'library', 'writing', 'tower'],
  ['rounds', 'team', 'family', 'writing', 'library', 'ward', 'scope', 'lab', 'monitor', 'campus'],
  ['tower', 'hospital', 'team', 'rounds', 'scope', 'library', 'campus', 'aerial', 'writing', 'lab'],
  ['monitor', 'surgery', 'hospital', 'rounds', 'family', 'assessment', 'newborn', 'scope', 'ward', 'team'],
  ['hygiene', 'monitor', 'rounds', 'team', 'ward', 'lab', 'surgery', 'hospital', 'writing', 'family'],
  ['tower', 'hospital', 'team', 'rounds', 'library', 'lab', 'writing', 'scope', 'campus', 'ward'],
];
const defaultCover = ({ layout = 2, variant = 0 }) =>
  6 + (([0, 3, 1, 5, 4, 2, 4, 3, 0, 1, 5, 2][layout] + variant * 5) % 6);
function deckDesign(t) {
  const variant = topicOrder(t);
  return {
    theme: t.theme,
    variant,
    layout: t.series,
    coverMode: defaultCover({ layout: t.series, variant }),
    deckName: t.name,
  };
}
const sequenceNumber = (n) => String(n).padStart(2, '0');
const splitDeckRows = (body) =>
  body
    .split(/\r?\n/)
    .filter((s) => s.trim())
    .map((s) => s.split(/[|｜\t]/).map((v) => v.trim()));
function deckFits(kind, rows) {
  if (['cover', 'text', 'divider', 'closing', undefined].includes(kind)) return true;
  if (!rows.length || rows.some((r) => r.some((x) => !x || x.length > 56))) return false;
  const matrix = (a, b, n) => rows.length >= a && rows.length <= b && rows.every((r) => r.length === n);
  switch (kind) {
    case 'contents':
      return matrix(4, 4, 2);
    case 'spotlight':
      return rows.length === 4 && rows[0].length === 1 && rows.slice(1).every((r) => r.length === 2);
    case 'brief':
      return matrix(2, 5, 2);
    case 'compare':
      return matrix(3, 5, 2);
    case 'timeline':
      return matrix(3, 5, 2);
    case 'table':
      return (
        rows[0].length >= 2 &&
        rows[0].length <= 4 &&
        matrix(2, 6, rows[0].length) &&
        rows.every((r) => r.every((v) => v.length <= 20))
      );
    default:
      return validDeckFigure(kind, rows);
  }
}
function deckNav(design) {
  const slides = design.slides || [],
    toc = slides.findIndex((x) => x.kind === 'contents');
  if (toc < 0) return [];
  const rows = splitDeckRows(slides[toc].b);
  if (!deckFits('contents', rows)) return [];
  return rows.map(([name], i) => ({ name, to: slides.findIndex((x) => x.section === i) + 1 }));
}
function deckMedia(id, design) {
  return id === 'personal' ? design.coverPhoto : 'photo-' + id + '.jpg';
}
function slideScene(slide, idx, total, design) {
  const { theme = 0, layout = 2, variant = 0 } = design;
  const [dark, accent, light] = palettes[theme],
    extra = [
      'E59647',
      '0D8A9A',
      'D87B36',
      'DF9360',
      'E99237',
      '168C88',
      'CE8231',
      '32849B',
      'E7813D',
      'D68A45',
    ][theme];
  const white = 'FFFFFF',
    ink = '1E3448',
    muted = '516A7D',
    rule = 'D0DEE9',
    a = [],
    add = (o) => a.push(o);
  const category = design.layout == null ? '护理科研汇报' : deckSeries[layout][0],
    kicker = design.layout == null ? 'NURSING RESEARCH' : seriesTitles[layout],
    pool = mediaByScene[layout];
  const imageAt = (n) => {
    const selection = design.slides?.[0]?.example && examplePhotos[layout]?.[idx];
    return selection && n > 0 && !['cover', 'closing', 'contents'].includes(slide.kind)
      ? selection
      : pool[(variant + n) % pool.length];
  };
  const pagePhoto = Object.hasOwn(deckCredits, slide.photo) ? slide.photo : '';
  const bg = design.coverPhoto ? 'personal' : imageAt(0),
    toc = deckNav(design),
    topic = design.slides?.[0]?.t || design.deckName || design.topic || category;
  const box = (x, y, w, h, color, cut) => add({ type: 'rect', x, y, w, h, color, cut }),
    disc = (x, y, d, color) => add({ type: 'ellipse', x, y, w: d, h: d, color });
  const line = (x1, y1, x2, y2, width, color) =>
    add({
      type: 'line',
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      w: Math.abs(x2 - x1) || 0.01,
      h: Math.abs(y2 - y1) || 0.01,
      flip: (x2 - x1) * (y2 - y1) < 0,
      width,
      color,
    });
  let firstPicture = true;
  const pic = (id, x = 0, y = 0, w = 1280, h = 720, cut) => {
    if (firstPicture && pagePhoto && idx > 0) id = pagePhoto;
    firstPicture = false;
    add({ type: 'image', id, src: deckMedia(id, design), x, y, w, h, cut });
  };
  // Stops are (offset %, color, opacity %). They become editable gradient fills.
  const shade = (x, y, w, h, angle, stops, cut) => add({ type: 'gradient', x, y, w, h, angle, stops, cut });
  const wash = (c, opacity = 90) =>
    shade(0, 0, 1280, 720, 0, [
      [0, c, opacity],
      [100, c, opacity],
    ]);
  const wave = (y, h, color, bend) => add({ type: 'wave', x: 0, y, w: 1280, h, color, bend });
  const jump = (to, x, y, w, h) => {
    if (to > 0 && to <= total) add({ type: 'jump', to, x, y, w, h });
  };
  function tx(s, x, y, w, h, size, color = dark, bold = false, align = 'left', options = {}) {
    let value = String(s ?? '');
    if (!value) return;
    const lengths = value
      .split('\n')
      .map((v) => Array.from(v).reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.59), 0));
    while (
      size > 11 &&
      lengths.reduce((n, l) => n + Math.max(1, Math.ceil((l * size) / (w * 0.95))), 0) * size * 1.37 > h
    )
      size--;
    add({ type: 'text', value, x, y, w, h, size, color, bold, align, ...options });
  }
  const title = (x, y, w, h, size, color = dark, align = 'left', serif = false) =>
    tx(slide.t, x, y, w, h, size, color, true, align, { role: 'Title', serif });
  const center = (s, x, y, w, h, size, c = dark, bold = false, opts = {}) =>
    tx(s, x, y, w, h, size, c, bold, 'center', opts);
  const details = (x, y, w, c, align = 'left') => {
    const [by, ...other] = slide.b.split('\n');
    tx(by, x, y, w, 43, 24, c, true, align);
    tx(other.join('\n'), x, y + 47, w, 60, 21, c, false, align, { italic: true });
  };
  const mark = (c = muted, align = 'left') =>
    tx(studioAttribution(design), 65, 661, 1150, 35, 14, c, false, align);
  const mode = design.coverMode ?? defaultCover(design);
  const ribbon = () => {
    wave(597, 123, 'D4A252', 0);
    wave(603, 117, white, 0);
    wave(609, 111, dark, 0);
    wave(644, 76, accent, 1);
  };
  const cover = idx === 0;
  const rows = splitDeckRows(slide.b);
  const requested = slide.kind || (idx === 5 && validDeckFigure('chart', rows) ? 'chart' : 'text');
  const kind = deckFits(requested, rows) ? requested : 'text';
  const chapter = slide.section ?? 0;
  if (
    mode >= 6 &&
    studioOpening({
      idx,
      kind,
      mode,
      chapter,
      layout,
      design,
      slide,
      dark,
      accent,
      light,
      white,
      ink,
      muted,
      kicker,
      pic,
      box,
      tx,
      center,
      shade,
      wave,
      jump,
      imageAt,
      bg,
      toc,
      rows,
      disc,
      title,
      extra,
      details,
    })
  )
    return a;
  if (cover) {
    if (mode === 0) {
      pic(bg);
      shade(0, 0, 1280, 720, 90, [
        [0, 'C5E5FF', 93],
        [27, white, 99],
        [51, white, 94],
        [79, white, 4],
        [100, dark, 25],
      ]);
      box(66, 55, 7, 36, accent);
      tx(category, 87, 46, 530, 50, 25, dark, true);
      tx(kicker, 675, 46, 536, 50, 19, dark, true, 'right');
      title(60, 132, 1160, 134, 82, dark, 'center', true);
      shade(290, 281, 700, 4, 0, [
        [0, accent, 0],
        [50, accent, 100],
        [100, accent, 0],
      ]);
      center(slide.b.replace(/\n/g, '　　  '), 90, 296, 1100, 74, 25, ink, true);
      ribbon();
      mark(white);
    } else if (mode === 1) {
      pic(bg);
      shade(0, 0, 1280, 720, 0, [
        [0, dark, 100],
        [38, dark, 94],
        [65, dark, 45],
        [100, dark, 5],
      ]);
      tx(category, 78, 77, 700, 57, 29, white, true);
      tx(kicker, 79, 137, 700, 32, 18, white);
      title(72, 219, 815, 180, 75, white);
      box(80, 435, 110, 6, 'E8B557');
      details(80, 464, 730, white);
      mark(white);
    } else if (mode === 2) {
      box(0, 0, 1280, 720, 'F9FBFC');
      pic(bg, 680, 0, 600, 720);
      box(664, 0, 16, 720, dark);
      box(653, 0, 5, 720, 'C3A164');
      tx(category, 70, 68, 516, 66, 34, dark, true);
      tx(kicker, 72, 134, 527, 39, 19, muted, true);
      title(67, 212, 555, 199, 65, dark, 'left', true);
      box(70, 445, 515, 2, 'C3A164');
      details(72, 487, 525, ink);
      mark();
    } else if (mode === 3) {
      pic(bg);
      shade(0, 0, 1280, 720, 90, [
        [0, dark, 95],
        [51, dark, 79],
        [100, dark, 57],
      ]);
      center(kicker, 105, 84, 1070, 53, 23, 'F9E8BD', true);
      center(category, 92, 149, 1096, 66, 36, white, true);
      title(65, 232, 1150, 153, 86, 'FFE6A7', 'center', true);
      shade(220, 414, 840, 3, 0, [
        [0, white, 0],
        [49, 'FFE6A7', 100],
        [100, white, 0],
      ]);
      details(90, 449, 1100, white, 'center');
      mark(white, 'center');
    } else if (mode === 4) {
      box(0, 0, 1280, 720, dark);
      pic(bg, 0, 0, 648, 304);
      pic(imageAt(1), 656, 0, 308, 304);
      pic(imageAt(2), 972, 0, 308, 304);
      box(0, 304, 1280, 8, 'DDB163');
      tx(category + '    /    ' + kicker, 72, 348, 1080, 44, 22, white, true);
      title(68, 408, 1140, 116, 71, white);
      tx(slide.b.replace(/\n/g, '　　　 '), 75, 540, 1130, 78, 25, white);
      mark(white);
    } else {
      box(0, 0, 1280, 720, white);
      pic(bg, 0, 0, 591, 720);
      box(591, 0, 12, 720, accent);
      tx(category, 666, 76, 500, 56, 30, dark, true);
      tx(kicker, 667, 137, 500, 37, 19, muted, true);
      title(660, 210, 557, 196, 64, dark);
      box(665, 444, 79, 6, accent);
      details(667, 473, 544, ink);
      mark(muted, 'right');
    }
    return a;
  }
  function footer() {
    box(72, 642, 1136, 1.5, rule);
    tx(category, 72, 657, 295, 40, 18, dark, true);
    center(studioAttribution(design), 360, 654, 560, 46, 14, muted);
    tx(sequenceNumber(idx + 1) + '  /  ' + sequenceNumber(total), 978, 654, 228, 46, 17, dark, true, 'right');
    box(0, 711, 1280, 9, dark);
  }
  if (kind === 'divider') {
    pic(imageAt(1 + chapter));
    shade(0, 0, 1280, 720, 0, [
      [0, dark, 100],
      [52, dark, 91],
      [100, dark, 34],
    ]);
    tx('PART   ' + sequenceNumber(chapter + 1), 78, 113, 960, 73, 35, 'F9DD98', true);
    title(74, 211, 1126, 128, 83, white);
    box(80, 374, 100, 6, 'F1C86D');
    tx(slide.b, 80, 422, 1010, 116, 34, white);
    const to = design.slides?.findIndex((x) => x.kind === 'contents') ?? -1;
    if (to >= 0) {
      tx('返回目录', 1000, 649, 197, 45, 19, white, true, 'right');
      jump(to + 1, 999, 646, 201, 51);
    }
    mark(white);
    return a;
  }
  if (kind === 'closing') {
    pic(bg);
    shade(0, 0, 1280, 720, 90, [
      [0, light, 96],
      [44, white, 96],
      [95, white, 5],
    ]);
    title(80, 138, 1120, 147, 88, dark, 'center', true);
    center(slide.b, 110, 299, 1060, 85, 31, dark);
    ribbon();
    mark(white);
    return a;
  }
  if (kind === 'contents') {
    const mirror = mode % 2 === 1,
      offset = mirror ? 72 : 548;
    const col = mirror ? 822 : 0;
    pic(imageAt(1), col, 0, 458, 720);
    shade(col, 0, 458, 720, 90, [
      [0, dark, 22],
      [100, dark, 97],
    ]);
    tx('CONTENTS', col + 57, 399, 335, 65, 28, 'FAE1AC', true);
    title(col + 51, 461, 361, 110, 70, white, 'left', true);
    tx(studioAttribution(design), col + 55, 655, 379, 40, 14, white);
    rows.forEach(([name, desc], i) => {
      const top = 90 + 137 * i;
      tx(sequenceNumber(i + 1), offset, top, 95, 96, 48, accent, true);
      tx(name, offset + 104, top, 536, 49, 32, dark, true);
      tx(desc, offset + 104, top + 53, 544, 42, 21, muted);
      if (i < 3) box(offset, top + 115, 652, 1.5, rule);
      jump(toc[i]?.to, offset, top, 652, 107);
    });
    return a;
  }
  // Chapter tabs link to actual divider slides; page additions and long-text continuations recalculate the targets.
  if (mode >= 6)
    studioHeader({ mode, dark, accent, white, light, box, tx, title, center, toc, jump, slide, kicker });
  else {
    box(0, 0, 1280, 7, dark);
    tx(kicker, 72, 22, 448, 40, 17, dark, true);
    toc.forEach(({ name, to }, i) => {
      let x = 545 + i * 166,
        on = i === slide.section;
      box(x, 8, 161, 54, on ? dark : light);
      center(name, x + 4, 11, 153, 47, 19, on ? white : dark, on);
      jump(to, x, 8, 161, 54);
    });
    title(69, 69, 1138, 70, 42);
  }
  footer();
  if (
    mode >= 6 &&
    studioBody({
      kind,
      mode,
      chapter,
      dark,
      white,
      accent,
      light,
      ink,
      muted,
      rule,
      rows,
      pic,
      box,
      disc,
      tx,
      center,
      shade,
      imageAt,
      idx,
      variant,
    })
  )
    return a;
  if (['chart', 'fishbone', 'gantt'].includes(kind)) {
    drawDeckFigure(kind, rows, {
      chartStyle: slide.chartStyle || chartDefault(design),
      box,
      tx,
      disc,
      line,
      add,
      dark,
      accent,
      light,
      muted,
      ink,
      white,
      extra,
      topic,
    });
  } else if (kind === 'table') {
    const len = rows[0].length,
      weights = rows[0].map((_, j) => Math.max(5, ...rows.map((r) => Math.min(15, r[j].length))));
    const widths = weights.map((w) => 1136 * (0.45 / len + (0.55 * w) / weights.reduce((a, b) => a + b, 0)));
    const height = Math.min(109, 436 / rows.length);
    const size = Math.min(
      24,
      ...rows.flatMap((r) => r.map((s, i) => Math.floor((2 * (widths[i] - 34)) / Math.max(2, s.length)))),
    );
    add({
      type: 'table',
      x: 72,
      y: 164,
      w: 1136,
      h: height * rows.length,
      rows,
      widths,
      dark,
      ink,
      light,
      white,
      rule,
      size: Math.max(14, size),
    });
  } else if (kind === 'compare') {
    const warm = 'A44926';
    const count = rows.length - 1,
      h = 350 / count;
    rows[0].forEach((s, i) => {
      const x = 72 + 578 * i,
        c = i ? dark : warm;
      box(x, 164, 558, 75, c);
      center(s, x + 10, 164, 538, 75, 28, white, true);
      box(x, 239, 558, 350, i ? light : 'FFF5EC');
      rows.slice(1).forEach((r, j) => {
        const y = 239 + j * h;
        if (j) box(x + 23, y, 512, 1.5, i ? rule : 'ECD5C4');
        disc(x + 24, y + h / 2 - 5, 10, c);
        tx(r[i], x + 49, y + 4, 482, h - 8, 24, ink);
      });
    });
  } else if (kind === 'spotlight') {
    pic(imageAt(2), 72, 166, 433, 431);
    box(72, 594, 433, 8, accent);
    tx(rows[0][0], 557, 153, 649, 108, 32, dark, true);
    rows.slice(1).forEach(([head, desc], i) => {
      const y = 275 + i * 111;
      box(558, y, 647, 1, rule);
      tx(head, 558, y + 8, 623, 40, 24, dark, true);
      tx(desc, 558, y + 46, 641, 56, 21, ink);
    });
  } else if (kind === 'timeline') {
    const n = rows.length,
      step = 1120 / n;
    box(86, 376, 1108, 5, accent);
    rows.forEach(([head, desc], i) => {
      const cx = 80 + step * (i + 0.5),
        upper = i % 2 === 0,
        w = step * 1.47;
      const x = Math.max(72, Math.min(1208 - w, cx - w / 2));
      box(cx - 1, upper ? 310 : 376, 2, 71, accent);
      disc(cx - 30, 348, 60, dark);
      center(sequenceNumber(i + 1), cx - 29, 349, 58, 58, 23, white, true);
      center(head, x, upper ? 161 : 456, w, 53, 27, dark, true);
      center(desc, x, upper ? 215 : 510, w, 84, 22, ink);
    });
  } else if (kind === 'brief') {
    const w = +((idx + variant) % 2 === 0);
    const x = w ? 72 : 510,
      px = w ? 834 : 72;
    pic(imageAt(3), px, 160, 374, 449);
    const h = 449 / rows.length;
    rows.forEach(([label, desc], i) => {
      const y = 160 + h * i;
      if (i) box(x, y, 694, 1, rule);
      tx(label, x, y + 4, 170, h - 8, 25, dark, true);
      tx(desc, x + 186, y + 5, 509, h - 10, 23, ink);
    });
  } else {
    const lines = slide.b.split('\n').filter((s) => s.trim());
    if (lines.length >= 2 && lines.length <= 5 && lines.every((l) => l.length <= 58)) {
      pic(imageAt((idx % 3) + 1), 807, 166, 401, 437);
      const h = 434 / lines.length;
      lines.forEach((s, i) => {
        const y = 166 + i * h;
        if (i) box(72, y, 684, 1, rule);
        tx(s, 72, y + 5, 680, h - 10, 26, i === 0 ? dark : ink, i === 0);
      });
    } else tx(slide.b, 72, 163, 1136, 446, 28, ink);
  }
  return a;
}
function waveCoordinates(o) {
  return o.bend ? [0, 14, 405, 99, 850, 5, 1280, 42] : [0, 9, 440, 103, 947, 45, 1280, 1];
}
function slideHtml(slide, index, total, design) {
  return (
    '<div class="scene">' +
    slideScene(slide, index, total, design)
      .map((o) => {
        let pos =
            'left:' +
            o.x / 12.8 +
            '%;top:' +
            o.y / 7.2 +
            '%;width:' +
            o.w / 12.8 +
            '%;height:' +
            o.h / 7.2 +
            '%;',
          v = '';
        pos += studioClip(o.cut);
        if (o.type === 'image') return '<img alt="" style="' + pos + '" src="' + esc(o.src) + '">';
        if (o.type === 'gradient')
          pos +=
            'background:linear-gradient(' +
            (o.angle + 90) +
            'deg,' +
            o.stops
              .map(
                ([x, c, a]) =>
                  '#' +
                  c +
                  Math.round(a * 2.55)
                    .toString(16)
                    .padStart(2, '0') +
                  ' ' +
                  x +
                  '%',
              )
              .join(',') +
            ');';
        else if (o.type === 'text') {
          pos +=
            'font-size:' +
            o.size / 12.8 +
            'cqw;font-weight:' +
            (o.bold ? 700 : 400) +
            ';color:#' +
            o.color +
            ';text-align:' +
            o.align +
            ';' +
            (o.serif ? 'font-family:SimSun,serif;' : '') +
            (o.italic ? 'font-style:italic;' : '');
          v = esc(o.value);
        } else if (o.type === 'jump')
          return '<span class="slideJump" data-jump="' + o.to + '" style="' + pos + '"></span>';
        else if (o.type === 'line' && (o.h <= 0.01 || o.w <= 0.01)) {
          // Horizontal and vertical SVG viewports round down to zero on small previews.
          const dim = o.h <= 0.01 ? 'height' : 'width';
          pos +=
            dim +
            ':max(0.55px,' +
            o.width / 12.8 +
            'cqw);background:#' +
            o.color +
            ';transform:' +
            (o.h <= 0.01 ? 'translateY' : 'translateX') +
            '(-50%);';
        } else if (o.type === 'line') {
          v =
            '<svg viewBox="0 0 ' +
            o.w +
            ' ' +
            o.h +
            '" width="100%" height="100%" preserveAspectRatio="none" style="overflow:visible"><line x1="0" y1="' +
            (o.flip ? o.h : 0) +
            '" x2="' +
            o.w +
            '" y2="' +
            (o.flip ? 0 : o.h) +
            '" stroke-width="' +
            o.width +
            '" stroke="#' +
            o.color +
            '"/></svg>';
          pos += 'overflow:visible;';
        } else if (o.type === 'wave') {
          let [x, y, ...rest] = waveCoordinates(o);
          v =
            '<svg width="100%" height="100%" viewBox="0 0 ' +
            o.w +
            ' ' +
            o.h +
            '" preserveAspectRatio="none"><path d="M ' +
            x +
            ' ' +
            y +
            ' C ' +
            rest.join(' ') +
            ' V ' +
            o.h +
            ' H 0 Z" fill="#' +
            o.color +
            '"/></svg>';
        } else if (o.type === 'table') {
          pos +=
            'display:grid;grid-template-columns:' +
            o.widths.map((w) => (w / o.w) * 100 + '%').join(' ') +
            ';grid-template-rows:repeat(' +
            o.rows.length +
            ',1fr);font-size:' +
            o.size / 12.8 +
            'cqw;';
          v = o.rows
            .map((r, i) =>
              r
                .map(
                  (s, j) =>
                    '<span class="deckCell" style="background:#' +
                    (!i ? o.dark : i % 2 === 0 ? o.light : o.white) +
                    ';color:#' +
                    (!i ? o.white : j === 0 ? o.dark : o.ink) +
                    ';font-weight:' +
                    (!i || !j ? '700' : '400') +
                    '">' +
                    esc(s) +
                    '</span>',
                )
                .join(''),
            )
            .join('');
        } else if (o.type === 'chart') v = deckChartHtml(o);
        else pos += 'background:#' + o.color + ';' + (o.type === 'ellipse' ? 'border-radius:50%' : '');
        return '<span style="' + pos + '">' + v + '</span>';
      })
      .join('') +
    '</div>'
  );
}
function editorPreview() {
  const s = readSlide();
  $('liveDeck').innerHTML = slideHtml(s, slideNo, p.slides.length, p);
  $('deckHint').textContent = deckHelp(s);
}
let templatePage = 0;
function slideBrowser(t) {
  const slides = makeDeck(t, t.name, false),
    design = { ...deckDesign(t), slides },
    n = slides.length;
  const html = (i) => slideHtml(slides[i], i, n, design);
  return (
    '<div id="bigSlide" data-design="' +
    t.id +
    '">' +
    html(templatePage) +
    '</div><div class="between previewControls">' +
    btn('上一页', 'turnDeck', t.id + '|-1', 'chevron-left', 'chip') +
    '<b>' +
    (templatePage + 1) +
    ' / ' +
    n +
    '　' +
    esc(slides[templatePage].t) +
    '</b>' +
    btn('下一页', 'turnDeck', t.id + '|1', 'chevron-right', 'chip') +
    '</div><details class="pageCue"><summary>本页讲者备注</summary><p>' +
    esc(slides[templatePage].n) +
    '</p></details><div class="film">' +
    slides
      .map(
        (s, i) =>
          '<button ' +
          act('turnDeck', t.id + '|=' + i) +
          ' class="' +
          (i === templatePage ? 'active' : '') +
          '" title="' +
          esc(s.t) +
          '">' +
          html(i) +
          '</button>',
      )
      .join('') +
    '</div>'
  );
}
actions.turnDeck = (arg) => {
  const [id, to] = arg.split('|'),
    t = findDeck(id),
    n = makeDeck(t, t.name, false).length;
  templatePage = to[0] === '=' ? +to.slice(1) : (templatePage + Number(to) + n) % n;
  $('slideBrowser').innerHTML = slideBrowser(t);
  icons();
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('#bigSlide .slideJump, #liveDeck .slideJump');
  if (!el) return;
  const i = +el.dataset.jump - 1;
  if (el.closest('#bigSlide')) actions.turnDeck($('bigSlide').dataset.design + '|=' + i);
  else
    try {
      actions.slide(i);
    } catch (error) {
      toast(error.message);
    }
});
document.addEventListener('keydown', (e) => {
  if (!$('bigSlide') || e.target.closest('input,textarea,select')) return;
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    $('slideBrowser').querySelectorAll('.previewControls button')[e.key === 'ArrowLeft' ? 0 : 1].click();
  }
});
