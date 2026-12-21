import React, { useMemo, useState } from 'react'
import { BarChart3, TrendingUp, Target, CalendarCheck, Lightbulb, BookOpenCheck, AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react'
import { Card, Btn, Tag, Progress, Empty, StatCard } from './ui.jsx'
import { pct, fmtDate, accuracyOf, SUBJECTS, SUBJECT_COLORS, todayKey } from '../lib/utils.js'
import { pointName } from '../lib/knowledge.js'
import { reviewForecast } from '../lib/srs.js'

function LineChart({ data }) {
  const W = 760, H = 210, pad = 34
  if (!data.length) return null
  const pts = data.map((d, i) => ({ x: pad + (i * (W - 2 * pad)) / Math.max(1, data.length - 1), y: H - pad - (d.rate / 100) * (H - 2 * pad), ...d }))
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      {[0, 25, 50, 75, 100].map((v) => {
        const y = H - pad - (v / 100) * (H - 2 * pad)
        return <g key={v}><line x1={pad} x2={W - pad} y1={y} y2={y} stroke="#eef0f6" /><text x={8} y={y + 4} fontSize="10" fill="#a0a6b9">{v}%</text></g>
      })}
      <path d={`${path} L${pts[pts.length - 1].x},${H - pad} L${pts[0].x},${H - pad} Z`} fill="rgba(91,91,214,.08)" />
      <path d={path} fill="none" stroke="#5b5bd6" strokeWidth="2.5" strokeLinejoin="round" />
      {pts.map((p) => <g key={p.date}><circle cx={p.x} cy={p.y} r="4" fill="#fff" stroke="#5b5bd6" strokeWidth="2" /><title>{p.date} {p.rate}%</title></g>)}
      {pts.map((p, i) => (i % Math.ceil(pts.length / 8) === 0 || i === pts.length - 1) && (
        <text key={p.date + 't'} x={p.x} y={H - 10} fontSize="10" textAnchor="middle" fill="#a0a6b9">{p.date.slice(5)}</text>
      ))}
    </svg>
  )
}

/** 按题目所属科目重算一场练习的记录，避免历史记录里科目字符串不统一 */
function recordForSubject(record, questionMap, subject) {
  if (subject === '全部科目') return { ...record, total: record.total, correct: record.correct }
  const details = (record.details || []).filter((d) => questionMap[d.qid]?.subject === subject)
  if (!details.length) return null
  return {
    ...record,
    total: details.length,
    correct: details.filter((d) => d.correct).length,
    details,
  }
}

