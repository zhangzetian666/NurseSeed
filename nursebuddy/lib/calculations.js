// 仅使用本地输入。样本量按设计分别估算，先向上取整有效例数，再校正脱落。
// 脱落校正参考 In 等的公式 (4) https://pmc.ncbi.nlm.nih.gov/articles/PMC7113158/
const lossField = {
  name: '预计脱落率（%）', hint: '10 表示 10%，无脱落填 0', example: '10'
}
const calculators = [
  {
    name: '单个率的样本量', type: 'sample',
    intro: '估计一个总体比例。例如调查某项护理服务的知晓率，要求双侧 95% 置信区间的半宽不超过 5 个百分点。',
    fields: [
      { name: '预计率（%）', hint: '50 表示 50%，未知时可用 50 保守估算', example: '50' },
      { name: '允许误差（百分点）', hint: '允许上下浮动 5 个百分点填 5', example: '5' },
      lossField
    ],
    ref: { title: '世界卫生组织 · STEPS 抽样指南，第 4～6 页', url: 'https://cdn.who.int/media/docs/default-source/ncds/ncd-surveillance/steps/part2-section2.pdf#page=4' }
  },
  {
    name: '两独立组均值比较', type: 'sample',
    intro: '比较两个独立组的连续结局。按 1∶1 分组、双侧显著性水平 0.05、目标检验效能 80% 估算每组人数。',
    fields: [
      { name: '预计组内共同标准差', hint: '参考同类研究或预调查的组内标准差', example: '10' },
      { name: '目标均值差的绝对值', hint: '希望检出的最小差值，与标准差单位一致', example: '5' },
      lossField
    ],
    ref: { title: 'Kim · 两独立组均值比较的样本量公式与算例', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4751211/' }
  },
  {
    name: '单个均值的样本量', type: 'sample',
    intro: '估计一个总体均值。例如估计平均候诊时间，按双侧 95% 置信区间希望达到的精度规划人数。',
    fields: [
      { name: '预计标准差', hint: '参考同类研究或预调查，如 12 分钟填 12', example: '12' },
      { name: '允许误差', hint: '区间半宽，如允许上下 2 分钟填 2', example: '2' },
      lossField
    ],
    ref: { title: '宾夕法尼亚州立大学 · STAT 200 第八课，估计总体均值的样本量', url: 'https://online.stat.psu.edu/stat200/Lesson08' }
  },
  {
    name: '描述统计', type: 'stats',
    intro: '汇总同一变量的一列数值。仅输入去标识化数字，不要粘贴姓名、病历号或表头。',
    fields: [
      { name: '数字序列', hint: '空格、换行、逗号或分号分隔，小数用点', example: '8，10，11，13，18' }
    ],
    ref: { title: '宾夕法尼亚州立大学 · STAT 200 第二课，集中趋势与离散程度', url: 'https://online.stat.psu.edu/stat200/Lesson02' }
  }
]

function parseNumber(input, name, percent) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('请填写' + name)
  const value = percent ? input.trim().replace(/[%％]$/, '').trim() : input.trim()
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) {
    throw new Error(name + '需为一个数字，小数用点表示')
  }
  const result = Number(value)
  if (!Number.isFinite(result) || (result === 0 && /[1-9]/.test(value.split(/[eE]/)[0]))) {
    throw new Error(name + '超出可计算范围，请调整计量单位')
  }
  return result
}

function display(value) {
  if (!Number.isFinite(value)) throw new Error('数值超出可计算范围，请调整计量单位')
  return Number.isSafeInteger(value) ? String(value) : String(Number(value.toPrecision(14)))
}

// 避免 56.00000000000001 这样的浮点舍入误差多算一人。
function up(value) {
  if (!Number.isFinite(value) || value <= 0 || value > Number.MAX_SAFE_INTEGER / 2) {
    throw new Error('样本量超出可计算范围，请核对计量单位、误差与脱落率')
  }
  const rounded = Math.round(value)
  const epsilon = Math.min(1e-8, 4 * Number.EPSILON * value)
  return rounded > 0 && Math.abs(value - rounded) <= epsilon ? rounded : Math.ceil(value)
}

