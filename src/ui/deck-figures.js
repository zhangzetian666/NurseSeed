// All measurements are in the same 1280 × 720 coordinate system as the slide master.
// A malformed or incomplete row must fall back to text rather than silently dropping a value.
function validDeckFigure(kind, rows) {
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    !rows.every(
      (row) =>
        Array.isArray(row) &&
        row.every((cell) => typeof cell === 'string' && cell.trim().length && !/[\x00-\x1f]/.test(cell)),
    )
  )
    return false;
  if (kind === 'fishbone')
    return (
      [4, 6].includes(rows.length) &&
      rows.every((r) => r.length === 3 && r[0].length <= 10 && r.slice(1).every((s) => s.length <= 13))
    );
  if (kind === 'gantt')
    return (
      rows.length >= 4 &&
      rows.length <= 6 &&
      rows.every(
        (r) =>
          r.length === 4 &&
          r[0].length <= 18 &&
          r[3].length <= 10 &&
          /^[1-8]$/.test(r[1]) &&
          /^[1-8]$/.test(r[2]) &&
          +r[1] + +r[2] <= 9,
      )
    );
  if (kind !== 'chart') return false;
  const width = rows[0].length;
  if (![2, 3].includes(width) || !rows.every((r) => r.length === width)) return false;
  const { values, names } = deckChartRows(rows);
  return (
    values.length >= 2 &&
    values.length <= 6 &&
    names.every((s) => s.length <= 12) &&
    values.every((r) => r[0].length <= 24 && r.slice(1).every((s) => /^\d{1,8}(?:\.\d{1,4})?$/.test(s)))
  );
}

function deckChartRows(rows) {
  const header = rows[0][0] === '项目' && rows[0].slice(1).every((s) => !Number.isFinite(Number(s)));
  return {
    names: header ? rows[0].slice(1) : rows[0].length === 3 ? ['改进前', '改进后'] : ['示例值'],
    values: header ? rows.slice(1) : rows,
  };
}

const chartDefault = (d) =>
  (d.coverMode ?? defaultCover(d)) >= 6 && ((d.variant || 0) + (d.layout || 0)) % 2 ? 'column' : 'bar';
function drawDeckFigure(kind, rows, env) {
  const { box, tx, disc, line, add, dark, accent, extra, light, muted, ink, white } = env;
  if (kind === 'fishbone') {
    // Pair the upper and lower branches at one joint. The horizontal ribs terminate
    // exactly on that diagonal, including when the figure has four rather than six branches.
    const count = rows.length / 2,
      spacing = 936 / count,
      mid = 384;
    line(72, mid, 1042, mid, 5, dark);
    rows.forEach(([category, first, second], i) => {
      const upper = i < count,
        dir = upper ? -1 : 1;
      const x = 72 + (i % count) * spacing,
        joint = x + spacing - 28;
      const branch = joint - 70;
      line(joint, mid, branch, mid + dir * 176, 3, dark);
      const headY = upper ? 165 : 557;
      box(branch - 124, headY, 176, 46, dark);
      box(branch - 124, headY, 6, 46, upper ? accent : extra);
      tx(category, branch - 114, headY, 158, 46, 21, white, true, 'center');
      [first, second].forEach((label, j) => {
        const offset = upper ? 106 - j * 65 : 76 + j * 65;
        const y = mid + dir * offset,
          end = joint - (70 * offset) / 176;
        line(x + 8, y, end, y, 1.6, muted);
        disc(x + 4, y - 4, 8, upper ? accent : extra);
        tx(label, x + 11, y - 39, end - x - 22, 35, 19, ink);
      });
    });
    for (let i = 1; i <= count; i++) {
      const x = 72 + i * spacing - 28;
      disc(x - 9, mid - 9, 18, dark);
      disc(x - 4, mid - 4, 8, white);
    }
    box(1034, 304, 174, 160, light);
    box(1034, 304, 174, 45, dark);
    tx('待核问题', 1040, 304, 162, 45, 18, white, true, 'center');
    const topic = Array.from(env.topic || '可能原因待核实');
    const label = topic.length > 42 ? topic.slice(0, 41).join('') + '…' : topic.join('');
    tx(label, 1046, 355, 150, 100, 21, dark, true, 'center');
    return;
  }
  if (kind === 'gantt') {
    const left = 72,
      calendar = 504,
      week = 88,
      top = 164,
      head = 56,
      bottom = 604;
    const cell = (bottom - top - head) / rows.length;
    box(left, top, 1136, head, dark);
    tx('工作安排', left + 26, top, 234, head, 21, white, true);
    tx('负责岗位', 340, top, 164, head, 20, white, true, 'center');
    for (let w = 0; w < 8; w++) {
      const x = calendar + w * week;
      tx('第 ' + (w + 1) + ' 周', x, top, week, head, 17, white, false, 'center');
      if (w % 2 === 0) box(x, top + head, week, bottom - top - head, light);
    }
    rows.forEach(([task, start, duration, role], i) => {
      const y = top + head + cell * i;
      if (i) box(left, y, 1136, 1, 'D9E2E5');
      tx(task, left + 18, y + 6, 235, cell - 12, 20, ink, true);
      tx(role, 346, y + 6, 152, cell - 12, 18, muted, false, 'center');
      const x = calendar + (+start - 1) * week + 5,
        width = +duration * week - 10;
      const bar = y + cell / 2 - 18;
      box(x, bar, width, 36, dark);
      box(x, bar, 6, 36, extra);
      tx(duration + ' 周', x + 8, bar, width - 10, 36, 17, white, true, 'center');
    });
    box(340, top + head, 1, bottom - top - head, 'D9E2E5');
    box(calendar, top + head, 1, bottom - top - head, 'D9E2E5');
    box(left, bottom, 1136, 2, dark);
    return;
  }
  const { values, names } = deckChartRows(rows);
  const labels = values.map((r) => r[0]);
  const data = names.map((name, i) => ({
    name,
    labels: [...labels],
    values: values.map((r) => +r[i + 1]),
  }));
  const largest = Math.max(...data.flatMap((s) => s.values)) || 1;
  // Leave headroom for labels on the longest bar. Keep the axis baseline at zero.
  const unit = 10 ** Math.floor(Math.log10(largest / 5));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * unit).find((v) => v >= largest / 5) || 10 * unit;
  const divisions = Math.ceil((largest * 1.16) / step);
  add({
    type: 'chart',
    style: env.chartStyle,
    x: 72,
    y: 155,
    w: 1136,
    h: 459,
    data,
    colors: [dark, extra],
    step,
    divisions,
    ink,
    muted,
    grid: 'D8E2E5',
  });
}

