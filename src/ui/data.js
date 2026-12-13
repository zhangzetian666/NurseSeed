const sheets = {};
const methods = [
  '描述统计',
  '两独立组均值比较 · Welch t',
  '配对 t 检验',
  '列联表 · Pearson χ²',
  'Pearson 相关与一元线性回归',
];
const missing = (x) => !x || /^(?:NA|N\/A|null|\.|缺失)$/i.test(x),
  numeric = (x) => !missing(x) && Number.isFinite(+x),
  fmt = (x) => (Number.isFinite(x) ? (+x.toFixed(4)).toString() : '—'),
  prob = (x) => (x < 0.0001 ? '< 0.0001' : '= ' + fmt(x));
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length,
  ss = (a) => {
    let m = mean(a);
    return a.reduce((s, x) => s + (x - m) ** 2, 0);
  },
  variance = (a) => ss(a) / (a.length - 1),
  quant = (a, p) => {
    let i = (a.length - 1) * p,
      k = Math.floor(i);
    return a[k] + (a[Math.ceil(i)] - a[k]) * (i - k);
  };
function scan(rows, skip = []) {
  let [heads, ...body] = rows;
  let bad = [];
  let cols = heads.map((k, i) => {
    let a = body.map((r) => r[i] || '');
    if (
      skip.includes(i) ||
      /姓名|住院号|证件号|身份证|联系方式|手机|电话|住址|地址|床号|病历号|就诊号|出生日期|邮箱|患者名|^name$|patient.?id|phone|address|email|mrn|^id$/i.test(
        k,
      ) ||
      a.some(sensitive)
    ) {
      bad.push(i);
      return null;
    }
    let present = a.filter((v) => !missing(v)),
      values = present
        .filter(numeric)
        .map(Number)
        .sort((a, b) => a - b),
      isNum = values.length > 0 && values.length >= 0.9 * present.length,
      q1 = quant(values, 0.25),
      q3 = quant(values, 0.75),
      iqr = q3 - q1;
    let issues = [];
    a.forEach((v, j) => {
      let s = missing(v)
        ? '缺失'
        : isNum && !numeric(v)
          ? '非数值'
          : isNum && values.length >= 4 && (+v < q1 - 1.5 * iqr || +v > q3 + 1.5 * iqr)
            ? '疑似离群'
            : '';
      if (s) issues.push([j + 2, k, s]);
    });
    return {
      k: k || '列' + (i + 1),
      i,
      a,
      isNum,
      values,
      distinct: new Set(present).size,
      missing: a.length - present.length,
      issues,
    };
  });
  return { bad, cols: cols.filter(Boolean), n: body.length };
}
function loadRows(rows, name, demo = false, original = rows[0].map((_, i) => i)) {
  let out = scan(rows);
  if (!out.cols.length) throw Error('所有列均疑似包含身份信息，请先脱敏。');
  if (out.bad.length) {
    let removed = out.bad.map((i) => '第 ' + (i + 1) + ' 列').join('、');
    return ask(
      '已拦截可能的敏感字段',
      note(`${removed} 疑似含身份信息。继续后只保留其他列。请检查间接标识及小样本再识别风险。`, true),
      '剔除后导入',
      () =>
        loadRows(
          rows.map((r) => r.filter((_, i) => !out.bad.includes(i))),
          name,
          demo,
          original.filter((_, i) => !out.bad.includes(i)),
        ),
      false,
    );
  }
  let num = out.cols.find((c) => c.isNum),
    group = out.cols.find((c) => !c.isNum && c.distinct === 2);
  sheets[p.id] = {
    ...out,
    demo,
    name,
    original,
    method: num && group ? 1 : 0,
    y: num?.i ?? 0,
    x: group?.i ?? (num?.i === 0 ? 1 : 0),
  };
  persist('本地导入脱敏表格');
  render();
}
function calcT(d, se, df) {
  if (!(se > 0 && Number.isFinite(df))) throw Error('数据无足够变异，不能计算检验。');
  let t = d / se,
    k = jStat.studentt.inv(0.975, df),
    pv = 2 * jStat.studentt.cdf(-Math.abs(t), df);
  return `差值 ${fmt(d)}，95% CI [${fmt(d - k * se)}, ${fmt(d + k * se)}]；t = ${fmt(t)}，df = ${fmt(df)}，双侧 P ${prob(pv)}`;
}
function analyze(d) {
  let a = d.cols[d.y],
    b = d.cols[d.x],
    m = d.method;
  if (!a || (m && (!b || a === b))) throw Error('请选择两个不同变量。');
  let n,
    out = '',
    caution = '',
    bars = [],
    caption = a.k,
    script = '';
  const pairs = m ? a.a.map((v, i) => [v, b.a[i]]).filter(([y, x]) => !missing(y) && !missing(x)) : [];
  if (m && pairs.length < 2) throw Error('完整观测不足。');
  if (m !== 3 && m && (!a.isNum || pairs.some(([v, x]) => !numeric(v) || (m > 1 && !numeric(x)))))
    throw Error('所选方法要求数值变量，请核查列类型和非数值记录。');
  if (!m) {
    n = a.a.length - a.missing;
    if (!n) throw Error('没有有效数据。');
    let v = a.values;
    if (a.isNum) {
      if (v.length !== n) throw Error('含非数值记录，请先核查异常清单。');
      out = `${a.k} · 均值 ${fmt(mean(v))}，标准差 ${fmt(Math.sqrt(variance(v)))}，中位数 ${fmt(quant(v, 0.5))}，四分位数 [${fmt(quant(v, 0.25))}, ${fmt(quant(v, 0.75))}]，范围 ${fmt(v[0])} 至 ${fmt(v.at(-1))}`;
      let k = v[0] === v.at(-1) ? 1 : Math.min(8, Math.ceil(Math.sqrt(n))),
        h = (v.at(-1) - v[0]) / k;
      bars = Array.from({ length: k }, (_, i) => [fmt(v[0] + i * h), 0]);
      v.forEach((x) => bars[h ? Math.min(k - 1, Math.floor((x - v[0]) / h)) : 0][1]++);
      caption += ' · 各区间频数（横轴为下界）';
      script = 'summary(y); sd(y)';
    } else {
      let counts = new Map();
      for (let x of a.a) if (!missing(x)) counts.set(x, (counts.get(x) || 0) + 1);
      if (counts.size > 35) throw Error('类别多于 35，请先分组并检查是否含身份字段。');
      bars = [...counts].sort((a, b) => b[1] - a[1]);
      out = bars.map(([s, k]) => `${s}　${k}（${fmt((100 * k) / n)}%）`).join('\n');
      script = 'table(y)';
    }
    caution = '仅描述本样本。疑似离群值保留，需核对原始记录。';
  } else {
    n = pairs.length;
    let y = pairs.map((r) => +r[0]),
      x = pairs.map((r) => +r[1]);
    caption = `${a.k} · ${b.k}`;
    if (m === 1) {
      let groups = [...new Set(pairs.map((r) => r[1]))];
      if (groups.length !== 2) throw Error('Welch t 需要两个独立组，请选择恰有两个类别的分组列。');
      let [u, v] = groups.map((g) => pairs.filter((r) => r[1] === g).map((r) => +r[0]));
      if (Math.min(u.length, v.length) < 2) throw Error('每组至少 2 个有效值。');
      let A = variance(u) / u.length,
        B = variance(v) / v.length;
      let df = (A + B) ** 2 / ((A * A) / (u.length - 1) + (B * B) / (v.length - 1));
      bars = [
        [groups[0], mean(u)],
        [groups[1], mean(v)],
      ];
      out =
        `${a.k} 按 ${b.k} 分组（均值 ± 标准差）\n` +
        [u, v]
          .map((z, i) => `${groups[i]} (n=${z.length})　${fmt(mean(z))} ± ${fmt(Math.sqrt(variance(z)))}`)
          .join('\n') +
        '\n' +
        calcT(mean(u) - mean(v), Math.sqrt(A + B), df);
      caption += ' · 各组均值';
      caution = '要求组间独立，组内观测独立，检查分布和极端值。差值按首次出现的组减第二组。';
      script = 't.test(y ~ factor(x, levels=unique(x)), var.equal=FALSE)';
    }
    if (m === 2) {
      let dif = y.map((v, i) => v - x[i]);
      out = `${a.k} − ${b.k} · ` + calcT(mean(dif), Math.sqrt(variance(dif) / n), n - 1);
      caution = '每行必须是同一对象的一对观测，各对独立，差值分布需近似正态。';
      bars = [
        [a.k, mean(y)],
        [b.k, mean(x)],
      ];
      caption += ' · 配对均值';
      script = 't.test(y, x, paired=TRUE)';
    }
    if (m === 3) {
      let [r, c] = [0, 1].map((i) => [...new Set(pairs.map((x) => x[i]))]);
      if (Math.min(r.length, c.length) < 2 || Math.max(r.length, c.length) > 15)
        throw Error('请选两列分类变量，各有 2 至 15 类。');
      let data = r.map(() => c.map(() => 0));
      pairs.forEach(([i, j]) => data[r.indexOf(i)][c.indexOf(j)]++);
      let ch = 0,
        min = n;
      data.forEach((row) =>
        row.forEach((f, j) => {
          let e = (row.reduce((a, b) => a + b) * data.reduce((a, b) => a + b[j], 0)) / n;
          min = Math.min(e, min);
          ch += (f - e) ** 2 / e;
        }),
      );
      let df = (r.length - 1) * (c.length - 1);
      out =
        `${a.k} × ${b.k}（列顺序 ${c.join(' / ')}）\n` +
        data.map((line, i) => r[i] + '　' + line.join(' / ')).join('\n') +
        `\nχ² = ${fmt(ch)}，df = ${df}，Cramér V = ${fmt(Math.sqrt(ch / n / Math.min(r.length - 1, c.length - 1)))}，最小期望频数 ${fmt(min)}。` +
        (min < 5 ? '期望数偏小，暂不报告近似 P 值。' : 'P ' + prob(1 - jStat.chisquare.cdf(ch, df)));
      caution = '仅适用独立频数。期望数偏小请复核精确检验。';
      bars = data.map((line, i) => [r[i], line[0]]);
      caption += ` · ${c[0]} 的频数`;
      script = 'chisq.test(table(y,x), correct=FALSE)';
    }
    if (m === 4) {
      if (n < 3 || ss(x) === 0 || ss(y) === 0) throw Error('至少需要 3 对有效且有变异的数值。');
      let a0 = mean(x),
        b0 = mean(y),
        cov = x.reduce((s, v, i) => s + (v - a0) * (y[i] - b0), 0),
        r = cov / Math.sqrt(ss(x) * ss(y)),
        k = cov / ss(x),
        inter = b0 - k * a0;
      out =
        `${a.k} = ${fmt(inter)} + (${fmt(k)}) × ${b.k}，r = ${fmt(r)}，R² = ${fmt(r * r)}。` +
        (Math.abs(r) >= 1
          ? '完全线性，需检查数据。'
          : `斜率检验双侧 P ${prob(2 * jStat.studentt.cdf(-Math.abs(r) * Math.sqrt((n - 2) / (1 - r * r)), n - 2))}`);
      caution = '需检查线性、独立、残差分布和同方差。相关不代表因果。';
      bars = x.map((v, i) => [v, y[i]]);
      script = 'cor.test(y,x); summary(lm(y~x))';
    }
  }
  return {
    text: `${d.demo ? '【模拟数据，仅供练习】\n' : ''}${methods[m]}　有效 n = ${n}，排除缺失 ${d.n - n} 行\n${out}\n${caution}`,
    svg: plot(caption, bars, m === 4 ? 'scatter' : 'bar'),
    script: `# NurseSeed 1.1 | R 4.x | 选择与分析相同的脱敏 CSV\nd <- read.csv(file.choose(), check.names=FALSE, colClasses="character", na.strings=c("", "NA", "N/A", "null", ".", "缺失"), strip.white=TRUE)\ny <- d[[${(d.original?.[d.y] ?? d.y) + 1}]]\n${m ? 'x <- d[[' + ((d.original?.[d.x] ?? d.x) + 1) + ']]\nok <- complete.cases(y,x)\nx <- x[ok]; y <- y[ok]' : 'y <- na.omit(y)'}\n${m === 3 || !a.isNum ? '' : 'y <- as.numeric(y)'}\n${[2, 4].includes(m) ? 'x <- as.numeric(x)' : ''}\n${script}\n`,
  };
}
function plot(label, bars, mode = 'bar') {
  const scatter = mode === 'scatter',
    pareto = mode === 'pareto',
    w = Math.max(850, scatter ? 850 : bars.length * 78 + 145),
    h = 450,
    base = 366,
    left = 82,
    width = w - 160,
    span = 282,
    z = bars.map((r) => r[1]),
    max = Math.max(0, ...z) || 1,
    low = Math.min(0, ...z),
    y = (v) => base - (span * (v - low)) / (max - low),
    a = width / bars.length;
  let g = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Microsoft YaHei, sans-serif" font-size="14" fill="#385263"><metadata>NurseSeed · AI 辅助制图</metadata><rect width="100%" height="100%" fill="white"/><text x="${left}" y="37" font-size="19" font-weight="bold">${esc(label.slice(0, 58))}</text>`;
  for (let j = 0; j <= 5; j++) {
    let yp = base - (span * j) / 5;
    g += `<path d="M${left} ${yp}h${width}" stroke="#dae6eb"/><text x="${left - 9}" y="${yp + 5}" text-anchor="end">${fmt(low + ((max - low) * j) / 5)}</text>`;
    if (pareto) g += `<text x="${left + width + 8}" y="${yp + 5}">${j * 20}%</text>`;
  }
  if (scatter) {
    let x = bars.map((r) => r[0]),
      min = Math.min(...x),
      max = Math.max(...x);
    for (let j = 0; j <= 5; j++)
      g += `<text x="${left + (width * j) / 5}" y="392" text-anchor="middle">${fmt(min + ((max - min) * j) / 5)}</text>`;
    for (const [v, b] of bars)
      g += `<circle cx="${left + (width * (v - min)) / (max - min)}" cy="${y(b)}" r="4" fill="#008d80" fill-opacity=".48"/>`;
  } else {
    let points = [];
    bars.forEach(([name, num, pct], j) => {
      let x = left + a * (j + 0.5),
        bw = Math.min(a * 0.56, 100);
      g += `<rect x="${x - bw / 2}" y="${Math.min(y(0), y(num))}" width="${bw}" height="${Math.abs(y(num) - y(0))}" rx="3" fill="#148e84"/><text text-anchor="middle" x="${x}" y="${num >= 0 ? y(num) - 10 : y(num) + 15}">${fmt(num)}</text><text text-anchor="middle" x="${x}" y="402">${esc(String(name).slice(0, Math.min(22, Math.floor(a / 14))))}</text>`;
      if (pareto) points.push([x, base - (span * pct) / 100]);
    });
    if (pareto)
      g +=
        `<path d="M${left} ${base - span * 0.8}h${width}" stroke="#c07731" stroke-width="2" stroke-dasharray="7 5"/><polyline points="${points.join(' ')}" fill="none" stroke="#d48038" stroke-width="3"/>` +
        points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#d48038"/>`).join('');
  }
  return (
    g +
    `<text x="${left}" y="435" font-size="12" fill="#75929f">护研智核 · AI 辅助制图　${pareto ? '柱形为频数，折线为累计占比，虚线为 80%' : ''}</text></svg>`
  );
}
const chartBox = (svg, key) =>
  `<div class="card stack"><div class="between wrap"><h3>图表预览</h3><div class="pillset">${['SVG', 'PNG', 'PDF'].map((s) => btn(s === 'PNG' ? 'PNG · 300 dpi' : s, 'chart', key + '|' + s, 'download', 'chip')).join('')}</div></div><div class="chart" id="chart-${key}">${svg}</div></div>`;
