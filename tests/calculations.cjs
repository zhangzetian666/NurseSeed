const assert = require('node:assert/strict')
const tools = require('../nursebuddy/lib/calculations.js')
const calculate = tools.calculate
const calculators = tools.calculators

assert.deepEqual(calculators.map(c => c.type), ['sample', 'sample', 'sample', 'stats'])
for (const [i, c] of calculators.entries()) {
  assert(c.name && c.intro && c.ref.title && new URL(c.ref.url).protocol === 'https:')
  assert(c.fields.every(f => f.name && f.hint && typeof f.example === 'string'))
  const example = calculate(i, c.fields.map(f => f.example))
  assert(example.split('\n').length >= 4)
  assert.doesNotMatch(example, /NaN|Infinity|undefined/)
}

// 单个率 384.16 → 385 → 428；允许输入中文百分号，脱落以保留率为分母。
const rate = calculate(0, ['50', '5', '10'])
assert.match(rate, /计划纳入 428 人/)
assert.match(rate, /384\.16.*有效样本 385 人/)
assert.equal(rate, calculate(0, ['50％', '5%', ' 10 % ']))
assert.match(calculate(0, ['25', '5', '0']), /计划纳入 289 人/)
assert.match(calculate(0, ['75', '5', '0']), /计划纳入 289 人/)

// Kim 算例的两组均值差与共同 SD 均为 10，所需样本为每组 16 例。
assert.match(calculate(1, ['10', '10', '0']), /每组纳入 16 人，两组合计 32 人/)
const two = calculate(1, ['10', '5', '10'])
assert.match(two, /每组纳入 70 人，两组合计 140 人/)
assert.match(two, /62\.72.*每组需有效样本 63 人/)
assert.match(calculate(1, ['10', '5', '30']), /每组纳入 90 人，两组合计 180 人/)
assert.match(calculate(2, ['12', '2', '10']), /计划纳入 155 人/)
assert.match(calculate(2, ['5', '1', '0']), /计划纳入 97 人/)
assert.match(calculate(2, ['10', '1.96', '20']), /计划纳入 125 人/)

const even = calculate(3, ['4， 1\n 2；3'])
assert.match(even, /n = 4\n均值 = 2\.5\n样本标准差 SD = 1\.29099444/)
assert.match(even, /中位数 = 2\.5\n最小值 = 1，最大值 = 4/)
assert.match(calculate(3, ['0 0 -1.5、+1.5;2e0']), /n = 5\n均值 = 0\.4.*\n.*\n中位数 = 0\n最小值 = -1\.5，最大值 = 2/)
assert.match(calculate(3, ['1,1,1']), /SD = 0\n/)
assert.match(calculate(3, ['42']), /SD = 仅 1 个值，无法计算\n中位数 = 42/)
assert.match(calculate(3, ['1000000000001 1000000000002 1000000000003']), /均值 = 1000000000002\n样本标准差 SD = 1\n/)
assert.match(calculate(3, ['-1e-200 0 1e-200']), /SD = 1e-200\n/)

function invalid(i, values) {
  assert.throws(() => calculate(i, values), error => error instanceof Error && /[\u4e00-\u9fff]/.test(error.message))
}
for (const i of [-1, 4, 0.5, '0']) invalid(i, ['1', '2', '0'])
for (const args of [null, [], ['50', '5'], ['50', '5', '0', '10']]) invalid(0, args)
for (const i of [0, 1, 2]) {
  for (const value of ['', ' ', '-1', '0', '1e309', '1e-900', '3.1岁', 'NaN', '0x20', 'Infinity']) {
    invalid(i, [value, '5', '10'])
    invalid(i, ['10', value, '10'])
  }
  for (const loss of ['100', '101', '-1', '', '10%%', 'abc']) invalid(i, ['10', '5', loss])
}
invalid(0, ['100', '5', '0'])
invalid(0, ['10', '100', '0'])
invalid(1, ['1%', '10', '0'])
invalid(2, ['10', '1e-300', '0'])
for (const bad of ['', null, ',1', '1,,2', '1； ，2', '3,', '1 2 NA', '3.2mg', '0x11', '1e500']) invalid(3, [bad])
console.log('三项样本量估算、脱落校正、描述统计与输入校验均通过。')