function deckChartHtml(o) {
  const { data, w, h, colors, divisions, step, ink, muted, grid } = o;
  const labels = data[0].labels;
  const visualLength = (s) => Array.from(s).reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.57), 0);
  const longest = Math.max(...labels.map(visualLength));
  const left = Math.max(106, Math.min(360, longest * 21 + 22));
  const top = 53,
    bottom = h - 46,
    width = w - left - Math.max(28, String(+(step * divisions).toPrecision(10)).length * 5 + 8);
  const row = (bottom - top) / labels.length;
  const bar = Math.min(40, row / (data.length + 1.1));
  const text = (s, x, y, fontSize, color, anchor = 'start', weight = 400) =>
    `<text x="${x}" y="${y}" font-size="${fontSize}" font-weight="${weight}" text-anchor="${anchor}" dominant-baseline="central" fill="#${color}">${esc(s)}</text>`;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${w} ${h}" font-family="Microsoft YaHei, sans-serif">`,
  ];
  const legendWidths = data.map((s) => visualLength(s.name) * 19 + 57);
  let cursor = (w - legendWidths.reduce((sum, n) => sum + n, 0)) / 2;
  data.forEach((series, i) => {
    parts.push(`<rect x="${cursor}" y="14" width="22" height="13" fill="#${colors[i]}"/>`);
    parts.push(text(series.name, cursor + 31, 20.5, 18, ink));
    cursor += legendWidths[i];
  });
  if (o.style === 'column') {
    const gutter = Math.max(72, String(+(step * divisions).toPrecision(10)).length * 10 + 25);
    const group = (w - gutter - 12) / labels.length;
    const col = Math.min(132, group / (data.length + 1.25));
    const labelLines = longest > group / 20 ? 2 : 1;
    const floor = bottom - (labelLines - 1) * 24;
    for (let i = 0; i <= divisions; i++) {
      const y = floor - ((floor - top) * i) / divisions;
      parts.push(
        '<line x1="' +
          gutter +
          '" x2="' +
          (w - 12) +
          '" y1="' +
          y +
          '" y2="' +
          y +
          '" stroke="#' +
          (i ? grid : muted) +
          '" stroke-width="1.3"/>',
      );
      parts.push(text(String(+(step * i).toPrecision(10)), gutter - 14, y, 16, muted, 'end'));
    }
    labels.forEach((label, i) => {
      const cx = gutter + (i + 0.5) * group;
      const chars = Array.from(label),
        size = Math.ceil(chars.length / labelLines);
      const split = visualLength(label) * 19 > group - 12 && labelLines > 1;
      const lines = split ? [chars.slice(0, size).join(''), chars.slice(size).join('')] : [label];
      lines.forEach((s, k) =>
        parts.push(
          text(
            s,
            cx,
            floor + 22 + k * 23,
            Math.min(19, (group - 8) / Math.max(1, visualLength(s))),
            ink,
            'middle',
          ),
        ),
      );
      data.forEach((s, j) => {
        const x = cx + (j - (data.length - 1) / 2) * (col + 8),
          value = String(s.values[i]);
        const len = ((floor - top) * s.values[i]) / (step * divisions);
        parts.push(
          '<rect x="' +
            (x - col / 2) +
            '" y="' +
            (floor - len) +
            '" width="' +
            col +
            '" height="' +
            len +
            '" fill="#' +
            colors[j] +
            '"/>',
        );
        parts.push(
          text(value, x, floor - len - 15, Math.min(19, (col + 2) / visualLength(value)), ink, 'middle', 600),
        );
      });
    });
    return parts.join('') + '</svg>';
  }
  for (let i = 0; i <= divisions; i++) {
    const x = left + (i * width) / divisions;
    parts.push(
      `<line x1="${x}" x2="${x}" y1="${top}" y2="${bottom}" stroke="#${i ? grid : muted}" stroke-width="1.3"/>`,
    );
    parts.push(text(String(+(step * i).toPrecision(10)), x, bottom + 23, 16, muted, 'middle'));
  }
  labels.forEach((label, i) => {
    const y = top + row * (i + 0.5);
    parts.push(text(label, left - 15, y, Math.min(20, (left - 20) / Math.max(1, longest)), ink, 'end'));
    data.forEach((s, j) => {
      const center = y + (j - (data.length - 1) / 2) * (bar + 5);
      const size = (s.values[i] / (step * divisions)) * width;
      parts.push(
        `<rect x="${left}" y="${center - bar / 2}" width="${size}" height="${bar}" fill="#${colors[j]}"/>`,
      );
      const value = String(s.values[i]);
      parts.push(
        text(
          value,
          left + size + 9,
          center,
          Math.min(18, (w - left - size - 12) / visualLength(value)),
          ink,
          'start',
          600,
        ),
      );
    });
  });
  return parts.join('') + '</svg>';
}