function AnswerCalendar({ records, questionMap, scopeLabel }) {
  const today = todayKey()
  const [ym, setYm] = useState(() => today.slice(0, 7))
  const [selected, setSelected] = useState(today)
  const [y, m] = ym.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const daysInMonth = new Date(y, m, 0).getDate()
  const leading = first.getDay()

  const byDate = useMemo(() => {
    const map = {}
    for (const r of records) {
      const cur = map[r.date] || { date: r.date, total: 0, correct: 0, sessions: 0 }
      cur.total += r.total || 0; cur.correct += r.correct || 0; cur.sessions++; map[r.date] = cur
    }
    return map
  }, [records])

  const shift = (n) => {
    const d = new Date(y, m - 1 + n, 1)
    setYm(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  const dayRecords = records.filter((r) => r.date === selected)
  const selectedStat = byDate[selected] || { total: 0, correct: 0, sessions: 0 }
  const cells = []
  for (let i = 0; i < leading; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${ym}-${String(d).padStart(2, '0')}`)

  return (
    <Card className="p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[15px] font-bold">答题日历 · {scopeLabel}</div>
        <div className="flex items-center gap-1">
          <button className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6f7690] hover:bg-[#f2f3fa]" onClick={() => shift(-1)}><ChevronLeft size={16} /></button>
          <span className="min-w-[92px] text-center text-[13px] font-semibold">{y}年{m}月</span>
          <button className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6f7690] hover:bg-[#f2f3fa]" onClick={() => shift(1)}><ChevronRight size={16} /></button>
          <button className="ml-2 text-[12px] font-semibold text-[#5b5bd6] hover:underline" onClick={() => { setYm(today.slice(0, 7)); setSelected(today) }}>回到今天</button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {['日', '一', '二', '三', '四', '五', '六'].map((w) => <div key={w} className="pb-1 text-center text-[11px] font-semibold text-[#a0a6b9]">{w}</div>)}
        {cells.map((date, i) => {
          if (!date) return <div key={'e' + i} />
          const s = byDate[date]
          const rate = s?.total ? pct(s.correct, s.total) : 0
          const bg = !s ? '#f7f8fc' : rate >= 80 ? '#d9f0e2' : rate >= 60 ? '#fdf0d5' : '#f9dada'
          const fg = !s ? '#b9bed0' : rate >= 80 ? '#16803c' : rate >= 60 ? '#a97316' : '#c0393d'
          return (
            <button key={date} onClick={() => setSelected(date)}
              className={`relative flex h-[62px] flex-col items-center justify-center rounded-lg border p-1 text-center transition-all ${selected === date ? 'ring-2 ring-[#5b5bd6] ring-offset-1' : 'hover:shadow-sm'}`}
              style={{ background: bg, borderColor: date === today ? '#5b5bd6' : 'transparent' }}>
              <span className="text-[11px] font-semibold" style={{ color: date === today ? '#5b5bd6' : '#5a6076' }}>{Number(date.slice(8))}</span>
              {s ? <><span className="mt-0.5 text-[13px] font-bold" style={{ color: fg }}>{s.total}题</span><span className="text-[9px]" style={{ color: fg }}>{rate}%</span></> : <span className="mt-1 text-[10px] text-[#c3c7d6]">—</span>}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] text-[#9aa0b5]">
        <span>着色=当日正确率：</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#d9f0e2]" />≥80%</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#fdf0d5]" />60-79%</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#f9dada]" />&lt;60%</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#f7f8fc]" />未练习</span>
      </div>

      <div className="mt-5 border-t border-[#f0f1f6] pt-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-[13px] font-bold">{fmtDate(selected)} 明细</div>
          <span className="text-[11px] text-[#8b91a8]">{selectedStat.sessions} 场 · {selectedStat.total} 题 · 正确率 {pct(selectedStat.correct, selectedStat.total)}%</span>
        </div>
        {dayRecords.length ? (
          <div className="space-y-2">
            {dayRecords.map((r) => {
              const subs = {}
              for (const d of r.details || []) {
                const sub = questionMap[d.qid]?.subject || '未分类'
                const cur = subs[sub] || { c: 0, t: 0 }; cur.t++; if (d.correct) cur.c++; subs[sub] = cur
              }
              const rate = pct(r.correct, r.total)
              return (
                <div key={r.id} className="rounded-lg bg-[#f8f9fd] px-3.5 py-3 text-[12px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag tone="brand">{{ chapter: '章节练习', random: '随机组卷', daily: '每日一练', review: '智能复习', due: '今日待复习', focus: '专项练习', wrong: '错题重刷' }[r.mode] || '练习'}</Tag>
                    <span className="text-[#8b91a8]">{r.time || ''} · {r.total} 题</span>
                    <Tag tone={rate >= 80 ? 'ok' : rate >= 60 ? 'warn' : 'err'} className="ml-auto">{rate}%</Tag>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Object.entries(subs).map(([sub, v]) => <span key={sub} className="rounded-md bg-white px-2 py-1 text-[11px]" style={{ color: SUBJECT_COLORS[sub] || '#8b90a8' }}>{sub} {v.c}/{v.t}</span>)}
                  </div>
                </div>
              )
            })}
          </div>
        ) : <Empty icon={CalendarCheck} title="这天没有练习记录" hint="点选有颜色的日期查看当天明细" />}
      </div>
    </Card>
  )
}

export default function Stats({ questions, records, progressMap, onPractice }) {
  const [range, setRange] = useState(30)
  const [scope, setScope] = useState('全部科目')
  const questionMap = useMemo(() => Object.fromEntries(questions.map((q) => [q.id, q])), [questions])

  const scopedQuestions = useMemo(() => scope === '全部科目' ? questions : questions.filter((q) => q.subject === scope), [questions, scope])
  const scopedProgress = useMemo(() => {
    const ids = new Set(scopedQuestions.map((q) => q.id))
    return Object.fromEntries(Object.entries(progressMap).filter(([id]) => ids.has(id)))
  }, [progressMap, scopedQuestions])

  const scopedRecords = useMemo(() => records
    .map((r) => recordForSubject(r, questionMap, scope))
    .filter(Boolean)
    .sort((a, b) => String(b.date).localeCompare(String(a.date))), [records, questionMap, scope])
  const recent = useMemo(() => scopedRecords.slice(0, range), [scopedRecords, range])

  const acc = accuracyOf(scopedProgress)
  const avg = pct(recent.reduce((s, r) => s + r.correct, 0), recent.reduce((s, r) => s + r.total, 0))
  const totalMin = Math.round(recent.reduce((s, r) => s + r.duration, 0) / 60)

  // 刷题次数量化：每题被练次数分布与人均
  const attemptStats = useMemo(() => {
    const buckets = { zero: 0, one: 0, two: 0, three5: 0, sixPlus: 0 }
    let totalAttempts = 0, practiced = 0, max = 0
    for (const q of scopedQuestions) {
      const n = scopedProgress[q.id]?.attempts || 0
      totalAttempts += n
      if (n > 0) practiced++
      if (n > max) max = n
      if (n === 0) buckets.zero++
      else if (n === 1) buckets.one++
      else if (n === 2) buckets.two++
      else if (n <= 5) buckets.three5++
      else buckets.sixPlus++
    }
    const total = scopedQuestions.length
    return {
      buckets, totalAttempts, practiced, max, total,
      perQuestion: total ? +(totalAttempts / total).toFixed(2) : 0,
      perPracticed: practiced ? +(totalAttempts / practiced).toFixed(2) : 0,
      coverage: pct(practiced, total),
      deepRate: pct(buckets.three5 + buckets.sixPlus, total),
    }
  }, [scopedQuestions, scopedProgress])
  const forecast = useMemo(() => reviewForecast(scopedProgress, 14), [scopedProgress])
  const forecastMax = Math.max(...forecast.map((x) => x.count), 1)

  const byDate = useMemo(() => {
    const map = {}
    for (const r of recent) {
      const cur = map[r.date] || { date: r.date, c: 0, t: 0 }
      cur.c += r.correct; cur.t += r.total; map[r.date] = cur
    }
    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date)).slice(-20).map((d) => ({ date: d.date, rate: pct(d.c, d.t) }))
  }, [recent])

  const byType = useMemo(() => {
    const map = {}
    for (const q of scopedQuestions) {
      const p = progressMap[q.id]
      if (!p?.attempts) continue
      const cur = map[q.typeLabel] || { c: 0, a: 0, n: 0 }
      cur.c += p.correct; cur.a += p.attempts; cur.n++; map[q.typeLabel] = cur
    }
    return Object.entries(map).map(([k, v]) => ({ name: k, rate: pct(v.c, v.a), n: v.n }))
  }, [scopedQuestions, progressMap])

  const weakPoints = useMemo(() => {
    const map = {}
    for (const q of scopedQuestions) {
      const p = progressMap[q.id]
      if (!p?.attempts || !q.knowledgePoints?.length) continue
      for (const id of q.knowledgePoints) {
        const cur = map[id] || { id, c: 0, a: 0, n: 0 }
        cur.c += p.correct; cur.a += p.attempts; cur.n++; map[id] = cur
      }
    }
    return Object.values(map).filter((x) => x.n >= 3).map((x) => ({ ...x, rate: pct(x.c, x.a) })).sort((a, b) => a.rate - b.rate).slice(0, 8)
  }, [scopedQuestions, progressMap])

  const weakChapters = useMemo(() => {
    const map = {}
    for (const q of scopedQuestions) {
      const p = progressMap[q.id]
      if (!p?.attempts) continue
      const key = `${q.subject}|${q.chapterNo}|${q.chapterTitle}`
      const cur = map[key] || { key, subject: q.subject, title: `第${q.chapterNo}章 ${q.chapterTitle}`, c: 0, a: 0 }
      cur.c += p.correct; cur.a += p.attempts; map[key] = cur
    }
    return Object.values(map).filter((x) => x.a >= 3).map((x) => ({ ...x, rate: pct(x.c, x.a) })).sort((a, b) => a.rate - b.rate).slice(0, 6)
  }, [scopedQuestions, progressMap])

  // 章节练习进度：每章题库题数（导入量）与已练题数，按科目分组
  const chapterProgress = useMemo(() => {
    const map = {}
    for (const q of scopedQuestions) {
      const key = `${q.subject}|${q.chapterNo}|${q.chapterTitle}`
      const cur = map[key] || { key, subject: q.subject, no: q.chapterNo, title: q.chapterTitle, total: 0, done: 0, c: 0, a: 0 }
      cur.total++
      if ((progressMap[q.id]?.attempts || 0) > 0) cur.done++
      cur.c += progressMap[q.id]?.correct || 0
      cur.a += progressMap[q.id]?.attempts || 0
      map[key] = cur
    }
    const bySubject = {}
    for (const c of Object.values(map)) {
      c.rate = pct(c.c, c.a)
      c.cover = pct(c.done, c.total)
      ;(bySubject[c.subject] ||= []).push(c)
    }
    for (const s of Object.keys(bySubject)) bySubject[s].sort((a, b) => (a.no || 0) - (b.no || 0))
    return bySubject
  }, [scopedQuestions, progressMap])
  const chapterSubjects = Object.keys(chapterProgress)
  const [chapterSubject, setChapterSubject] = useState('')
  const chapterOptions = scope === '全部科目' ? ['全部科目', ...chapterSubjects] : chapterSubjects
  const activeChapterSubject = chapterOptions.includes(chapterSubject) ? chapterSubject : chapterOptions[0]
  const activeChapters = useMemo(() => activeChapterSubject === '全部科目'
    ? chapterSubjects.flatMap((s) => chapterProgress[s])
    : (chapterProgress[activeChapterSubject] || []), [chapterProgress, activeChapterSubject, chapterSubjects])
  const chapterTotals = useMemo(() => {
    const total = activeChapters.reduce((s, c) => s + c.total, 0)
    const done = activeChapters.reduce((s, c) => s + c.done, 0)
    return { total, done, cover: pct(done, total), chapters: activeChapters.length, finished: activeChapters.filter((c) => c.done >= c.total).length }
  }, [activeChapters])

  // 三科对比：覆盖、正确率、薄弱知识点、到期题
  const subjectOverview = useMemo(() => SUBJECTS.map((s) => {
    const qs = questions.filter((q) => q.subject === s)
    const done = qs.filter((q) => (progressMap[q.id]?.attempts || 0) > 0)
    const c = done.reduce((sum, q) => sum + (progressMap[q.id].correct || 0), 0)
    const a = done.reduce((sum, q) => sum + progressMap[q.id].attempts, 0)
    const weak = Object.values(done.reduce((m, q) => {
      for (const id of q.knowledgePoints || []) {
        const cur = m[id] || { c: 0, a: 0 }
        cur.c += progressMap[q.id].correct || 0; cur.a += progressMap[q.id].attempts; m[id] = cur
      }
      return m
    }, {})).filter((x) => x.a >= 3 && x.c / x.a < 0.7).length
    const due = done.filter((q) => { const p = progressMap[q.id]; return p?.dueAt && p.dueAt <= new Date().toISOString().slice(0, 10) }).length
    return { name: s, total: qs.length, done: done.length, rate: pct(c, a), weak, due, color: SUBJECT_COLORS[s] }
  }), [questions, progressMap])

  // 掌握度分层：同时保留每层题目列表，供点击直达练习
  const mastery = useMemo(() => {
    const groups = { unseen: [], weak: [], learning: [], solid: [] }
    for (const q of scopedQuestions) {
      const p = progressMap[q.id]
      if (!p?.attempts) { groups.unseen.push(q); continue }
      const r = p.correct / p.attempts
      if (r < 0.6) groups.weak.push(q)
      else if (r < 0.8) groups.learning.push(q)
      else groups.solid.push(q)
    }
    const rate = (q) => { const p = progressMap[q.id]; return p?.attempts ? p.correct / p.attempts : 0 }
    for (const key of ['weak', 'learning', 'solid']) groups[key].sort((a, b) => rate(a) - rate(b))
    return {
      unseen: groups.unseen.length, weak: groups.weak.length,
      learning: groups.learning.length, solid: groups.solid.length,
      lists: groups,
    }
  }, [scopedQuestions, progressMap])

  const scopeLabel = scope === '全部科目' ? '全科' : scope
  const advice = useMemo(() => {
    const out = []
    if (!acc.done) return ['还没有作答记录，先完成一组练习，统计才有依据。']
    if (weakPoints.length) out.push(`优先攻克「${pointName(weakPoints[0].id)}」，当前正确率仅 ${weakPoints[0].rate}%（${weakPoints[0].n} 题样本）。`)
    if (weakChapters.length) out.push(`第${weakChapters[0].title.replace(/^第/, '').split('章')[0]}章是${scopeLabel}最薄弱的章节（${weakChapters[0].rate}%），建议回看教材对应章节。`)
    const dueNow = (forecast[0]?.count || 0)
    if (dueNow) out.push(`今天有 ${dueNow} 道题到期，先去「今日待复习」清掉再学新题。`)
    if (scope === '全部科目') {
      const worst = [...subjectOverview].sort((a, b) => a.rate - b.rate)[0]
      const best = [...subjectOverview].sort((a, b) => b.rate - a.rate)[0]
      if (worst && best && worst.total) out.push(`三科中「${best.name}」正确率最高（${best.rate}%），「${worst.name}」最低（${worst.rate}%），时间可适度向弱势科目倾斜。`)
    }
    if (byType.length) {
      const t = [...byType].sort((a, b) => a.rate - b.rate)[0]
      if (t.rate < 70) out.push(`${t.name}正确率 ${t.rate}%，是题型短板，可针对性加练。`)
    }
    if (mastery.weak > mastery.solid) out.push(`掌握不扎实的题（${mastery.weak} 题）多于已掌握的题（${mastery.solid} 题），建议先复习错题本再刷新题。`)
    return out.slice(0, 4)
  }, [scope, scopeLabel, acc.done, weakPoints, weakChapters, forecast, subjectOverview, byType, mastery])

  return (
    <div className="fade-in space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight">学习统计</h1>
          <p className="mt-1 text-[13px] text-[#8a90a6]">按科目诊断掌握情况，把时间花在刀刃上</p>
        </div>
        <select value={range} onChange={(e) => setRange(+e.target.value)}>
          <option value={10}>最近 10 次</option><option value={30}>最近 30 次</option><option value={100}>最近 100 次</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#eceef5] bg-white p-2">
        <span className="px-2 text-[12px] font-semibold text-[#8b91a8]">分析范围</span>
        {['全部科目', ...SUBJECTS].map((s) => (
          <button key={s} onClick={() => setScope(s)} className={`rounded-lg px-3.5 py-2 text-[12px] font-semibold transition-all ${scope === s ? 'bg-[#5b5bd6] text-white shadow-sm' : 'text-[#6f7690] hover:bg-[#f2f3fa]'}`}>{s}</button>
        ))}
        <span className="ml-auto pr-2 text-[11px] text-[#a0a6b9]">当前：{scopedQuestions.length} 题 · 已练 {acc.done} 题</span>
      </div>

      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="text-[15px] font-bold">三科学习对比</div>
          <span className="text-[11px] text-[#9aa0b5]">点击科目切换下方分析</span>
        </div>
        <div className="grid grid-cols-3 gap-4">
          {subjectOverview.map((s) => (
            <button key={s.name} onClick={() => setScope(s.name)} className={`rounded-xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${scope === s.name ? 'border-[#8f8fe8] bg-[#fafaff]' : 'border-[#eceef5]'}`}>
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold" style={{ color: s.color }}>{s.name}</span>
                <span className="text-[11px] text-[#a0a6b9]">{s.done}/{s.total} 题</span>
              </div>
              <div className="mt-2"><Progress value={(s.done / (s.total || 1)) * 100} color={s.color} /></div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-[#6f7690]">
                <span>正确率 <b style={{ color: s.color }}>{s.rate}%</b></span>
                <span>薄弱点 {s.weak}</span>
                <span>今日到期 {s.due}</span>
              </div>
            </button>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-4 gap-4">
        <StatCard icon={CalendarCheck} label="练习场次" value={recent.length} suffix="次" tone="#5b5bd6" hint={scopeLabel} />
        <StatCard icon={Target} label="平均正确率" value={avg} suffix="%" tone="#16a34a" />
        <StatCard icon={TrendingUp} label="累计作答" value={recent.reduce((s, r) => s + r.total, 0)} suffix="题" tone="#0ea5e9" />
        <StatCard icon={BarChart3} label="累计用时" value={totalMin} suffix="分钟" tone="#f59e0b" />
      </div>

      <Card className="p-6">
        <div className="mb-1 flex items-center justify-between">
          <div className="text-[15px] font-bold">刷题次数量化 · {scopeLabel}</div>
          <span className="text-[11px] text-[#9aa0b5]">按每道题被作答的次数统计</span>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#f8f9fd] p-3 text-center"><div className="text-[22px] font-bold text-[#5b5bd6]">{attemptStats.totalAttempts}</div><div className="mt-1 text-[11px] text-[#8b91a8]">累计作答次数</div></div>
          <div className="rounded-xl bg-[#f8f9fd] p-3 text-center"><div className="text-[22px] font-bold text-[#0ea5e9]">{attemptStats.perQuestion}</div><div className="mt-1 text-[11px] text-[#8b91a8]">人均每题刷题次数</div></div>
          <div className="rounded-xl bg-[#f8f9fd] p-3 text-center"><div className="text-[22px] font-bold text-[#16a34a]">{attemptStats.coverage}%</div><div className="mt-1 text-[11px] text-[#8b91a8]">题目覆盖率</div></div>
          <div className="rounded-xl bg-[#f8f9fd] p-3 text-center"><div className="text-[22px] font-bold text-[#f59e0b]">{attemptStats.deepRate}%</div><div className="mt-1 text-[11px] text-[#8b91a8]">深度练习(≥3次)占比</div></div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-x-8 gap-y-3">
          {[
            { k: 'zero', name: '0 次（未刷）', v: attemptStats.buckets.zero },
            { k: 'one', name: '1 次', v: attemptStats.buckets.one },
            { k: 'two', name: '2 次', v: attemptStats.buckets.two },
            { k: 'three5', name: '3-5 次', v: attemptStats.buckets.three5 },
            { k: 'sixPlus', name: '6 次及以上', v: attemptStats.buckets.sixPlus },
          ].map((b) => (
            <div key={b.k}>
              <div className="mb-1.5 flex justify-between text-[12px]">
                <span className="font-semibold">{b.name}</span>
                <span className="text-[#8b91a8]">{b.v} 题 · {pct(b.v, attemptStats.total)}%</span>
              </div>
              <Progress value={pct(b.v, attemptStats.total)} color={b.k === 'zero' ? '#c4c7d6' : b.k === 'sixPlus' ? '#16a34a' : '#5b5bd6'} />
            </div>
          ))}
        </div>
        <div className="mt-4 text-[11px] text-[#9aa0b5]">已练题平均刷题 {attemptStats.perPracticed} 次 · 单题最高 {attemptStats.max} 次</div>
      </Card>

      <Card className="p-6">
        <div className="mb-1 flex items-center justify-between">
          <div className="text-[15px] font-bold">掌握度分布 · {scopeLabel}</div>
          <span className="text-[11px] text-[#9aa0b5]">按题目正确率分层 · 点击卡片直接练这一层</span>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-3">
          {[
            { k: 'unseen', label: '未练习', v: mastery.unseen, color: '#a0a6b9', practice: '未练习的题' },
            { k: 'weak', label: '薄弱 <60%', v: mastery.weak, color: '#e5484d', practice: '薄弱题' },
            { k: 'learning', label: '巩固中 60-80%', v: mastery.learning, color: '#f59e0b', practice: '巩固中的题' },
            { k: 'solid', label: '已掌握 ≥80%', v: mastery.solid, color: '#16a34a', practice: '已掌握的题' },
          ].map((x) => (
            <button key={x.k} disabled={!x.v || !onPractice} onClick={() => onPractice?.(mastery.lists[x.k], `${scopeLabel} · ${x.practice}`)}
              className="rounded-xl bg-[#f8f9fd] p-3 text-center transition-all hover:-translate-y-0.5 hover:shadow-md disabled:cursor-default disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none">
              <div className="text-[24px] font-bold" style={{ color: x.color }}>{x.v}</div>
              <div className="mt-1 text-[11px] text-[#8b91a8]">{x.label}</div>
              <div className="mt-1 text-[10px] text-[#adb3c4]">占 {pct(x.v, scopedQuestions.length)}%</div>
              {!!x.v && <div className="mt-2 text-[10px] font-semibold" style={{ color: x.color }}>点击练习 →</div>}
            </button>
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[15px] font-bold"><BookOpenCheck size={17} className="text-[#5b5bd6]" /> 章节练习进度 · {activeChapterSubject}</div>
          <span className="text-[11px] text-[#9aa0b5]">题库题数 = 该章导入的题目总数</span>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#f8f9fd] p-3 text-center"><div className="text-[22px] font-bold text-[#5b5bd6]">{chapterTotals.total}</div><div className="mt-1 text-[11px] text-[#8b91a8]">题库题数</div></div>
          <div className="rounded-xl bg-[#f8f9fd] p-3 text-center"><div className="text-[22px] font-bold text-[#16a34a]">{chapterTotals.done}</div><div className="mt-1 text-[11px] text-[#8b91a8]">已练题数</div></div>
          <div className="rounded-xl bg-[#f8f9fd] p-3 text-center"><div className="text-[22px] font-bold text-[#0ea5e9]">{chapterTotals.cover}%</div><div className="mt-1 text-[11px] text-[#8b91a8]">练习覆盖率</div></div>
          <div className="rounded-xl bg-[#f8f9fd] p-3 text-center"><div className="text-[22px] font-bold text-[#f59e0b]">{chapterTotals.finished}/{chapterTotals.chapters}</div><div className="mt-1 text-[11px] text-[#8b91a8]">已练完章节</div></div>
        </div>

        {chapterOptions.length > 1 && (
          <div className="mt-5 flex flex-wrap gap-2">
            {chapterOptions.map((s) => (
              <button key={s} onClick={() => setChapterSubject(s)} className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-all ${s === activeChapterSubject ? 'bg-[#5b5bd6] text-white' : 'bg-[#f2f3fa] text-[#6f7690] hover:bg-[#e9eaf5]'}`}>{s}</button>
            ))}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-3">
          {activeChapters.map((c) => (
            <div key={c.key}>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="truncate font-semibold" title={`${c.subject} 第${c.no}章 ${c.title}`}>
                  {activeChapterSubject === '全部科目' && <span className="mr-1 text-[10px] font-normal text-[#9aa0b5]">[{c.subject}]</span>}
                  第{c.no}章 {c.title}
                </span>
                <span className="ml-2 shrink-0 text-[#8b91a8]">{c.done}/{c.total} 题{c.a ? ` · ${c.rate}%` : ''}</span>
              </div>
              <Progress value={c.cover} color={c.cover >= 80 ? '#16a34a' : c.cover >= 40 ? '#0ea5e9' : '#c4c7d6'} />
            </div>
          ))}
        </div>
        {!chapterSubjects.length && <Empty icon={BookOpenCheck} title="暂无章节数据" hint="导入题目后这里会按章节统计题数与练习进度" />}
      </Card>

      <Card className="p-6">
        <div className="mb-4 flex items-center gap-2 text-[15px] font-bold"><Lightbulb size={17} className="text-[#f59e0b]" /> 复习建议 · {scopeLabel}</div>
        <div className="space-y-2.5">
          {advice.map((a, i) => (
            <div key={i} className="flex items-start gap-3 rounded-lg bg-[#fffaf0] px-3.5 py-3 text-[13px] text-[#6b5630]">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#f59e0b] text-[11px] font-bold text-white">{i + 1}</span>
              <span>{a}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-4 text-[15px] font-bold">正确率趋势 · {scopeLabel}</div>
        {byDate.length > 1 ? <LineChart data={byDate} /> : <Empty icon={TrendingUp} title="数据还太少" hint="完成几次练习后即可看到趋势曲线" />}
      </Card>

      <AnswerCalendar records={scopedRecords} questionMap={questionMap} scopeLabel={scopeLabel} />

      <Card className="p-6">
        <div className="mb-1 flex items-center justify-between">
          <div className="text-[15px] font-bold">知识点掌握度 · {scopeLabel}</div>
          <span className="text-[11px] text-[#9aa0b5]">最薄弱 8 个 · 至少作答 3 题才统计</span>
        </div>
        {weakPoints.length ? (
          <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-3">
            {weakPoints.map((p) => (
              <div key={p.id}>
                <div className="mb-1.5 flex justify-between text-[12px]">
                  <span className="font-semibold">{pointName(p.id)}</span>
                  <span className="text-[#8b91a8]">{p.rate}% · {p.n} 题</span>
                </div>
                <Progress value={p.rate} color={p.rate >= 80 ? '#16a34a' : p.rate >= 60 ? '#f59e0b' : '#e5484d'} />
              </div>
            ))}
          </div>
        ) : <Empty icon={Target} title="暂无知识点数据" hint="同一知识点作答满 3 题后，这里会显示掌握度" />}
      </Card>

      <div className="grid grid-cols-2 gap-5">
        <Card className="p-6">
          <div className="mb-4 text-[15px] font-bold">题型掌握情况 · {scopeLabel}</div>
          {byType.length ? <div className="space-y-4">{byType.map((t) => (
            <div key={t.name}>
              <div className="mb-1.5 flex justify-between text-[12px]"><span className="font-semibold">{t.name}</span><span className="text-[#8b91a8]">{t.rate}% · {t.n} 题</span></div>
              <Progress value={t.rate} color={t.rate >= 80 ? '#16a34a' : t.rate >= 60 ? '#f59e0b' : '#e5484d'} />
            </div>
          ))}</div> : <Empty title="暂无数据" />}
        </Card>
        <Card className="p-6">
          <div className="mb-4 text-[15px] font-bold">薄弱章节 TOP 6 · {scopeLabel}</div>
          {weakChapters.length ? <div className="space-y-2.5">{weakChapters.map((c) => (
            <div key={c.key} className="flex items-center gap-3 rounded-lg bg-[#f8f9fd] px-3 py-2.5">
              <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-semibold">{c.title}</div><div className="mt-0.5 text-[11px] text-[#9aa0b5]">{c.subject} · 作答 {c.a} 次</div></div>
              <Tag tone={c.rate >= 80 ? 'ok' : c.rate >= 60 ? 'warn' : 'err'}>{c.rate}%</Tag>
            </div>
          ))}</div> : <Empty icon={Target} title="暂无薄弱章节" hint="作答满 3 次的章节才会纳入统计" />}
        </Card>
      </div>

      <Card className="p-6">
        <div className="mb-1 flex items-center justify-between">
          <div className="text-[15px] font-bold">未来 14 天复习量 · {scopeLabel}</div>
          <span className="text-[11px] text-[#9aa0b5]">按当前到期日统计</span>
        </div>
        <div className="mt-4 flex h-24 items-end gap-1.5">
          {forecast.map((x) => (
            <div key={x.date} className="group flex h-full flex-1 flex-col items-center justify-end">
              <div className="relative w-full flex-1 flex items-end">
                <div className="w-full rounded-t bg-[#9b9bf0] transition-all" style={{ height: `${Math.max(3, (x.count / forecastMax) * 100)}%`, opacity: x.count ? 1 : .25 }} />
                {x.count > 0 && <div className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 rounded bg-[#262b45] px-1 py-0.5 text-[10px] text-white opacity-0 group-hover:opacity-100">{x.count}题</div>}
              </div>
              <div className="mt-1 text-[9px] text-[#a0a6b9]">{x.date.slice(5).replace('-', '/')}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-3 text-[15px] font-bold">历史成绩 · {scopeLabel}</div>
        {recent.length ? (
          <div className="scroll-thin max-h-[360px] overflow-y-auto">
            <table className="w-full text-[12px]">
              <thead><tr className="border-b border-[#eef0f6] text-left text-[#8b91a8]">
                <th className="py-2">日期</th><th>模式</th><th>科目范围</th><th>题数</th><th>正确</th><th>正确率</th><th>用时</th>
              </tr></thead>
              <tbody className="divide-y divide-[#f2f3f8]">
                {recent.map((r, i) => (
                  <tr key={r.id + i}>
                    <td className="py-2.5">{fmtDate(r.date)} {r.time || ''}</td>
                    <td>{{ chapter: '章节练习', random: '随机组卷', daily: '每日一练', review: '智能复习', due: '今日待复习', wrong: '错题重刷' }[r.mode] || r.mode}</td>
                    <td>{scope === '全部科目' ? (r.subject || '全部') : scope}</td>
                    <td>{r.total}</td><td>{r.correct}</td>
                    <td><Tag tone={pct(r.correct, r.total) >= 80 ? 'ok' : pct(r.correct, r.total) >= 60 ? 'warn' : 'err'}>{pct(r.correct, r.total)}%</Tag></td>
                    <td>{Math.floor(r.duration / 60)}分{r.duration % 60}秒</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon={BarChart3} title="暂无成绩记录" hint="完成一组练习后这里会显示历史成绩" />}
      </Card>
    </div>
  )
}
