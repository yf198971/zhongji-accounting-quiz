import { dateOffset, todayKey } from './utils.js'

export const SRS_DEFAULT = {
  reps: 0, interval: 0, ease: 2.5, dueAt: '', lapses: 0, lastGrade: 0, lastSrsAt: '',
}

/** 把判分结果映射为 SM-2 等级：全对 5 / 多选半分 3 / 错 2 */
export function gradeOf(result) {
  if (result?.correct) return 5
  if (result?.partial) return 3
  return 2
}

/** 老进度迁移：根据历史作答粗估初始 SM-2 状态，避免到期日全部堆在第一天 */
export function migrateProgress(entry, today = todayKey(), qid = '') {
  if (entry?.reps != null && entry?.dueAt) return entry
  const attempts = entry?.attempts || 0
  const correct = entry?.correct || 0
  const wrong = entry?.wrongCount || 0
  const rate = attempts ? correct / attempts : 0
  let spread = 0
  if (qid) for (let i = 0; i < qid.length; i++) spread = (spread * 31 + qid.charCodeAt(i)) % 997
  const reps = correct >= 3 ? 2 : correct >= 1 ? 1 : 0
  const interval = reps === 2 ? 6 : reps === 1 ? 1 : 0
  const ease = Math.max(1.3, Math.min(2.5, 2.5 - Math.min(0.5, wrong * 0.05)))
  const dueAt = attempts === 0 ? today : (reps === 0 ? today : dateOffset(spread % 7, today))
  return {
    ...entry, ...SRS_DEFAULT,
    reps, interval, ease, lapses: wrong, dueAt,
    lastGrade: attempts ? (rate >= 0.8 ? 5 : rate >= 0.5 ? 3 : 2) : 0,
  }
}

/** SM-2-lite 排期 */
export function schedule(prev = {}, grade, today = todayKey()) {
  const p = { ...SRS_DEFAULT, ...prev }
  const ease = Math.max(1.3, Math.min(2.5, p.ease || 2.5))
  let reps, interval, nextEase
  if (grade >= 3) {
    reps = (p.reps || 0) + 1
    nextEase = Math.max(1.3, Math.min(2.5, ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))))
    if (reps === 1) interval = 1
    else if (reps === 2) interval = 6
    else interval = Math.max(1, Math.round((p.interval || 6) * ease))
  } else {
    reps = 0
    interval = 1
    nextEase = Math.max(1.3, ease - 0.2)
  }
  interval = Math.min(365, interval)
  return {
    ...p,
    reps,
    interval,
    ease: Number(nextEase.toFixed(2)),
    lapses: grade >= 3 ? (p.lapses || 0) : (p.lapses || 0) + 1,
    lastGrade: grade,
    lastSrsAt: new Date().toISOString(),
    dueAt: dateOffset(interval, today),
  }
}

function daysBetween(from, to) {
  if (!from || !to) return 999
  return Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000)
}

/** 知识点薄弱度：样本>=3 且正确率<70% 的知识点优先 */
export function weakPointScores(questions, progressMap) {
  const agg = {}
  for (const q of questions) {
    const p = progressMap[q.id]
    if (!p?.attempts || !q.knowledgePoints?.length) continue
    for (const id of q.knowledgePoints) {
      const a = agg[id] || { attempts: 0, correct: 0 }
      a.attempts += p.attempts
      a.correct += p.correct || 0
      agg[id] = a
    }
  }
  const out = {}
  for (const [id, a] of Object.entries(agg)) {
    if (a.attempts >= 3) {
      const rate = a.correct / a.attempts
      if (rate < 0.7) out[id] = Number((0.7 - rate).toFixed(3))
    }
  }
  return out
}

function hashSort(qid) {
  let h = 0
  for (let i = 0; i < String(qid).length; i++) h = (h * 33 + String(qid).charCodeAt(i)) >>> 0
  return h
}

/**
 * 智能复习队列：到期优先 + 薄弱知识点加权 + 新题补位。
 * 随机模式仍走 pickLRU，不受本函数影响。
 */