function paintDeckChart(deck, slide, o, pos) {
  const face = 'Microsoft YaHei';
  // PptxGenJS normalizes category arrays in place. Give it a copy so the scene
  // is still reusable in the preview after a PowerPoint export.
  const data = o.data.map((s) => ({ name: s.name, labels: [...s.labels], values: [...s.values] }));
  slide.addChart(deck.ChartType.bar, data, {
    ...pos,
    barDir: o.style === 'column' ? 'col' : 'bar',
    barGrouping: 'clustered',
    barGapWidthPct: data.length === 2 ? 82 : 94,
    barOverlapPct: -18,
    chartColors: o.colors.slice(0, data.length),
    showLegend: true,
    legendPos: 't',
    legendFontFace: face,
    legendFontSize: 13,
    legendColor: o.ink,
    showValue: true,
    showPercent: false,
    dataLabelPosition: 'outEnd',
    dataLabelFontFace: face,
    dataLabelFontBold: true,
    dataLabelColor: o.ink,
    dataLabelFontSize: 13,
    dataLabelFormatCode: 'General',
    catAxisOrientation: o.style === 'column' ? 'minMax' : 'maxMin',
    catAxisCrossesAt: o.style === 'column' ? 'min' : 'max',
    catAxisLabelFontFace: face,
    catAxisLabelFontSize: 14,
    catAxisLabelColor: o.ink,
    catAxisLineColor: o.muted,
    catAxisMajorTickMark: 'none',
    valAxisLabelFontFace: face,
    valAxisLabelFontSize: 12,
    valAxisLabelColor: o.muted,
    valAxisMajorTickMark: 'none',
    valAxisLineShow: false,
    valAxisMinVal: 0,
    valAxisMaxVal: o.divisions * o.step,
    valAxisMajorUnit: o.step,
    valGridLine: { color: o.grid, size: 0.8 },
  });
}

async function normalizeDeckCharts(zip) {
  // PptxGenJS 4.0.1 emits an unused third axis for 2-D bar charts and drops
  // the outEnd label position for clustered bars. Correct only these OOXML nodes.
  for (const file of zip.file(/^ppt\/charts\/chart\d+\.xml$/)) {
    const xml = await file.async('string');
    const fixed = xml.replace(/<c:barChart>.*?<\/c:barChart>/gs, (block) => {
      let axes = 0;
      return block
        .replace(/<c:axId\b[^>]*\/>/g, (axis) => (++axes > 2 ? '' : axis))
        .replace(/<c:dLbls>.*?<\/c:dLbls>/gs, (group) =>
          group.includes('<c:dLblPos')
            ? group
            : group.replace('<c:showLegendKey', '<c:dLblPos val="outEnd"/><c:showLegendKey'),
        );
    });
    if (fixed !== xml) zip.file(file.name, fixed);
  }
}
