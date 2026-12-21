// Node 回归脚本：验证多选题判分（全对 / 漏选半分 / 错选 0 分 / 开关关闭）。
// 运行：npm run build:judge && node scripts/test-judge.mjs
import assert from 'node:assert/strict'
import { judgeAnswer } from '../../work/judgetest/utils.mjs'

const multi = { type: 'multi', answer: 'ABD' }
const check = (userAnswer, partial, expected, label) => {
  const r = judgeAnswer(multi, userAnswer, partial)
  assert.equal(r.score, expected.score, `${label}: 得分应为 ${expected.score}，实际 ${r.score}`)
  assert.equal(r.correct, expected.correct, `${label}: correct`)
  assert.equal(r.partial, expected.partial, `${label}: partial`)
}

// —— 开关开启：漏选得一半分 ——
check(['A', 'B', 'D'], true, { score: 2, correct: true, partial: false }, '全对')
check(['D', 'B', 'A'], true, { score: 2, correct: true, partial: false }, '全对（乱序）')
check(['A', 'B'], true, { score: 1, correct: false, partial: true }, '纯漏选 AB')
check(['A'], true, { score: 1, correct: false, partial: true }, '纯漏选 A')
check(['D'], true, { score: 1, correct: false, partial: true }, '纯漏选 D')

// —— 任何错选一律 0 分（v1.5.1 修复重点）——
check(['A', 'B', 'C'], true, { score: 0, correct: false, partial: false }, '漏选 D + 错选 C（用户举例 ABC）')
check(['A', 'B', 'C', 'D'], true, { score: 0, correct: false, partial: false }, '含全部正确项但多错选 C')
check(['A', 'C'], true, { score: 0, correct: false, partial: false }, '漏选 + 错选 AC')
check(['C'], true, { score: 0, correct: false, partial: false }, '纯错选 C')
check([], true, { score: 0, correct: false, partial: false }, '未作答')

// —— 开关关闭：只有全对才得分 ——
check(['A', 'B'], false, { score: 0, correct: false, partial: false }, '关闭后半分：漏选 AB')
check(['A', 'B', 'C', 'D'], false, { score: 0, correct: false, partial: false }, '关闭后半分：多选 ABCD')
check(['A', 'B', 'D'], false, { score: 2, correct: true, partial: false }, '关闭后半分：全对仍满分')

// —— 单选题 / 判断题 / 文本题不受多选规则影响 ——
const single = judgeAnswer({ type: 'single', answer: 'A' }, ['A'], true)
assert.deepEqual([single.score, single.correct, single.partial], [1, true, false], '单选全对')
const singleWrong = judgeAnswer({ type: 'single', answer: 'A' }, ['B'], true)
assert.equal(singleWrong.score, 0, '单选答错')
const judge = judgeAnswer({ type: 'judge', answer: 'Y' }, ['Y'], true)
assert.equal(judge.score, 1, '判断题 Y 全对')
const text = judgeAnswer({ answerKind: 'text', type: 'calculation' }, 'known', true)
assert.equal(text.score, 1, '文本题已掌握')
const textBad = judgeAnswer({ answerKind: 'text', type: 'calculation' }, 'unknown', true)
assert.equal(textBad.score, 0, '文本题未掌握')

// —— 字符串形式的答案也不受顺序影响 ——
assert.equal(judgeAnswer(multi, 'DBA', true).score, 2, '字符串答案乱序全对')
assert.equal(judgeAnswer(multi, 'BA', true).score, 1, '字符串答案漏选半分')

// —— 不定项题保持「全对才得分」，不受漏选半分开关影响 ——
const indefinite = judgeAnswer({ type: 'indefinite', answer: 'ABD' }, ['A', 'B'], true)
assert.equal(indefinite.score, 0, '不定项漏选仍为 0 分')

console.log('判分回归通过：全对 2 分 / 纯漏选 1 分 / 含错选 0 分 / 未作答 0 分 / 开关关闭仅全对得分 / 单选判断文本题不受影响')
