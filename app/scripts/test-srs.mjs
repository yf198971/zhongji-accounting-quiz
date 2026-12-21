// Node 回归脚本：验证 SM-2 间隔、错题重置、到期队列与 30 天预测。
// 运行：npm run build:srs && node scripts/test-srs.mjs
import assert from 'node:assert/strict'
import { gradeOf, schedule, migrateProgress, buildReviewQueue, dueCount, reviewForecast } from '../../work/srstest/srs.mjs'

function assertClose(actual, expected, msg) {
  assert.ok(Math.abs(actual - expected) <= 1, `${msg}: ${actual} 与 ${expected} 偏差过大`)
}

let p = {}
const intervals = []
for (const g of [5, 5, 5, 5]) { p = schedule(p, g, '2026-12-14'); intervals.push(p.interval) }
assert.equal(p.reps, 4)
assert.deepEqual(intervals, [1, 6, 15, 38], '全对间隔应为 1/6/15/38 天')
assertClose(p.interval, 38, '第四次全对间隔')
assert.equal(p.ease, 2.5)

const bad = schedule(p, 2, '2026-12-15')
assert.equal(bad.reps, 0)
assert.equal(bad.interval, 1)
assert.equal(bad.lapses, 1)
assert.equal(bad.ease, 2.3)

const partial = schedule(bad, gradeOf({ correct: false, partial: true }), '2026-12-16')
assert.equal(partial.reps, 1)
assert.equal(partial.interval, 1)

const migrated = migrateProgress({ qid: 'q1', attempts: 4, correct: 3, wrongCount: 1 }, '2026-12-14', 'q1')
assert.equal(migrated.reps, 2)
assert.equal(migrated.interval, 6)
assert.equal(migrated.lapses, 1)

const questions = Array.from({ length: 20 }, (_, i) => ({ id: `q${i}`, knowledgePoints: [`KP${i}`] }))
const progressMap = {
  q0: { attempts: 3, correct: 1, dueAt: '2026-12-10' },
  q1: { attempts: 1, correct: 0, dueAt: '2026-12-13' },
}
assert.equal(dueCount(progressMap, '2026-12-14'), 2)
const queue = buildReviewQueue({ questions, progressMap, count: 6, today: '2026-12-14' })
assert.equal(queue.length, 6)
assert.equal(queue[0].id, 'q0')
assert.ok(queue.some((q) => q.id === 'q2'), '应包含新题补位')

const forecast = reviewForecast(progressMap, 14, '2026-12-14')
assert.equal(forecast.length, 14)
assert.ok(forecast.every((x) => typeof x.count === 'number'))

console.log('SRS 回归测试通过：间隔序列 1/6/15/38 天，答错归零，半分按 3 级，队列与预测正常')
