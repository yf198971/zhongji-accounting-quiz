export const SUBJECTS = ['中级会计实务', '经济法', '财务管理']
export const SUBJECT_COLORS = {
  中级会计实务: '#5b5bd6', 经济法: '#e08a3c', 财务管理: '#1f9d8b', 未分类: '#8b90a8',
}
export const TYPE_LABELS = {
  judge: '判断题', single: '单选题', multi: '多选题', indefinite: '不定项',
  calculation: '计算分析', comprehensive: '综合题', short: '简答题',
}

export function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function dateOffset(days, base = new Date()) {
  const d = new Date(base)
  d.setDate(d.getDate() + days)
  return todayKey(d)
}

export function fmtDate(s) {
  if (!s) return '-'
  const [y, m, d] = s.split('-')
  return `${y}/${m}/${d}`
}

export function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

export function seededShuffle(arr, seed) {
  const a = [...arr]
  let s = hash(String(seed)) || 1
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function maxScore(q) {
  if (q.type === 'multi') return 2
  return 1
}

export function judgeAnswer(q, userAnswer, multiPartial = true) {
  if (q.answerKind === 'text') {
    const ok = userAnswer === 'known'
    return { correct: ok, partial: false, score: ok ? 1 : 0, max: 1 }
  }
  const ans = String(q.answer || '').split('').sort().join('')
  // 数组（多选勾选）与字符串（单选/判断）统一按字符排序，避免选项顺序影响「全对」判定
  const got = (Array.isArray(userAnswer) ? [...userAnswer] : String(userAnswer || '').split('')).sort().join('')
  const correct = got === ans
  const max = maxScore(q)
  if (correct) return { correct: true, partial: false, score: max, max }
  // 漏选半分：所选的每一项都必须是正确项（用户答案是正确答案的真子集），且至少选了一项。
  // 只要含有任何一个错选项，就走 0 分分支——机考规则中错选/多选一律不得分。
  if (multiPartial && q.type === 'multi' && got && got.split('').every((c) => ans.includes(c))) {
    return { correct: false, partial: true, score: max / 2, max }
  }
  return { correct: false, partial: false, score: 0, max }
}

export function answerText(q) {
  if (q.answerKind === 'text') return q.answer || '见解析'
  return q.answer
}

export function pickLRU(pool, progressMap, n, exclude = []) {
  const ex = new Set(exclude)
  const scored = pool.map((q, i) => {
    const p = progressMap[q.id]
    const last = p?.lastAt ? new Date(p.lastAt).getTime() : 0
    return { q, last, i, penal: ex.has(q.id) ? 1 : 0 }
  })
  scored.sort((a, b) => (a.penal - b.penal) || (a.last - b.last) || (a.i - b.i))
  return scored.slice(0, n).map((x) => x.q)
}

export function pct(a, b) { return b ? Math.round((a / b) * 100) : 0 }

export function formatDuration(sec) {
  const m = Math.floor(sec / 60), s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function accuracyOf(progress) {
  const arr = Object.values(progress || {})
  const done = arr.filter((p) => p.attempts > 0)
  const c = done.reduce((s, p) => s + (p.correct || 0), 0)
  const a = done.reduce((s, p) => s + (p.attempts || 0), 0)
  return { done: done.length, correct: c, attempts: a, rate: pct(c, a) }
}