function dataset() {
  return sheets[p.id];
}
pages.stats = () => {
  let d = dataset(),
    opts = d?.cols.map((c) => [c.i, c.k]);
  return (
    title(
      '数据统计',
      'Excel / CSV · 读取首张工作表。原始行仅在本机内存中处理。',
      btn('使用模拟数据', 'demoData', '', 'flask-conical') + primary('导入表格', 'load', '', 'upload'),
    ) +
    `<div class="stack">${
      !d
        ? `<div class="card empty">${badge('sheet', 1)}<h2>选择一份已脱敏的数据表</h2><p>首行为字段名，每行一个观测。支持 .xlsx、${window.nurseWeb ? '' : '.xls、'}.csv 和 .tsv。</p><p>最多 5 万行、250 列、20 MB。会拦截常见身份字段，仍须人工检查。</p></div>${p.analysis ? `<div class="card text">上次保存的汇总\n${esc(p.analysis)}</div>` : ''}`
        : `<section class="card stack"><div class="between wrap"><h3>${esc(d.name)}　${tag(d.n + ' 行 · ' + d.cols.length + ' 列', 'green')}</h3><div class="pillset">${btn('导出异常清单', 'issues', '', 'download', 'chip')}${btn('移除表格', 'unload', '', 'x', 'chip')}</div></div>${table(
            ['变量', '推断类型', '不同值', '缺失', '待复核（含缺失）'],
            d.cols.map((c) => [
              esc(c.k),
              c.isNum ? '数值' : '分类',
              c.distinct,
              c.missing,
              c.issues.length,
            ]),
          )}<small>疑似离群按 1.5 × 四分位距判定，仅标记。计算时按所选变量完整记录分析。</small></section><section class="card stack"><h2>选择分析方法</h2><div class="trio">${field('主要指标 Y', sel('outcome', opts, d.y))}${field('分组或配对变量 X', sel('predictor', opts, d.x))}${field(
            '统计方法',
            sel(
              'method',
              methods.map((s, i) => [i, s]),
              d.method,
            ),
          )}</div><div class="between wrap">${btn('推荐方法', 'suggest', '', 'sparkles', 'link')}${primary('运行分析', 'run', '', 'play')}</div></section>${d.result ? `<section class="card stack"><div class="between wrap"><h2>本机计算结果</h2><div class="pillset">${btn('导出 R 脚本', 'rscript', '', 'download', 'chip')}${btn('保存摘要到项目', 'keepStats', '', 'save', 'soft')}</div></div><p class="text">${esc(d.result.text)}</p></section>${chartBox(d.result.svg, 'stats')}` : ''}`
    }</div>`
  );
};
actions.load = async () => {
  let data = await host('sheet');
  if (data) loadRows(data.rows, data.name);
};
actions.unload = () => {
  delete sheets[p.id];
  render();
};
actions.demoData = () =>
  loadRows(
    [
      ['组别', '随访评分', '基线评分', '满意度'],
      ...Array.from({ length: 32 }, (_, i) => [
        i % 2 ? '乙组' : '甲组',
        i === 4 ? '' : String(56 + ((i * 13) % 27) + (i % 2) * 5),
        String(47 + ((i * 11) % 25)),
        i % 3 ? '满意' : '一般',
      ]),
    ],
    '模拟随访数据',
    true,
  );
