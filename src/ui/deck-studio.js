// Shared design rules. Frames use relative coordinates so HTML and editable
// DrawingML pictures use the same crop, including the diagonal photo edges.
const studioFrames = {
  stripe: [
    [92, 0],
    [100, 0],
    [8, 100],
    [0, 100],
  ],
  slant: [
    [21, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ],
  inset: [
    [12, 0],
    [100, 0],
    [88, 100],
    [0, 100],
  ],
  left: [
    [0, 0],
    [100, 0],
    [80, 100],
    [0, 100],
  ],
  rise: [
    [0, 32],
    [100, 0],
    [100, 100],
    [0, 100],
  ],
  banner: [
    [0, 0],
    [100, 0],
    [100, 63],
    [0, 100],
  ],
};
function studioClip(cut) {
  if (!cut) return '';
  if (cut === 'round') return 'clip-path:ellipse(50% 50% at 50% 50%);';
  return 'clip-path:polygon(' + studioFrames[cut].map(([x, y]) => x + '% ' + y + '%').join(',') + ');';
}
const studioHeadings = [
  '临床护理查房',
  '护理个案汇报',
  '护理科研开题报告',
  '学位论文答辩',
  '循证护理读书会',
  '护理质量改进',
  '健康教育课堂',
  '临床护理教学',
  '岗位竞聘与述职',
  '专科进修汇报',
  '护理质量与安全',
  '护理工作汇报',
];
// Deliberate art direction for the worked decks, independent of the catalog order.
// Keys are zero-based slide indices. Custom photos and edited projects take precedence.
const examplePhotos = [
  { 3: 'ward', 4: 'writing', 5: 'rounds', 8: 'ward', 9: 'rounds', 11: 'writing', 12: 'scope' },
  { 2: 'ward', 3: 'rounds', 4: 'writing', 5: 'team', 8: 'family', 11: 'scope', 12: 'writing' },
  { 3: 'writing', 5: 'library', 8: 'rounds', 11: 'campus', 12: 'team' },
  { 3: 'ward', 5: 'scope', 8: 'research', 11: 'campus', 12: 'writing' },
  { 3: 'hospital', 4: 'scope', 5: 'writing', 8: 'ward', 11: 'rounds', 12: 'library' },
  { 3: 'rounds', 4: 'writing', 5: 'ward', 8: 'team', 11: 'hospital', 12: 'writing' },
  { 2: 'ward', 3: 'family', 5: 'scope', 8: 'rounds', 11: 'family', 12: 'writing' },
  { 2: 'hospital', 3: 'ward', 5: 'rounds', 8: 'team', 11: 'scope', 12: 'writing' },
  { 3: 'rounds', 5: 'team', 8: 'writing', 11: 'tower', 12: 'ward' },
  { 3: 'rounds', 4: 'monitor', 5: 'ward', 8: 'scope', 11: 'writing', 12: 'team' },
  { 3: 'rounds', 5: 'writing', 8: 'team', 11: 'ward', 12: 'hospital' },
  { 3: 'hospital', 4: 'ward', 5: 'writing', 8: 'rounds', 11: 'team', 12: 'scope' },
];
function studioAttribution(design) {
  const cover = design.slides?.[0];
  if (cover?.generated) return '护研智核    /    AI 辅助生成，请人工复核';
  if (cover?.example) return '护研智核    /    教学示例';
  return '护研智核';
}
function studioOpening(env) {
  const {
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
  } = env;
  const family = mode - 6;
  const tag = studioHeadings[layout] || '护理科研汇报';
  const gold = 'EAC58A',
    navy = '132E55';
  const source = studioAttribution(design);
  const label = (x, y, c) => tx(source, x, y, 420, 38, 18, c, true);
  const imageBand = (y, height, ids, slant = false) => {
    const widths = ids.length === 3 ? [512, 384, 384] : [320, 320, 320, 320];
    let left = 0;
    ids.forEach((id, i) => {
      const w = widths[i];
      pic(id, left, y, w, height, slant && i > 0 ? 'slant' : null);
      left += w;
      if (i < ids.length - 1) box(left - 5, y, 5, height, white);
    });
  };
  const head = (c, sub) => {
    label(66, 37, c);
    tx(kicker, 684, 35, 526, 42, 18, sub, true, 'right');
  };
  const metadata = (y, c) => {
    const [by, ...date] = slide.b.split('\n');
    if (!date.length) {
      center(by, 104, y, 1072, 56, 26, c, true);
      return;
    }
    tx(by, 62, y, 542, 58, 23, c, true, 'right');
    box(639, y + 16, 2, 26, c);
    tx(date.join(' '), 675, y, 545, 58, 23, c, false, 'left', { italic: true });
  };
  const closing = kind === 'closing';
  const origin = closing ? imageAt(4) : bg;
  if (idx === 0 || closing) {
    if (family === 0) {
      // Hospital panorama, high key for clinical rounds.
      pic(origin);
      shade(0, 0, 1280, 720, 90, [
        [0, light, 94],
        [20, white, 98],
        [48, white, 95],
        [79, white, 8],
        [100, dark, 22],
      ]);
      head(dark, dark);
      center(tag, 95, 118, 1090, 61, 33, dark, true);
      title(50, 192, 1180, 130, 84, '102647', 'center', true);
      shade(227, 333, 826, 3, 0, [
        [0, accent, 0],
        [50, accent, 100],
        [100, accent, 0],
      ]);
      metadata(357, navy);
      wave(595, 125, 'E7BF78', 0);
      wave(603, 117, white, 0);
      wave(611, 109, dark, 0);
      wave(645, 75, accent, 1);
    } else if (family === 1) {
      box(0, 0, 1280, 720, light);
      pic(origin, 522, 0, 758, 720, 'slant');
      box(477, 0, 173, 720, dark, 'stripe');
      box(497, 0, 173, 720, accent, 'stripe');
      label(64, 52, dark);
      tx(kicker, 66, 147, 522, 46, 20, muted, true);
      tx(tag, 63, 193, 514, 65, 36, dark, true);
      title(60, 269, 511, 185, 64, ink);
      box(66, 476, 105, 7, accent);
      details(68, 503, 407, ink);
    } else if (family === 2) {
      pic(origin);
      shade(0, 0, 1280, 720, 90, [
        [0, dark, 99],
        [58, dark, 84],
        [100, dark, 95],
      ]);
      head(white, gold);
      center(tag, 77, 95, 1126, 62, 35, white, true);
      title(55, 173, 1170, 121, 83, 'FFE2A7', 'center', true);
      metadata(321, white);
      box(0, 437, 1280, 5, gold);
      imageBand(442, 225, [origin, imageAt(1), imageAt(2)]);
      box(0, 667, 1280, 5, gold);
      box(0, 672, 1280, 48, dark);
    } else if (family === 3) {
      box(0, 0, 1280, 720, white);
      pic(origin, 0, 0, 1280, 720);
      shade(0, 0, 1280, 720, 0, [
        [0, white, 100],
        [37, white, 96],
        [68, white, 73],
        [100, white, 15],
      ]);
      label(65, 38, dark);
      tx(tag, 67, 147, 790, 66, 35, dark, true);
      title(60, 220, 975, 153, 76, '10273D', 'left', true);
      tx(kicker, 68, 387, 847, 46, 22, dark, true);
      details(69, 482, 607, ink);
      box(0, 602, 1280, 118, accent, 'rise');
      box(0, 620, 1280, 100, dark, 'rise');
    } else if (family === 4) {
      box(0, 0, 1280, 720, light);
      shade(0, 0, 1280, 720, 30, [
        [0, white, 100],
        [100, light, 5],
      ]);
      head(dark, dark);
      disc(696, 113, 520, accent);
      disc(695, 104, 516, white);
      pic(origin, 707, 116, 492, 492, 'round');
      tx(tag, 69, 139, 612, 66, 38, dark, true);
      title(66, 234, 588, 199, 68, ink);
      box(72, 474, 74, 5, accent);
      details(74, 499, 570, dark);
      box(0, 690, 1280, 30, dark);
    } else {
      box(0, 0, 1280, 720, white);
      pic(origin, 0, 0, 1280, 320, 'banner');
      shade(
        0,
        0,
        1280,
        320,
        0,
        [
          [0, dark, 84],
          [75, dark, 5],
          [100, dark, 5],
        ],
        'banner',
      );
      label(60, 49, white);
      tx(kicker, 69, 325, 653, 46, 23, muted, true);
      tx(tag, 702, 318, 507, 58, 26, dark, true, 'right');
      box(67, 395, 1145, 3, dark);
      title(58, 418, 1164, 127, 76, dark, 'center', true);
      metadata(563, ink);
      box(0, 694, 1280, 26, accent);
    }
    return true;
  }
  if (kind === 'divider') {
    const page = sequenceNumber(chapter + 1);
    const to = design.slides?.findIndex((s) => s.kind === 'contents') ?? -1;
    const deep = family === 2 || family === 5;
    const color = deep ? white : dark;
    if (deep) {
      pic(imageAt(chapter + 1));
      shade(0, 0, 1280, 720, 0, [
        [0, dark, 99],
        [57, dark, 88],
        [100, dark, 59],
      ]);
      box(0, 0, 22, 720, gold);
    } else {
      box(0, 0, 1280, 720, light);
      pic(imageAt(chapter + 1), 690, 0, 590, 720, 'slant');
      shade(
        690,
        0,
        590,
        720,
        0,
        [
          [0, light, 100],
          [100, light, 3],
        ],
        'slant',
      );
    }
    label(63, 50, color);
    tx(page, 64, 178, 294, 278, 196, deep ? gold : accent, true);
    box(378, 215, 4, 219, deep ? gold : accent);
    title(426, 206, deep ? 774 : 564, 120, 66, color);
    tx(slide.b, 430, 342, deep ? 711 : 490, 121, 30, deep ? white : ink);
    if (to >= 0) {
      tx('返回目录', 65, 613, 212, 54, 23, color, true);
      jump(to + 1, 63, 602, 220, 77);
    }
    return true;
  }
  if (kind === 'contents' && family % 2 === 0) {
    box(0, 0, 1280, 720, white);
    pic(imageAt(1), 0, 0, 1280, 249);
    shade(0, 0, 1280, 249, 0, [
      [0, dark, 100],
      [74, dark, 60],
      [100, dark, 30],
    ]);
    tx('CONTENTS', 68, 52, 500, 45, 24, 'FDE2AD', true);
    title(65, 100, 944, 108, 65, white);
    tx(source, 747, 51, 462, 43, 18, white, true, 'right');
    rows.forEach(([name, desc], i) => {
      const x = 70 + 582 * (i % 2),
        y = 277 + 200 * Math.floor(i / 2);
      tx(sequenceNumber(i + 1), x, y + 7, 118, 112, 68, accent, true);
      tx(name, x + 135, y + 14, 409, 59, 32, dark, true);
      tx(desc, x + 136, y + 77, 400, 83, 22, ink);
      box(x, y + 177, 538, 2, light);
      jump(toc[i]?.to, x, y, 538, 167);
    });
    return true;
  }
  return false;
}

// Keep the complete message and its notes on the slide. All text, rules,
// photographic cutouts and chapter links are editable in the downloaded file.
function studioHeader(env) {
  const { kind, mode, dark, accent, white, light, box, tx, title, center, toc, jump, slide, kicker, idx } = env;
  const deep = mode === 8 || mode === 11;
  const band = mode === 7 || mode === 10;
  const gold = 'F9CE85';
  const fg = deep ? white : dark;
  box(0, 0, 1280, 59, deep ? dark : light);
  if (!deep) box(0, 0, 14, 59, accent);
  tx(kicker, 72, 6, 440, 47, 19, fg, true);
  toc.forEach(({ name, to }, i) => {
    const x = 512 + i * 174,
      on = i === slide.section;
    if (on) {
      if (deep) box(x + 10, 53, 154, 6, gold);
      else box(x, 0, 174, 59, dark);
    }
    center(name, x + 6, 4, 162, 50, 19, on ? (deep ? gold : white) : fg, on);
    jump(to, x, 0, 174, 59);
  });
  if (band) {
    box(73, 85, 10, 43, accent);
    title(103, 71, 1102, 70, 39, dark);
  } else title(70, 71, 1136, 70, 42, dark, 'left', mode === 6 || deep);
}
function studioBody(env) {
  const {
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
  } = env;
  const n = rows.length;
  if (kind === 'timeline' && (mode % 2 === 0 || n === 5)) {
    const margin = 432,
      step = 448 / n;
    box(72, 162, 302, 446, light);
    pic(imageAt(5), 72, 162, 302, 446);
    shade(72, 162, 302, 446, 90, [
      [0, dark, 3],
      [56, dark, 3],
      [100, dark, 88],
    ]);
    box(72, 600, 302, 8, accent);
    tx(rows[0][0] + ' — ' + rows[n - 1][0], 93, 495, 256, 91, 24, white, true);
    box(margin, 161 + step / 2, 3, step * (n - 1), accent);
    rows.forEach(([head, desc], i) => {
      const top = 161 + step * i,
        cy = top + step / 2;
      disc(margin - 12, cy - 13, 27, accent);
      disc(margin - 5, cy - 6, 13, white);
      tx(head, 466, top + 5, 172, step - 10, 24, dark, true);
      tx(desc, 660, top + 5, 541, step - 10, 23, ink);
      if (i) box(464, top, 743, 1, rule);
    });
    return true;
  }
  if (kind === 'spotlight') {
    box(72, 158, 1136, 109, light);
    box(72, 158, 9, 109, accent);
    tx(rows[0][0], 106, 161, 1067, 103, 33, dark, true);
    const mirror = (idx + variant) % 2 === 1;
    const textLeft = mirror ? 72 : 510;
    const px = mirror ? 820 : 72;
    pic(imageAt(6), px, 290, 388, 316);
    box(px, 599, 388, 7, accent);
    rows.slice(1).forEach(([head, desc], i) => {
      const y = 286 + i * 108;
      if (i) box(textLeft, y, 693, 1.5, rule);
      tx(head, textLeft, y + 6, 174, 95, 24, dark, true);
      tx(desc, textLeft + 190, y + 6, 503, 95, 22, ink);
    });
    return true;
  }
  if (kind === 'brief' && n === 3 && (variant + idx) % 2) {
    rows.forEach(([head, desc], i) => {
      const x = 72 + i * 387;
      pic(imageAt(2 + i), x, 164, 362, 183);
      box(x, 347, 362, 6, accent);
      tx(sequenceNumber(i + 1), x, 372, 66, 68, 39, accent, true);
      tx(head, x + 76, 364, 285, 83, 26, dark, true);
      tx(desc, x, 446, 359, 161, 22, ink);
    });
    return true;
  }
  if (kind === 'brief' && (idx + variant) % 3 !== 1) {
    const h = 451 / n;
    const round = mode === 10 || mode === 9;
    if (round) {
      disc(72, 194, 376, light);
      pic(imageAt(2 + chapter), 85, 207, 350, 350, 'round');
    } else {
      box(72, 160, 383, 448, accent, 'left');
      pic(imageAt(2 + chapter), 72, 160, 373, 448, 'left');
    }
    rows.forEach(([head, desc], i) => {
      const y = 159 + h * i;
      if (i) box(490, y, 718, 1, rule);
      tx(sequenceNumber(i + 1), 490, y + 4, 70, h - 8, 34, accent, true);
      tx(head, 568, y + 4, 173, h - 8, 24, dark, true);
      tx(desc, 754, y + 4, 454, h - 8, 22, ink);
    });
    return true;
  }
  return false;
}