function sample(index, values) {
  const fields = calculators[index].fields
  const proportion = index === 0
  const groups = index === 1
  const a = parseNumber(values[0], fields[0].name, proportion)
  const b = parseNumber(values[1], fields[1].name, proportion)
  const loss = parseNumber(values[2], '预计脱落率', true)
  if (loss < 0 || loss >= 100) throw new Error('脱落率须大于等于 0 且小于 100%，如 10 表示 10%')
  if (a <= 0 || (proportion && a >= 100)) {
    throw new Error(proportion ? '预计率须大于 0 且小于 100%，如 50 表示 50%' : '预计标准差必须大于 0')
  }
  if (b <= 0 || (proportion && b >= 100)) {
    throw new Error(proportion ? '允许误差须大于 0 且小于 100 个百分点' : fields[1].name + '必须大于 0')
  }
  let estimate, formula, assumptions
  if (proportion) {
    const p = a / 100
    const d = b / 100
    estimate = Math.pow(1.96 / d, 2) * p * (1 - p)
    formula = '双侧 95% 置信区间，预计率 p = ' + display(p) + '，绝对误差 d = ' + display(d) +
      '。\nn = 1.96² × p × (1 − p) ÷ d²'
    assumptions = '假设大总体简单随机抽样、观察相互独立。罕见事件或很小样本时正态近似可能不准。未校正整群抽样和有限总体。'
  } else if (groups) {
    estimate = 2 * Math.pow((1.96 + 0.84) * (a / b), 2)
    formula = '双侧 α = 0.05，效能 80%，共同标准差 σ = ' + display(a) + '，目标均值差 Δ = ' + display(b) +
      '。\n每组 n = 2 × (1.96 + 0.84)² × (σ ÷ Δ)²'
    assumptions = '假设两组独立、等方差、等人数且脱落率相同。使用正态近似，小样本须复核 t 检验效能。配对、重复测量或整群设计需另算。'
  } else {
    estimate = Math.pow(1.96 * (a / b), 2)
    formula = '双侧 95% 置信区间，预计标准差 σ = ' + display(a) + '，半宽 d = ' + display(b) +
      '。\nn = (1.96 × σ ÷ d)²'
    assumptions = '假设独立随机抽样，均值的抽样分布近似正态。标准差来自先验估计时，实际精度可能不同。小样本宜按 t 分布复核。'
  }
  const valid = up(estimate)
  const planned = up(valid / ((100 - loss) / 100))
  const unit = groups ? '每组' : ''
  const summary = groups ? '计划每组纳入 ' + planned + ' 人，两组合计 ' + (planned * 2) + ' 人。'
    : '计划纳入 ' + planned + ' 人。'
  return [
    summary,
    formula + ' ≈ ' + display(estimate) + '，向上取整后' + unit + '需有效样本 ' + valid + ' 人。',
    '脱落校正后' + unit + '人数 = ' + valid + ' ÷ (1 − ' + display(loss) + '%)，向上取整得 ' + planned + ' 人。',
    assumptions,
    groups ? '上述人数用于初步规划，增加人数不能消除选择性脱落带来的偏倚。'
      : '本项按置信区间精度估算，不涉及假设检验效能。'
  ].join('\n')
}

function stats(input) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('请输入需要汇总的数字序列')
  // 连续标点间的空单元格须核对，不能默认为零或悄悄丢弃。
  const tokens = input.trim().replace(/\s+/g, ' ').replace(/ ?[,，;；、] ?/g, ',').split(/[, ]/)
  const data = tokens.map(function (value, i) {
    return parseNumber(value, '第 ' + (i + 1) + ' 个值', false)
  })
  const n = data.length
  data.sort(function (a, b) { return a - b })
  const mid = Math.floor(n / 2)
  const median = n % 2 ? data[mid] : (data[mid - 1] + data[mid]) / 2
  // 将原点平移到序列中间，减少大基数、小差值数据相减时的误差。
  const origin = data[mid]
  let shifted = 0
  for (let i = 0; i < n; i++) shifted += data[i] - origin
  const center = shifted / n
  const mean = origin + center
  // 先按极差缩放，避免极小离差平方后下溢为零。
  const scale = data[n - 1] - data[0] || 1
  let sumSquares = 0
  for (let i = 0; i < n; i++) sumSquares += Math.pow(((data[i] - origin) - center) / scale, 2)
  const sd = n < 2 ? '仅 1 个值，无法计算' : display(scale * Math.sqrt(sumSquares / (n - 1)))
  return [
    '样本数 n = ' + n,
    '均值 = ' + display(mean),
    '样本标准差 SD = ' + sd,
    '中位数 = ' + display(median),
    '最小值 = ' + display(data[0]) + '，最大值 = ' + display(data[n - 1]),
    '均值为总和除以 n。样本 SD = √[Σ(x − 均值)² ÷ (n − 1)]。',
    n % 2 ? '从小到大排序，中位数取正中间一项。' : '从小到大排序，中位数取中间两项的平均值。',
    '重复值均保留，未剔除异常值。请先核对单位和缺失值编码。'
  ].join('\n')
}

function calculate(index, values) {
  if (!Number.isInteger(index) || index < 0 || index >= calculators.length) throw new Error('请选择有效的计算项目')
  if (!Array.isArray(values) || values.length !== calculators[index].fields.length) throw new Error('请核对输入项数量')
  return calculators[index].type === 'stats' ? stats(values[0]) : sample(index, values)
}

module.exports = { calculators: calculators, calculate: calculate }