changes.outcome =
  changes.predictor =
  changes.method =
    () => {
      Object.assign(dataset(), {
        y: +val('outcome'),
        x: +val('predictor'),
        method: +val('method'),
        result: null,
      });
      render();
    };
actions.suggest = () => {
  let d = dataset(),
    a = d.cols[d.y],
    b = d.cols[d.x];
  let [n, s] =
    !b || a === b
      ? [0, '仅有一个变量时先描述分布。']
      : !a.isNum && !b.isNum
        ? [3, '两个分类变量可考察独立性。期望数较小时需改用精确方法。']
        : a.isNum && b.distinct === 2
          ? [1, '连续指标与两组分组可用 Welch t。请确认两组互相独立。']
          : a.isNum && b.isNum
            ? [4, '两个数值变量可分析线性关联。如果是同一对象前后测量，考虑配对 t。']
            : [0, '先查看变量类型、缺失和分布。'];
  d.method = n;
  d.result = null;
  render();
  modal(methods[n], note(s));
};
actions.run = async () => {
  if (window.nurseWeb) await window.nurseWeb.statistics();
  let d = dataset();
  d.result = analyze(d);
  render();
  $('chart-stats').parentElement.previousElementSibling.scrollIntoView({ block: 'start' });
};
actions.rscript = () => saveText('复算.R', dataset().result.script);
actions.issues = () =>
  csv('异常清单', [['记录行', '变量', '问题'], ...dataset().cols.flatMap((c) => c.issues)]);
actions.keepStats = () => {
  p.analysis = dataset().result.text;
  persist('保存统计摘要', true);
  toast('已保存汇总，未保存原始数据');
};
