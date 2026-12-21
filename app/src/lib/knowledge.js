import KNOWLEDGE_MAP from '../data/knowledge-map.json'

export const KNOWLEDGE = KNOWLEDGE_MAP
export const KNOWLEDGE_LIST = (() => {
  const out = []
  for (const [subject, chapters] of Object.entries(KNOWLEDGE_MAP.subjects)) {
    for (const [no, chapter] of Object.entries(chapters)) {
      for (const p of chapter.points) {
        out.push({ ...p, subject, chapterNo: +no, chapterTitle: chapter.title, label: `${p.name}` })
      }
    }
  }
  return out
})()

export const KNOWLEDGE_BY_ID = Object.fromEntries(KNOWLEDGE_LIST.map((p) => [p.id, p]))

export function pointName(id) {
  return KNOWLEDGE_BY_ID[id]?.name || id
}

export function pointNames(ids = []) {
  return ids.map(pointName)
}

export function pointsOfSubject(subject) {
  return KNOWLEDGE_LIST.filter((p) => p.subject === subject && p.chapterNo > 0 && !p.id.endsWith('-99'))
}

function scorePoint(point, stem, opts, explain) {
  let score = 0
  for (const alias of point.aliases || []) {
    if (!alias) continue
    if (stem.includes(alias)) score += 3
    if (opts.includes(alias)) score += 1
    if (explain.includes(alias)) score += 1
  }
  return score
}

/** 自动判断题目知识点：本章优先 → 全科回退 → 章节/科目综合兜底 */
export function autoTagQuestion(q) {
  const subject = q.subject || ''
  const chapters = KNOWLEDGE_MAP.subjects[subject]
  if (!chapters) return []
  const chapterKey = String(q.chapterNo || 0)
  const chapter = chapters[chapterKey]
  const stem = String(q.stem || '')
  const opts = (q.options || []).map((o) => o.text || '').join(' ')
  const explain = String(q.explain || '')
  const rank = (points) => points
    .map((p) => ({ id: p.id, score: scorePoint(p, stem, opts, explain) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))

  let scored = rank(chapter ? chapter.points : [])
  if (!scored.length) {
    const all = Object.entries(chapters)
      .filter(([no]) => no !== '0')
      .flatMap(([, ch]) => ch.points)
      .filter((p) => !p.id.endsWith('-99'))
    scored = rank(all)
  }
  if (!scored.length) return [(chapter || chapters['0']).points.slice(-1)[0].id]
  const top = scored[0].score
  return scored.filter((x) => x.score >= Math.max(1, top * 0.6)).slice(0, 2).map((x) => x.id)
}
