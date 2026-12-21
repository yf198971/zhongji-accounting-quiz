import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, X, Flag, ListChecks, Clock3, RotateCcw, Send, CircleHelp, BookOpenCheck, Pause, Play, LogOut } from 'lucide-react'
import { Card, Btn, Tag, Progress, Empty, Field, Modal } from './ui.jsx'
import { judgeAnswer, answerText, pickLRU, pct, formatDuration, todayKey, SUBJECTS, SUBJECT_COLORS } from '../lib/utils.js'
import { pointName, pointsOfSubject } from '../lib/knowledge.js'

const MODE_TITLE = { chapter: '章节练习', random: '随机组卷', daily: '每日一练', review: '智能复习', due: '今日待复习', focus: '专项练习', wrong: '错题重刷' }

export function QuizRunner({ queue, mode, immediate, settings, onAnswer, onFinish, onExit, title, onUpdateQuestion, progressMap, notesMap, onSaveNote, session, onSaveSession, onClearSession }) {
  const [noteDraft, setNoteDraft] = useState('')
  const [idx, setIdx] = useState(() => session?.idx || 0)
  const [answers, setAnswers] = useState(() => session?.answers || {})
  const [flags, setFlags] = useState(() => session?.flags || {})
  const [showSheet, setShowSheet] = useState(true)
  const [elapsed, setElapsed] = useState(() => session?.elapsed || 0)
  const [revealed, setRevealed] = useState(() => session?.revealed || false)
  const [multiPick, setMultiPick] = useState(() => session?.multiPick || [])
  const [essayDrafts, setEssayDrafts] = useState(() => session?.essayDrafts || {})
  const [essayOpen, setEssayOpen] = useState(() => session?.essayOpen || {})
  const [paused, setPaused] = useState(false)
  const [kpEdit, setKpEdit] = useState(false)
  const [kpPick, setKpPick] = useState([])
  const finishedRef = useRef(false)
  const lastTickRef = useRef(Date.now())
  const firstSaveRef = useRef(true)

  useEffect(() => {
    if (paused) return
    lastTickRef.current = Date.now()
    const t = setInterval(() => {
      const now = Date.now()
      setElapsed((e) => e + Math.floor((now - lastTickRef.current) / 1000))
      lastTickRef.current = now
    }, 1000)
    return () => clearInterval(t)
  }, [paused])

  // 自动保存现场：进度发生实质变化时写入，供暂停后继续。
  // 首次挂载不写——避免只是进入练习页就留下现场（放弃后又复活）。
  useEffect(() => {
    if (firstSaveRef.current) { firstSaveRef.current = false; return }
    if (!onSaveSession) return
    onSaveSession({
      mode, title, qids: queue.map((x) => x.id), idx, answers, flags,
      elapsed, revealed, multiPick, essayDrafts, essayOpen,
      savedAt: new Date().toISOString(),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, answers, flags, revealed, multiPick, essayDrafts, essayOpen])

  const q = queue[idx]
  const answer = answers[q?.id]
  const shown = immediate ? !!answer : revealed
  const draft = essayDrafts[q?.id] || ''
  const isEssayOpen = !!essayOpen[q?.id]
  useEffect(() => { setNoteDraft(notesMap?.[q?.id]?.text || '') }, [q?.id, notesMap])

  function submit(value, written = '') {
    if (!q || answers[q.id]) return
    const result = judgeAnswer(q, value, settings.multiPartial)
    setAnswers((m) => ({ ...m, [q.id]: { value, written, ...result } }))
    onAnswer?.(q, value, result)
    setMultiPick([])
  }

  function toggleMulti(key) {
    if (answers[q.id]) return
    setMultiPick((p) => p.includes(key) ? p.filter((k) => k !== key) : [...p, key].sort())
  }

  function finish() {
    if (finishedRef.current) return
    finishedRef.current = true
    onClearSession?.()
    const details = queue.map((item) => {
      const a = answers[item.id] || { value: '', correct: false, score: 0, max: item.type === 'multi' ? 2 : 1 }
      return { qid: item.id, value: a.value, written: a.written || essayDrafts[item.id] || '', correct: a.correct, partial: a.partial, score: a.score, max: a.max }
    })
    const correct = details.filter((d) => d.correct).length
    const score = +details.reduce((s, d) => s + d.score, 0).toFixed(1)
    const max = +details.reduce((s, d) => s + d.max, 0).toFixed(1)
    onFinish?.({
      id: `R-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      mode, date: todayKey(), createdAt: new Date().toISOString(),
      subject: title || '', total: queue.length, correct, accuracy: pct(correct, queue.length),
      score, maxScore: max, duration: elapsed, details,
    })
  }

  const counts = useMemo(() => ({
    done: Object.keys(answers).length,
    correct: Object.values(answers).filter((a) => a.correct).length,
    wrong: Object.values(answers).filter((a) => !a.correct).length,
  }), [answers])

  if (!queue.length) return <Empty icon={CircleHelp} title="没有可用的题目" hint="请调整筛选条件后再试" action={<Btn onClick={onExit}>返回</Btn>} />

  return (
    <div className="fade-in flex h-[calc(100vh-104px)] gap-5">
      <div className="scroll-thin flex-1 overflow-y-auto pr-1">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Btn variant="ghost" onClick={onExit}><ArrowLeft size={15} /> 退出</Btn>
            <div>
              <div className="text-[16px] font-bold">{title || MODE_TITLE[mode]}</div>
              <div className="text-[11px] text-[#9298ad]">共 {queue.length} 题 · 已完成 {counts.done} 题</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[12px] font-semibold text-[#6f7690]"><Clock3 size={14} /> {formatDuration(elapsed)}</span>
            <Btn variant="soft" onClick={() => setPaused(true)}><Pause size={15} /> 暂停</Btn>
            <Btn variant="ghost" onClick={() => setShowSheet((v) => !v)}><ListChecks size={15} /> 答题卡</Btn>
            <Btn onClick={finish}>交卷 <Send size={14} /></Btn>
          </div>
        </div>
        <Progress value={(counts.done / queue.length) * 100} className="mb-4" />

        <Card className="q-card p-7">
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone="brand">{q.typeLabel}</Tag>
            <Tag>{q.subject}</Tag>
            <Tag>第{q.chapterNo}章 {q.chapterTitle}</Tag>
            {q.year && <Tag tone="warn">{q.year}年真题</Tag>}
            <Tag>{q.source}</Tag>
            <button className={`ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] ${flags[q.id] ? 'bg-[#fff4d8] text-[#b7791f]' : 'text-[#9aa0b5] hover:bg-[#f4f5fa]'}`} onClick={() => setFlags((m) => ({ ...m, [q.id]: !m[q.id] }))}>
              <Flag size={14} fill={flags[q.id] ? 'currentColor' : 'none'} /> {flags[q.id] ? '已标记' : '标记'}
            </button>
          </div>

          {q.knowledgePoints?.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#a0a6b9]">知识点</span>
              {q.knowledgePoints.map((id) => <Tag key={id} tone="brand">{pointName(id)}</Tag>)}
              {onUpdateQuestion && <button className="text-[11px] text-[#9aa0b5] hover:text-[#5b5bd6] hover:underline" onClick={() => { setKpPick(q.knowledgePoints || []); setKpEdit(true) }}>纠错</button>}
            </div>
          )}

          <div className="q-stem mt-5 whitespace-pre-wrap">{q.stem}</div>

          {q.answerKind === 'text' ? (
            <div className="mt-6">
              {!answer ? (
                <>
                  <div className="mb-2 flex items-center justify-between">
                    <div className="text-[13px] font-bold text-[#3a4058]">作答区 <span className="ml-1 text-[11px] font-normal text-[#9aa0b5]">主观题无标准自动判分，写完对照参考答案自评</span></div>
                    <span className="text-[11px] text-[#a0a6b9]">{draft.length} 字</span>
                  </div>
                  <textarea
                    className="q-text min-h-[150px] w-full resize-y rounded-xl border border-[#e4e6f0] bg-[#fbfbfe] px-4 py-3 text-[13px] leading-6 text-[#2d3350] outline-none transition-colors focus:border-[#8f8fe8] focus:bg-white"
                    placeholder="在此写出计算过程、会计分录或分析要点…"
                    value={draft}
                    onChange={(e) => setEssayDrafts((m) => ({ ...m, [q.id]: e.target.value }))}
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Btn disabled={!draft.trim()} onClick={() => setEssayOpen((m) => ({ ...m, [q.id]: true }))}><Check size={15} /> 提交作答，查看参考答案</Btn>
                    <Btn variant="ghost" onClick={() => setEssayOpen((m) => ({ ...m, [q.id]: true }))}>跳过，直接看答案</Btn>
                  </div>
                  {isEssayOpen && (
                    <div className="pop mt-5 rounded-xl border border-[#e8eaf3] bg-[#fafbff] p-5">
                      {draft.trim() && (
                        <>
                          <div className="mb-1.5 text-[12px] font-bold text-[#6f7690]">你的作答</div>
                          <div className="q-text whitespace-pre-wrap text-[13px] text-[#454b64]">{draft}</div>
                        </>
                      )}
                      <div className="mb-1.5 mt-5 text-[12px] font-bold text-[#5b5bd6]">参考答案</div>
                      <div className="q-text whitespace-pre-wrap text-[13px] text-[#2d3350]">{q.answer || '见解析'}</div>
                      <div className="mb-1.5 mt-5 text-[12px] font-bold text-[#5b5bd6]">解析</div>
                      <div className="q-text whitespace-pre-wrap text-[13px] text-[#454b64]">{q.explain || '本题暂无解析，可结合教材复习。'}</div>
                      <div className="mb-2 mt-5 text-[12px] font-bold text-[#6f7690]">自评</div>
                      <div className="flex gap-2">
                        <Btn onClick={() => submit('known', draft)}><Check size={15} /> 我掌握了</Btn>
                        <Btn variant="danger" onClick={() => submit('unknown', draft)}><X size={15} /> 还需复习</Btn>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <Feedback answer={answer} q={q} progressMap={progressMap} note={notesMap?.[q.id]} onSaveNote={onSaveNote} />
              )}
            </div>
          ) : q.type === 'judge' ? (
            <>
              <div className="mt-7 grid grid-cols-2 gap-4">
                {[['√', '正确'], ['×', '错误']].map(([v, label]) => {
                  const picked = (answer?.value || (multiPick[0] || '')) === v
                  const isAns = shown && q.answer === v
                  return (
                    <button key={v} disabled={!!answer} onClick={() => setMultiPick([v])}
                      className={`flex items-center justify-center gap-3 rounded-xl border-2 py-5 text-[17px] font-bold transition-all ${picked ? 'border-[#5b5bd6] bg-[#f1f1ff] text-[#5b5bd6]' : isAns ? 'border-[#16a34a] bg-[#f0fdf4] text-[#16a34a]' : 'border-[#e8eaf3] hover:border-[#c3c5ea] hover:bg-[#fafaff]'}`}>
                      <span className="text-[24px]">{v}</span>{label}
                    </button>
                  )
                })}
              </div>
              {!answer && multiPick.length > 0 && (
                <Btn className="mt-4" onClick={() => submit(multiPick[0])}>确认作答</Btn>
              )}
            </>
          ) : (
            <div className="mt-6 space-y-3">
              {q.options.map((o) => {
                const picked = answer ? String(answer.value).includes(o.key) : multiPick.includes(o.key)
                const isAns = shown && q.answer.includes(o.key)
                return (
                  <button key={o.key} disabled={!!answer} onClick={() => q.type === 'multi' ? toggleMulti(o.key) : setMultiPick([o.key])}
                    className={`flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition-all ${picked ? 'border-[#5b5bd6] bg-[#f5f5ff]' : isAns ? 'border-[#86d7a4] bg-[#f4fdf7]' : 'border-[#ebedf4] hover:border-[#c8c9eb] hover:bg-[#fafaff]'}`}>
                    <span className={`mt-[1px] flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[13px] font-bold ${picked ? 'bg-[#5b5bd6] text-white' : isAns ? 'bg-[#16a34a] text-white' : 'bg-[#f1f2f8] text-[#6f7690]'}`}>{o.key}</span>
                    <span className="q-text flex-1">{o.text}</span>
                    {picked && <Check size={16} className="mt-1.5 shrink-0 text-[#5b5bd6]" />}
                  </button>
                )
              })}
              {!answer && multiPick.length > 0 && (
                <Btn className="mt-2" onClick={() => submit(multiPick.join(''))}>确认作答</Btn>
              )}
            </div>
          )}

          {shown && <Feedback answer={answer} q={q} progressMap={progressMap} note={notesMap?.[q.id]} onSaveNote={onSaveNote} />}

          <div className="mt-7 flex items-center justify-between border-t border-[#f0f1f6] pt-5">
            <Btn variant="ghost" disabled={idx === 0} onClick={() => { setIdx(idx - 1); setRevealed(false); setMultiPick([]) }}><ArrowLeft size={15} /> 上一题</Btn>
            <span className="text-[12px] text-[#9aa0b5]">{idx + 1} / {queue.length}</span>
            {idx < queue.length - 1 ? (
              <Btn onClick={() => { setIdx(idx + 1); setRevealed(false); setMultiPick([]) }}>下一题 <ArrowRight size={15} /></Btn>
            ) : (
              <Btn onClick={finish}><Send size={15} /> 交卷查看成绩</Btn>
            )}
          </div>

          {(answer || isEssayOpen) && <NoteBox qid={q.id} text={notesMap?.[q.id]?.text} savedAt={notesMap?.[q.id]?.updatedAt} onSave={onSaveNote} />}
        </Card>
      </div>

      {showSheet && (
        <Card className="hidden w-[248px] shrink-0 self-start p-5 lg:block">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-[13px] font-bold">答题卡</div>
            <span className="text-[11px] text-[#9aa0b5]">{counts.done}/{queue.length}</span>
          </div>
          <div className="grid grid-cols-6 gap-2">
            {queue.map((item, i) => {
              const a = answers[item.id]
              const cls = i === idx ? 'ring-2 ring-[#5b5bd6] ring-offset-1' : a ? (a.correct ? 'bg-[#e7f8ed] text-[#16803c] border-[#bfe8cd]' : 'bg-[#ffeded] text-[#d3454a] border-[#ffcaca]') : 'bg-white text-[#8188a0] border-[#e8eaf3]'
              return (
                <button key={item.id} onClick={() => { setIdx(i); setRevealed(false); setMultiPick([]) }}
                  className={`relative flex h-8 items-center justify-center rounded-lg border text-[12px] font-semibold ${cls}`}>
                  {i + 1}
                  {flags[item.id] && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#f59e0b]" />}
                </button>
              )
            })}
          </div>
          <div className="mt-5 space-y-2 border-t border-[#f0f1f6] pt-4 text-[11px] text-[#8b91a8]">
            <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-[#e7f8ed]" /> 已答对 {counts.correct} 题</div>
            <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-[#ffeded]" /> 答错/未掌握 {counts.wrong} 题</div>
            <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-white border border-[#e8eaf3]" /> 未作答 {queue.length - counts.done} 题</div>
          </div>
          <Btn variant="soft" className="mt-5 w-full" onClick={finish}><Send size={14} /> 提前交卷</Btn>
        </Card>
      )}

      <Modal open={kpEdit} onClose={() => setKpEdit(false)} title="纠正知识点标签" width={560}
        footer={<>
          <Btn variant="ghost" onClick={() => setKpEdit(false)}>取消</Btn>
          <Btn onClick={() => { onUpdateQuestion?.({ ...q, knowledgePoints: kpPick, kpSource: 'manual' }); setKpEdit(false) }}>保存标签</Btn>
        </>}>
        <p className="mb-3 text-[12px] text-[#8b91a8]">选择这道题涉及的知识点（可多选）。纠错立即生效，并同步到题库管理。</p>
        <div className="grid grid-cols-2 gap-2">
          {pointsOfSubject(q.subject).map((p) => (
            <label key={p.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-[#eceef5] p-2.5 text-[12px]">
              <input type="checkbox" className="mt-0.5" checked={kpPick.includes(p.id)} onChange={() => setKpPick((v) => v.includes(p.id) ? v.filter((x) => x !== p.id) : [...v, p.id])} />
              <span><b className="block text-[#3a4058]">{p.name}</b><span className="text-[11px] text-[#a0a6b9]">第{p.chapterNo}章 · {p.chapterTitle}</span></span>
            </label>
          ))}
        </div>
        {!pointsOfSubject(q.subject).length && <Empty title="该科目暂无知识点词表" hint="试点阶段仅中级会计实务第1-3章可用" />}
      </Modal>

      {paused && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#151a30]/80 p-6 backdrop-blur-md">
          <Card className="w-full max-w-md p-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#eeefff] text-[#5b5bd6]"><Pause size={30} /></div>
            <div className="mt-5 text-[20px] font-bold">练习已暂停</div>
            <p className="mt-2 text-[13px] leading-6 text-[#8b91a8]">计时已停止，题目与答案已隐藏。进度已自动保存，随时可以接着作答，退出后下次打开也能继续。</p>
            <div className="mt-4 rounded-lg bg-[#f7f8fc] px-4 py-3 text-[12px] text-[#6f7690]">
              已作答 <b className="text-[#5b5bd6]">{counts.done}</b> / {queue.length} 题 · 用时 {formatDuration(elapsed)}
            </div>
            <div className="mt-6 space-y-2">
              <Btn className="w-full" onClick={() => setPaused(false)}><Play size={15} /> 继续作答</Btn>
              <Btn variant="ghost" className="w-full" onClick={() => { onSaveSession?.({ mode, title, qids: queue.map((x) => x.id), idx, answers, flags, elapsed, revealed, multiPick, essayDrafts, essayOpen, savedAt: new Date().toISOString() }); onExit?.() }}><LogOut size={15} /> 保存并退出</Btn>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}

export function NoteBox({ qid, text, onSave, savedAt }) {
  const [draft, setDraft] = useState(text || '')
  const [editing, setEditing] = useState(false)
  useEffect(() => { setDraft(text || ''); setEditing(false) }, [qid, text])
  const dirty = draft !== (text || '')
  return (
    <div className="mt-4 rounded-xl border border-[#e8eaf3] bg-white p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-[12px] font-bold text-[#5b5bd6]">我的笔记 {savedAt && !dirty && <span className="ml-1 font-normal text-[#a0a6b9]">· 已保存 {new Date(savedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>}</div>
        {!editing && <button className="text-[11px] font-semibold text-[#5b5bd6] hover:underline" onClick={() => setEditing(true)}>{draft ? '编辑' : '写笔记'}</button>}
      </div>
      {editing ? (
        <>
          <textarea
            className="q-text min-h-[90px] w-full resize-y rounded-lg border border-[#e4e6f0] bg-[#fbfbfe] px-3 py-2 text-[12px] leading-6 outline-none focus:border-[#8f8fe8] focus:bg-white"
            placeholder="记录体会、易错点、解题技巧和要点…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="mt-2 flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => { setDraft(text || ''); setEditing(false) }}>取消</Btn>
            <Btn disabled={!dirty} onClick={() => { onSave?.(qid, draft); setEditing(false) }}>保存</Btn>
          </div>
        </>
      ) : (
        <div className={`q-text whitespace-pre-wrap text-[13px] ${draft ? 'text-[#454b64]' : 'text-[#aab0c2]'}`} onClick={() => setEditing(true)} role="button" title="点击编辑">
          {draft || '点击「写笔记」记录本题的体会与要点…'}
        </div>
      )}
    </div>
  )
}

function Feedback({ answer, q, progressMap, note, onSaveNote }) {
  if (!answer) return null
  const dueAt = progressMap?.[q.id]?.dueAt
  const interval = progressMap?.[q.id]?.interval || 0
  const isText = q.answerKind === 'text'
  const correct = isText ? answer.value === 'known' : answer.correct
  return (
    <div className={`pop mt-6 rounded-xl border p-5 ${correct ? 'border-[#c8ecd5] bg-[#f4fcf7]' : 'border-[#f5cccc] bg-[#fff7f7]'}`}>
      <div className="flex items-center gap-2 text-[14px] font-bold">
        {correct ? <Check size={17} className="text-[#16a34a]" /> : <X size={17} className="text-[#e5484d]" />}
        {isText ? (correct ? '已标记为掌握' : '已标记还需复习') : answer.correct ? '回答正确' : answer.partial ? '漏选，得一半分' : '回答错误'}
        <span className="ml-auto text-[12px] font-medium text-[#8b91a8]">得分 {answer.score}/{answer.max}</span>
      </div>
      {isText ? (
        <>
          {!!answer.written?.trim() && (
            <div className="mt-3 rounded-lg bg-white/80 p-3">
              <div className="mb-1 text-[12px] font-bold text-[#9298ad]">你的作答</div>
              <div className="q-text whitespace-pre-wrap text-[13px] text-[#454b64]">{answer.written}</div>
            </div>
          )}
          <div className="mt-3 rounded-lg bg-white/80 p-3">
            <div className="mb-1 text-[12px] font-bold text-[#9298ad]">参考答案</div>
            <div className="q-text whitespace-pre-wrap text-[13px] text-[#2d3350]">{q.answer || '见解析'}</div>
          </div>
        </>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-3 text-[13px]">
          <div className="rounded-lg bg-white/80 p-3"><span className="text-[#9298ad]">正确答案：</span><b className="text-[#2d3350]">{answerText(q)}</b></div>
          <div className="rounded-lg bg-white/80 p-3"><span className="text-[#9298ad]">你的答案：</span><b className="text-[#2d3350]">{Array.isArray(answer.value) ? answer.value.join('') : String(answer.value || '未作答')}</b></div>
        </div>
      )}
      <div className="mt-4">
        <div className="mb-1.5 text-[12px] font-bold text-[#5b5bd6]">解析</div>
        <div className="q-text whitespace-pre-wrap text-[14px] text-[#454b64]">{q.explain || '本题暂无解析，可结合教材复习。'}</div>
      </div>
      {dueAt && (
        <div className="mt-4 rounded-lg bg-[#f1f4ff] px-3 py-2 text-[12px] text-[#5b5bd6]">
          下次复习：{dueAt} · 间隔 {interval} 天
        </div>
      )}
    </div>
  )
}

export function ResultView({ result, questions, onAgain, onExit, progressMap, notesMap, onSaveNote }) {
  const map = useMemo(() => Object.fromEntries(questions.map((q) => [q.id, q])), [questions])
  return (
    <div className="fade-in mx-auto max-w-4xl space-y-5">
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-[#5b5bd6] to-[#7b5bd8] px-8 py-8 text-white">
          <div className="text-[13px] opacity-80">本次练习完成</div>
          <div className="mt-2 flex items-end gap-6">
            <div><span className="text-[52px] font-bold leading-none">{result.accuracy}</span><span className="ml-1 text-[18px]">%</span><div className="mt-1 text-[12px] opacity-80">正确率</div></div>
            <div className="mb-2 h-10 w-px bg-white/25" />
            <div className="mb-1 grid grid-cols-3 gap-7 text-center">
              <div><div className="text-[22px] font-bold">{result.score}/{result.maxScore}</div><div className="text-[11px] opacity-75">得分</div></div>
              <div><div className="text-[22px] font-bold">{result.correct}/{result.total}</div><div className="text-[11px] opacity-75">答对</div></div>
              <div><div className="text-[22px] font-bold">{formatDuration(result.duration)}</div><div className="text-[11px] opacity-75">用时</div></div>
            </div>
          </div>
        </div>
        <div className="flex gap-2 px-8 py-4">
          <Btn onClick={onAgain}><RotateCcw size={15} /> 再来一组</Btn>
          <Btn variant="ghost" onClick={onExit}>返回总览</Btn>
          <span className="ml-auto self-center text-[12px] text-[#9298ad]">错题已自动加入错题本</span>
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-4 text-[15px] font-bold">逐题回顾</div>
        <div className="space-y-3">
          {result.details.map((d, i) => {
            const q = map[d.qid]
            if (!q) return null
            return (
              <div key={d.qid} className="rounded-xl border border-[#eceef5] p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#f1f2f8] text-[11px] font-bold text-[#6f7690]">{i + 1}</span>
                  <Tag tone="brand">{q.typeLabel}</Tag>
                  <span className="text-[11px] text-[#9aa0b5]">第{q.chapterNo}章 · {q.chapterTitle}</span>
                  {progressMap?.[d.qid]?.dueAt && <Tag>{progressMap[d.qid].dueAt} 复习</Tag>}
                  <Tag tone={d.correct ? 'ok' : d.partial ? 'warn' : 'err'} className="ml-auto">{q.answerKind === 'text' ? (d.value === 'known' ? '已掌握' : '还需复习') : d.correct ? '正确' : d.partial ? '漏选半分' : '错误'}</Tag>
                </div>
                <div className="q-text mt-3 whitespace-pre-wrap font-semibold">{q.stem}</div>
                {q.answerKind === 'text' ? (
                  <div className="mt-2 space-y-2 text-[12px]">
                    {!!d.written?.trim() && <div className="rounded-lg bg-[#f7f8fc] p-2.5"><span className="text-[#9298ad]">你的作答：</span><b className="whitespace-pre-wrap font-normal">{d.written}</b></div>}
                    <div className="rounded-lg bg-[#f7f8fc] p-2.5"><span className="text-[#9298ad]">参考答案：</span><b className="whitespace-pre-wrap font-normal">{q.answer || '见解析'}</b></div>
                    <div className="rounded-lg bg-[#f7f8fc] p-2.5"><span className="text-[#9298ad]">自评结果：</span><b>{d.value === 'known' ? '已掌握' : '还需复习'}</b></div>
                  </div>
                ) : (
                  <div className="mt-2 grid grid-cols-2 gap-3 text-[12px]">
                    <div className="rounded-lg bg-[#f7f8fc] p-2.5">正确答案：<b>{answerText(q)}</b></div>
                    <div className="rounded-lg bg-[#f7f8fc] p-2.5">你的答案：<b>{String(d.value || '未作答')}</b></div>
                  </div>
                )}
                {q.explain && <div className="mt-3 rounded-lg bg-[#f7f8fc] p-3 text-[12px] text-[#6f7690]"><div className="mb-1 font-semibold text-[#5b5bd6]">解析</div><div className="q-text whitespace-pre-wrap">{q.explain}</div></div>}
                <NoteBox qid={q.id} text={notesMap?.[q.id]?.text} savedAt={notesMap?.[q.id]?.updatedAt} onSave={onSaveNote} />
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}

export default function Practice({ mode, questions, progressMap, settings, dailyQueue, reviewQueue, focusQueue, focusTitle, onAnswer, onFinish, onExit, onSettings, onUpdateQuestion, notesMap, onSaveNote, session, onSaveSession, onClearSession, resumeQueue }) {
  const [config, setConfig] = useState({ subject: '全部科目', chapter: '全部章节', type: '全部题型', count: 20, source: '全部来源', kp: '全部知识点', wrongTimes: '全部', attempts: '全部' })
  const [phase, setPhase] = useState(resumeQueue?.length ? 'running' : mode === 'daily' || mode === 'review' || mode === 'due' || mode === 'focus' ? 'running' : 'setup')
  const [result, setResult] = useState(null)
  const [queue, setQueue] = useState(resumeQueue || [])

  const subjects = ['全部科目', ...SUBJECTS]
  const chapters = useMemo(() => {
    const list = config.subject === '全部科目' ? questions : questions.filter((q) => q.subject === config.subject)
    return ['全部章节', ...[...new Set(list.map((q) => `${q.chapterNo}|${q.chapterTitle}`))].sort((a, b) => parseInt(a) - parseInt(b)).map((s) => s.split('|')[1])]
  }, [config.subject, questions])
  const sources = useMemo(() => ['全部来源', ...new Set(questions.map((q) => q.source))], [questions])
  const types = ['全部题型', ...[...new Set(questions.map((q) => q.typeLabel).filter(Boolean))]]

  function begin() {
    let pool = questions
    if (config.subject !== '全部科目') pool = pool.filter((q) => q.subject === config.subject)
    if (config.source !== '全部来源') pool = pool.filter((q) => q.source === config.source)
    if (config.type !== '全部题型') pool = pool.filter((q) => q.typeLabel === config.type)
    if (mode === 'chapter' && config.chapter !== '全部章节') pool = pool.filter((q) => q.chapterTitle === config.chapter)
    if (config.kp !== '全部知识点') pool = pool.filter((q) => q.knowledgePoints?.includes(config.kp))
    if (config.wrongTimes === '从未做过') pool = pool.filter((q) => !(progressMap[q.id]?.attempts > 0))
    else if (config.wrongTimes === '未错过') pool = pool.filter((q) => !(progressMap[q.id]?.wrongCount > 0))
    else if (config.wrongTimes === '1 次') pool = pool.filter((q) => (progressMap[q.id]?.wrongCount || 0) === 1)
    else if (config.wrongTimes === '2 次') pool = pool.filter((q) => (progressMap[q.id]?.wrongCount || 0) === 2)
    else if (config.wrongTimes === '3 次及以上') pool = pool.filter((q) => (progressMap[q.id]?.wrongCount || 0) >= 3)
    const at = (q) => progressMap[q.id]?.attempts || 0
    if (config.attempts === '0 次') pool = pool.filter((q) => at(q) === 0)
    else if (config.attempts === '1 次') pool = pool.filter((q) => at(q) === 1)
    else if (config.attempts === '2 次') pool = pool.filter((q) => at(q) === 2)
    else if (config.attempts === '3-5 次') pool = pool.filter((q) => at(q) >= 3 && at(q) <= 5)
    else if (config.attempts === '6 次及以上') pool = pool.filter((q) => at(q) >= 6)
    const ex = Object.values(progressMap).filter((p) => p.lastAt && Date.now() - new Date(p.lastAt).getTime() < 30 * 60 * 1000).map((p) => p.qid)
    setQueue(pickLRU(pool, progressMap, Math.min(config.count, pool.length), ex))
    setPhase('running')
  }

  function startDaily() {
    const source = mode === 'focus' ? focusQueue : mode === 'review' || mode === 'due' ? reviewQueue : dailyQueue
    setQueue((source || []).slice(0, settings.dailyCount || 20))
    setPhase('running')
  }

  useEffect(() => {
    if (resumeQueue?.length) return
    if (mode === 'daily' || mode === 'review' || mode === 'due' || mode === 'focus') startDaily()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, dailyQueue, reviewQueue, focusQueue])

  function handleFinish(r) { setResult(r); setPhase('result'); onFinish?.(r) }

  if (phase === 'running') {
    return (
      <QuizRunner queue={queue} mode={mode} immediate settings={settings}
        onAnswer={onAnswer} onFinish={handleFinish} onUpdateQuestion={onUpdateQuestion} progressMap={progressMap} notesMap={notesMap} onSaveNote={onSaveNote} session={session} onSaveSession={onSaveSession} onClearSession={onClearSession}
        onExit={() => { setPhase(result ? 'result' : 'setup') }}
        title={mode === 'focus' ? (focusTitle || '专项练习') : MODE_TITLE[mode] + (config.subject !== '全部科目' ? ' · ' + config.subject : '')}
      />
    )
  }
  if (phase === 'result' && result) return <ResultView result={result} questions={questions} progressMap={progressMap} notesMap={notesMap} onSaveNote={onSaveNote} onAgain={() => {
    setResult(null)
    if (mode === 'review') { setQueue(reviewQueue || []); setPhase('running') }
    else if (mode === 'focus') { setQueue(focusQueue || []); setPhase('running') }
    else setPhase('setup')
  }} onExit={onExit} />

  const isChapter = mode === 'chapter'
  return (
    <div className="fade-in mx-auto max-w-3xl space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <Btn variant="ghost" onClick={onExit}><ArrowLeft size={15} /> 返回</Btn>
          <h1 className="text-[22px] font-bold">{MODE_TITLE[mode]}</h1>
        </div>
        <p className="mt-2 text-[13px] text-[#8a90a6]">{mode === 'chapter' ? '按科目章节循序渐进，逐题即时反馈，适合系统学习。' : mode === 'review' ? '到期题优先，结合薄弱知识点与新题补位，按记忆规律安排复习。' : '按最近未做优先自动组卷，交卷后统一查看成绩与解析。'}</p>
      </div>
      <Card className="p-7">
        <div className="grid grid-cols-2 gap-5">
          <Field label="考试科目">
            <select className="w-full" value={config.subject} onChange={(e) => setConfig({ ...config, subject: e.target.value, chapter: '全部章节' })}>
              {subjects.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="题目来源">
            <select className="w-full" value={config.source} onChange={(e) => setConfig({ ...config, source: e.target.value })}>
              {sources.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          {isChapter && (
            <Field label="章节">
              <select className="w-full" value={config.chapter} onChange={(e) => setConfig({ ...config, chapter: e.target.value })}>
                {chapters.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          )}
          <Field label="题型">
            <select className="w-full" value={config.type} onChange={(e) => setConfig({ ...config, type: e.target.value })}>
              {types.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="出错次数">
            <select className="w-full" value={config.wrongTimes} onChange={(e) => setConfig({ ...config, wrongTimes: e.target.value })}>
              {['全部', '从未做过', '未错过', '1 次', '2 次', '3 次及以上'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="被刷次数">
            <select className="w-full" value={config.attempts} onChange={(e) => setConfig({ ...config, attempts: e.target.value })}>
              {['全部', '0 次', '1 次', '2 次', '3-5 次', '6 次及以上'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="题目数量">
            <input className="w-full" type="number" min="1" max="200" value={config.count} onChange={(e) => setConfig({ ...config, count: Math.max(1, Math.min(200, +e.target.value || 1)) })} />
          </Field>
          {config.subject !== '全部科目' && (
            <Field label="知识点专项" className="col-span-2">
              <select className="w-full" value={config.kp} onChange={(e) => setConfig({ ...config, kp: e.target.value })}>
                <option>全部知识点</option>
                {pointsOfSubject(config.subject).map((p) => <option key={p.id} value={p.id}>{p.name}（第{p.chapterNo}章）</option>)}
              </select>
            </Field>
          )}
        </div>
        <div className="mt-6 flex items-center justify-between rounded-xl bg-[#f7f8fc] px-4 py-3 text-[12px] text-[#7f869d]">
          <span>多选题规则：{settings.multiPartial ? '漏选得一半分，错选 0 分' : '全部选对才得分'}</span>
          <button className="font-semibold text-[#5b5bd6]" onClick={onSettings}>去设置</button>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Btn variant="ghost" onClick={onExit}>取消</Btn>
          <Btn onClick={begin}><BookOpenCheck size={16} /> 开始练习</Btn>
        </div>
      </Card>
    </div>
  )
}
