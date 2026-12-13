// node tests/buddy-survey.cjs
const assert = require('node:assert/strict');
const { designs, create } = require('../nursebuddy/lib/survey');
const office = require('../nursebuddy/lib/office');
const JSZip = require('../src/vendor/jszip.js');

function check(result) {
  const { paragraphs, rows } = result;
  assert(paragraphs.every(line => typeof line === 'string' && line.trim() && !/[\r\n]/.test(line)));
  assert.match(paragraphs[0], /^## /);
  const text = paragraphs.join('\n');
  assert.match(text, /自编/);
  assert.match(text, /不作疾病筛查/);
  assert.match(text, /信效度/);
  assert.match(text, /缺失码/);
  assert(rows.length >= 11);
  assert.equal(rows[0][0], '题号');
  const fields = rows.slice(1);
  assert.equal(new Set(fields.map(row => row[0])).size, fields.length);
  assert.equal(new Set(fields.map(row => row[1])).size, fields.length);
  fields.forEach(row => {
    assert.equal(row.length, rows[0].length);
    assert(row.every(value => typeof value === 'string' && value.trim()));
    assert.match(row[1], /^[a-z][a-z0-9_]*$/);
    const lines = paragraphs.filter(line => line.startsWith(row[0] + '　'));
    assert.equal(lines.length, 1, row[0]);
    assert(lines[0].includes(row[2]));
    if (row[3] === '单选') {
      const options = row[4].split('，');
      assert.equal((lines[0].match(/□/g) || []).length, options.length);
      options.forEach((entry, i) => {
        assert(entry.startsWith(i + '='));
        assert(lines[0].includes('□ ' + entry.slice(entry.indexOf('=') + 1)));
      });
    }
    if (/^[BC]0$/.test(row[0])) {
      assert.match(lines[0], /跳至/);
      const followers = fields.filter(item => item[6].startsWith(row[1] + ' '));
      assert.equal(followers.length, 3);
      assert(followers.every(item => item[5].includes('-7') && item[7].includes(row[1])));
    }
  });
  return fields.map(row => row[1]);
}

assert.equal(designs.length, 4);
assert.equal(new Set(designs).size, 4);
const subjects = [
  '睡眠', '疼痛', '压疮', '跌倒', '日常生活活动', '职业倦怠', '护理缺失', '心理压力',
  '焦虑', '抑郁', '幸福感', '照护负担', '自我感受负担', '经济毒性', '症状群', '疾病不确定感',
  '出院准备度', '延续性护理', '健康教育', '用药依从性', '患者激活', '社会支持', '患者体验',
  '血糖监测', '康复训练', '营养', '静脉输液', 'PICC', '手卫生', '心理韧性'
];
for (const subject of subjects) {
  const keys = check(create('研究项目', '参与者', subject, 0));
  assert(!keys.includes('experience_1'), subject);
}
designs.forEach((design, i) => {
  const args = ['睡眠与术后恢复', '住院患者', '睡眠、疼痛'];
  const result = create(...args, design);
  assert.deepEqual(create(...args, i), result);
  assert.deepEqual(create(...args, String(i)), result);
  const keys = check(result);
  assert(keys.includes('sleep_days') && keys.includes('pain_days'));
  assert.equal(keys.includes('visit'), i !== 0);
  assert.equal(keys.includes('elapsed_days'), i !== 0);
  assert.equal(keys.includes('arm'), i === 2);
  assert(result.paragraphs.join('').includes(design));
});
assert(check(create()).includes('experience_1'));
const night = create('住院患者睡眠质量及其影响因素', '成人住院患者', '睡眠质量与夜间疼痛', 0);
assert(check(night).includes('night_pain_days'));
assert.match(night.paragraphs.join(''), /夜间因疼痛从睡眠中醒来/);
assert.doesNotMatch(night.paragraphs.join(''), /因疼痛而暂停手头的活动/);
assert(check(create('护士职业倦怠', '病区护士', '影响因素', 9)).includes('work_1'));
assert(check(create('护理研究', '成人', '饮食与社会支持及生活质量')).includes('diet_1'));
assert.match(create('护理研究', '成人', '饮食与社会支持及生活质量').paragraphs.join(''), /未纳入/);

async function testExport() {
  const result = create('研究<&>\n## 意外标题', '护士 13812345678', '职业倦怠与心理压力', 3);
  check(result);
  assert(!JSON.stringify(result).includes('13812345678'));
  const options = { base64: true, checkCRC32: true };
  const doc = await JSZip.loadAsync(office.word('问卷', result.paragraphs), options);
  const book = await JSZip.loadAsync(office.sheet('变量表', result.rows), options);
  const word = await doc.file('word/document.xml').async('string');
  const sheet = await book.file('xl/worksheets/sheet1.xml').async('string');
  assert.match(word, /研究&lt;&amp;&gt;/);
  assert.match(word, /Heading1/);
  assert.match(word, /□/);
  assert.match(sheet, /&lt;&amp;&gt;/);
  assert.doesNotMatch(sheet, /<f>/);
  for (const row of result.rows.slice(1)) assert(sheet.includes('>' + row[1] + '<'));
  console.log('Survey OK: ' + subjects.length + ' topic cases, 4 designs, skip rules, DOCX and XLSX.');
}
testExport().catch(error => { console.error(error); process.exitCode = 1; });
