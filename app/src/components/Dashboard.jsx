import React from 'react'
import { BookOpenCheck, Target, TrendingUp, AlertTriangle, ArrowRight, CalendarDays, Dices, Layers3, Flame, Play } from 'lucide-react'
import { Card, Btn, Tag, Progress, StatCard, Empty } from './ui.jsx'
import { SUBJECTS, SUBJECT_COLORS, pct, fmtDate, dateOffset, accuracyOf, todayKey } from '../lib/utils.js'

export default function Dashboard({ questions, progressMap, records, daily, settings, srsDue = 0, onStart, onNavigate, session, onResume, onDiscardSession }) {
  const prog = Object.values(progressMap)
  const acc = accuracyOf(progressMap)
  const wrongCount = prog.filter((p) => p.inWrongBook).length
  const today = todayKey()
  const todayDaily = daily.find((d) => d.date === today)
  const dailyDone = todayDaily ? (todayDaily.doneIds || []).length : 0
  const dailyTotal = settings.dailyCount || 20

  const days = Array.from({ length: 7 }, (_, i) => dateOffset(i - 6))
  const dayData = days.map((d) => {
    const rs = records.filter((r) => r.date === d)
    const c = rs.reduce((s, r) => s + r.correct, 0)
    const t = rs.reduce((s, r) => s + r.total, 0)
    return { d, total: t, rate: pct(c, t) }
  })
  const maxBar = Math.max(...dayData.map((x) => x.total), 1)

  const subjectStats = SUBJECTS.map((s) => {
    const all = questions.filter((q) => q.subject === s)
    const done = all.filter((q) => (progressMap[q.id]?.attempts || 0) > 0)
    const c = done.reduce((sum, q) => sum + (progressMap[q.id].correct || 0), 0)
    const a = done.reduce((sum, q) => sum + progressMap[q.id].attempts, 0)
    return { name: s, total: all.length, done: done.length, rate: pct(c, a), color: SUBJECT_COLORS[s] }
  })

  const recent = [...records].sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date))).slice(0, 5)

  return (
    <div className="fade-in space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight">学习总览</h1>
          <p className="mt-1 text-[13px] text-[#8a90a6]">今天也向中级会计更近一步 · 共 {questions.length.toLocaleString()} 道精讲班题目</p>
        </div>
        <Tag tone="brand"><Flame size={13} /> 连续打卡 {settings.streak || 0} 天</Tag>
      </div>

      {session?.qids?.length > 0 && (
        <Card className="flex flex-wrap items-center gap-4 border-[#c9c9f8] bg-gradient-to-r from-[#f5f5ff] to-[#fbfbff] p-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#e4e4ff] text-[#5b5bd6]"><Play size={22} fill="currentColor" /></div>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-bold">继续上次练习</div>
            <div className="mt-1 text-[12px] text-[#8b91a8]">{session.title || '未完成的练习'} · 已作答 {Object.keys(session.answers || {}).length} / {session.qids.length} 题 · 用时 {Math.floor((session.elapsed || 0) / 60)} 分 {(session.elapsed || 0) % 60} 秒</div>
          </div>
          <div className="flex items-center gap-2">
            <Btn onClick={onResume}><Play size={15} /> 继续作答</Btn>
            <Btn variant="ghost" onClick={() => { if (window.confirm('放弃这次未完成的练习现场？题目进度不会删除。')) onDiscardSession?.() }}>放弃</Btn>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-4 gap-4">
        <StatCard icon={BookOpenCheck} label="题库总量" value={questions.length.toLocaleString()} suffix="题" tone="#5b5bd6" hint={`3 个科目 · ${new Set(questions.map(q => q.chapterNo + q.subject)).size} 个章节`} />
        <StatCard icon={Target} label="已练习题目" value={acc.done} suffix="题" tone="#0ea5e9" hint={`累计作答 ${acc.attempts} 次`} />
        <StatCard icon={TrendingUp} label="总正确率" value={acc.rate} suffix="%" tone="#16a34a" hint={`答对 ${acc.correct} 次`} />
        <StatCard icon={AlertTriangle} label={settings.srsEnabled === false ? '错题待复习' : '今日待复习'} value={settings.srsEnabled === false ? wrongCount : srsDue} suffix="题" tone="#f59e0b" hint={settings.srsEnabled === false ? '点击进入错题本' : '点击进入，只练今天到期的题'} onClick={() => settings.srsEnabled === false ? onNavigate('wrong') : onStart('due')} />
      </div>

      <div className="grid grid-cols-[1.15fr_.85fr] gap-5">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[15px] font-bold">{settings.srsEnabled === false ? '今日一练' : '今日复习'}</div>
              <div className="mt-1 text-[12px] text-[#9298ad]">每天 {dailyTotal} 题，{settings.srsEnabled === false ? '保持手感' : `其中约 ${srsDue} 题按间隔到期`}</div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eeefff] text-[#5b5bd6]"><CalendarDays size={19} /></div>
          </div>
          <div className="mt-5 flex items-center gap-4">
            <div className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-full" style={{ background: `conic-gradient(#5b5bd6 ${(dailyDone / dailyTotal) * 360}deg, #eceefa 0)` }}>
              <div className="flex h-[62px] w-[62px] flex-col items-center justify-center rounded-full bg-white">
                <span className="text-[19px] font-bold">{dailyDone}</span>
                <span className="text-[10px] text-[#9aa0b5]">/ {dailyTotal}</span>
              </div>
            </div>
            <div className="flex-1">
              <div className="text-[13px] font-semibold">{dailyDone >= dailyTotal ? '今日任务已完成 🎉' : `还差 ${dailyTotal - dailyDone} 题完成今日目标`}</div>
              <div className="mt-1.5 text-[12px] text-[#9298ad]">{settings.srsEnabled === false ? '题目按「最久未做」优先生成，答过的题会自动减少出现' : '到期题优先，薄弱知识点加权，新题补位；随机组卷仍保留旧模式'}</div>
              <Btn className="mt-3" onClick={() => onStart('daily')}>{dailyDone >= dailyTotal ? '再练一组' : '开始今日练习'} <ArrowRight size={15} /></Btn>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-3 border-t border-[#f0f1f6] pt-4">
            <Btn variant="soft" onClick={() => onStart('chapter')}><Layers3 size={15} /> 章节练习</Btn>
            {settings.srsEnabled !== false && <Btn variant="soft" onClick={() => onStart('review')}><Target size={15} /> 智能复习</Btn>}
            <Btn variant="soft" onClick={() => onStart('random')}><Dices size={15} /> 随机组卷</Btn>
            <Btn variant="soft" onClick={() => onNavigate('wrong')}><BookOpenCheck size={15} /> 复习错题</Btn>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div className="text-[15px] font-bold">近 7 日练习</div>
            <span className="text-[12px] text-[#9298ad]">题数 / 正确率</span>
          </div>
          <div className="mt-5 flex h-[150px] items-end justify-between gap-2">
            {dayData.map((d) => (
              <div key={d.d} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <div className="group relative flex w-full flex-1 items-end">
                  <div className="w-full rounded-t-md bg-gradient-to-t from-[#c9c9f8] to-[#6f6fe0] transition-all duration-500" style={{ height: `${Math.max(4, (d.total / maxBar) * 100)}%`, opacity: d.total ? 1 : .25 }} />
                  {d.total > 0 && <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 rounded bg-[#262b45] px-1.5 py-0.5 text-[10px] text-white opacity-0 group-hover:opacity-100">{d.total}题 · {d.rate}%</div>}
                </div>
                <div className={`text-[10px] ${d.d === today ? 'font-bold text-[#5b5bd6]' : 'text-[#a0a6b9]'}`}>{d.d.slice(5).replace('-', '/')}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="text-[15px] font-bold">科目掌握度</div>
          <button className="text-[12px] font-semibold text-[#5b5bd6] hover:underline" onClick={() => onNavigate('stats')}>查看统计 →</button>
        </div>
        <div className="grid grid-cols-3 gap-5">
          {subjectStats.map((s) => (
            <div key={s.name} className="rounded-xl border border-[#eef0f6] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold">{s.name}</span>
                <span className="text-[11px] text-[#9aa0b5]">{s.done}/{s.total} 题</span>
              </div>
              <div className="mt-3"><Progress value={(s.done / (s.total || 1)) * 100} color={s.color} /></div>
              <div className="mt-2 flex justify-between text-[11px] text-[#9298ad]">
                <span>练习覆盖 {pct(s.done, s.total)}%</span>
                <span style={{ color: s.color }}>正确率 {s.rate}%</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-3 text-[15px] font-bold">最近练习</div>
        {recent.length ? (
          <div className="divide-y divide-[#f1f2f7]">
            {recent.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-3 text-[13px]">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f3f4fb] text-[#6f76a0]"><BookOpenCheck size={15} /></span>
                  <div>
                    <div className="font-semibold">{{ chapter: '章节练习', random: '随机组卷', daily: '每日一练', wrong: '错题重刷' }[r.mode] || '练习'} · {r.subject || '全部科目'}</div>
                    <div className="mt-0.5 text-[11px] text-[#9aa0b5]">{fmtDate(r.date)} {r.time || ''}</div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-[12px] text-[#8b91a8]">{r.correct}/{r.total} 题</span>
                  <Tag tone={r.accuracy >= 80 ? 'ok' : r.accuracy >= 60 ? 'warn' : 'err'}>{r.accuracy}% 正确率</Tag>
                </div>
              </div>
            ))}
          </div>
        ) : <Empty icon={BookOpenCheck} title="还没有练习记录" hint="从上方任意入口开始你的第一组练习吧" />}
      </Card>
    </div>
  )
}
