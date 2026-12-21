import React, { useMemo, useState } from 'react'
import { BookMarked, RotateCcw, Trash2, Search, Play } from 'lucide-react'
import { Card, Btn, Tag, Empty, Field } from './ui.jsx'
import { QuizRunner, ResultView } from './Practice.jsx'
import { SUBJECTS, fmtDate } from '../lib/utils.js'

export default function WrongBook({ questions, progressMap, settings, onAnswer, onFinish, onSetWrong, onExit, onUpdateQuestion, notesMap, onSaveNote, onSaveSession, onClearSession }) {
  const [subject, setSubject] = useState('全部科目')
  const [type, setType] = useState('全部题型')
  const [kw, setKw] = useState('')
  const [running, setRunning] = useState(false)
  const [queue, setQueue] = useState([])
  const [result, setResult] = useState(null)

  function handleFinish(r) { setResult(r); setRunning(false); onFinish?.(r) }

  const wrongItems = useMemo(() => {
    return questions.filter((q) => progressMap[q.id]?.inWrongBook).map((q) => ({ q, p: progressMap[q.id] }))
      .filter(({ q }) => subject === '全部科目' || q.subject === subject)
      .filter(({ q }) => type === '全部题型' || q.typeLabel === type)
      .filter(({ q }) => !kw || q.stem.includes(kw) || q.chapterTitle.includes(kw))
      .sort((a, b) => (b.p.wrongCount || 0) - (a.p.wrongCount || 0))
  }, [questions, progressMap, subject, type, kw])

  if (running) {
    return <QuizRunner queue={queue} mode="wrong" immediate settings={settings} onAnswer={onAnswer}
      onFinish={handleFinish} onExit={() => setRunning(false)} title="错题重刷" onUpdateQuestion={onUpdateQuestion} progressMap={progressMap} notesMap={notesMap} onSaveNote={onSaveNote} onSaveSession={onSaveSession} onClearSession={onClearSession} />
  }
  if (result) return <ResultView result={result} questions={questions} notesMap={notesMap} onSaveNote={onSaveNote} onAgain={() => { setResult(null); startAll() }} onExit={() => setResult(null)} />

  function startAll() {
    if (!wrongItems.length) return
    setQueue(wrongItems.slice(0, 50).map((x) => x.q))
    setRunning(true)
  }

  return (
    <div className="fade-in space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight">错题本</h1>
          <p className="mt-1 text-[13px] text-[#8a90a6]">错题自动收录 · 连续答对 {settings.wrongRemoveThreshold} 次后自动移出</p>
        </div>
        <Btn onClick={startAll} disabled={!wrongItems.length}><Play size={15} /> 开始复习</Btn>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a3a9bc]" />
            <input className="w-56 pl-9" placeholder="搜索题干 / 章节" value={kw} onChange={(e) => setKw(e.target.value)} />
          </div>
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            {['全部科目', ...SUBJECTS].map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            {['全部题型', '单选题', '多选题', '判断题', '计算分析题', '综合题', '简答题'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <div className="ml-auto text-[12px] text-[#8b91a8]">共 <b className="text-[#5b5bd6]">{wrongItems.length}</b> 道错题</div>
        </div>
      </Card>

      <Card>
        {wrongItems.length ? (
          <div className="divide-y divide-[#f0f1f6]">
            {wrongItems.slice(0, 80).map(({ q, p }) => (
              <div key={q.id} className="group p-5 transition-colors hover:bg-[#fcfcff]">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag tone="err">{q.typeLabel}</Tag>
                  <Tag>{q.subject}</Tag>
                  <Tag>第{q.chapterNo}章 {q.chapterTitle}</Tag>
                  <Tag tone="warn">错 {p.wrongCount || 1} 次</Tag>
                  {p.rightStreak > 0 && <Tag tone="ok">已连续答对 {p.rightStreak} 次</Tag>}
                  <span className="ml-auto text-[11px] text-[#a0a6b9]">最近：{p.lastAt ? fmtDate(p.lastAt.slice(0, 10)) : '-'}</span>
                </div>
                <div className="q-text mt-3 text-[14px] font-medium text-[#303650]">{q.stem}</div>
                <div className="mt-3 flex gap-2 opacity-70 transition-opacity group-hover:opacity-100">
                  <Btn variant="soft" onClick={() => { setQueue([q]); setRunning(true) }}><RotateCcw size={14} /> 重刷本题</Btn>
                  <Btn variant="ghost" onClick={() => onSetWrong(q.id, false)}><Trash2 size={14} /> 移出错题本</Btn>
                </div>
              </div>
            ))}
          </div>
        ) : <Empty icon={BookMarked} title="错题本是空的" hint="做题时答错的题目会自动收录到这里" action={<Btn variant="soft" onClick={onExit}>去做题</Btn>} />}
      </Card>
    </div>
  )
}