export function buildReviewQueue({ questions, progressMap, count = 20, today = todayKey(), settings = {}, exclude = [] }) {
  const ex = new Set(exclude)
  const weak = weakPointScores(questions, progressMap)
  const ratio = settings.reviewRatio ?? 0.7
  const newQuota = settings.dailyNewQuota ?? 4
  const now = Date.now()

  const items = questions.filter((q) => !ex.has(q.id)).map((q, i) => {
    const p = progressMap[q.id]
    const overdue = p?.dueAt ? Math.max(0, daysBetween(p.dueAt, today)) : 0
    const due = !!p?.attempts && !!p?.dueAt && overdue > 0
    const isNew = !p?.attempts
    const weakScore = Math.max(0, ...(q.knowledgePoints || []).map((id) => weak[id] || 0))
    const recent = p?.lastAt && now - new Date(p.lastAt).getTime() < 30 * 60000
    return { q, i, due, overdue, isNew, weakScore, recent, hash: hashSort(q.id) }
  })

  const clean = items.filter((x) => !x.recent)
  const dueList = clean.filter((x) => x.due).sort((a, b) => b.overdue - a.overdue || b.weakScore - a.weakScore || a.hash - b.hash)
  const weakList = clean.filter((x) => !x.due && !x.isNew && x.weakScore > 0).sort((a, b) => b.weakScore - a.weakScore || a.hash - b.hash)
  const newList = clean.filter((x) => x.isNew).sort((a, b) => a.hash - b.hash)
  const fillList = clean.filter((x) => !x.due && !x.isNew && !x.weakScore).sort((a, b) => a.hash - b.hash)

  const targetDue = Math.round(count * ratio)
  const targetWeak = Math.max(1, Math.round(count * 0.15))
  const picked = []
  const seen = new Set()
  const add = (arr, limit) => {
    let n = 0
    for (const x of arr) {
      if (n >= limit || picked.length >= count) break
      if (seen.has(x.q.id)) continue
      seen.add(x.q.id); picked.push(x.q); n++
    }
  }
  add(dueList, targetDue)
  add(weakList, targetWeak)
  add(newList, newQuota)
  add(dueList, count)
  add(weakList, count)
  add(fillList, count)
  add(items.filter((x) => x.recent), count)
  return picked.slice(0, count)
}

/**
 * 今日待复习队列：只含真正到期（dueAt <= 今天）且做过的题，按逾期越久越靠前。
 * 不补新题、不补薄弱题——用于「今日待复习」卡片一键直达。
 */
export function buildDueQueue({ questions, progressMap, count = 20, today = todayKey(), exclude = [] }) {
  const ex = new Set(exclude)
  const now = Date.now()
  return questions.filter((q) => !ex.has(q.id)).map((q, i) => {
    const p = progressMap[q.id]
    const overdue = p?.attempts && p?.dueAt ? daysBetween(p.dueAt, today) : -1
    const recent = p?.lastAt && now - new Date(p.lastAt).getTime() < 30 * 60000
    return { q, i, overdue, recent }
  }).filter((x) => x.overdue >= 0 && !x.recent)
    .sort((a, b) => b.overdue - a.overdue || a.i - b.i)
    .slice(0, count)
    .map((x) => x.q)
}

/** 未来 N 天复习量预测 */
export function reviewForecast(progressMap, days = 14, today = todayKey()) {
  const out = Array.from({ length: days }, (_, i) => ({ date: dateOffset(i, today), count: 0 }))
  const index = Object.fromEntries(out.map((x, i) => [x.date, i]))
  for (const p of Object.values(progressMap || {})) {
    if (!p?.dueAt) continue
    const i = index[p.dueAt]
    if (i != null) out[i].count++
  }
  return out
}

export function dueCount(progressMap, today = todayKey(), validIds = null) {
  return Object.values(progressMap || {}).filter((p) =>
    p?.attempts && p?.dueAt && p.dueAt <= today && (!validIds || validIds.has(p.qid))
  ).length
}
