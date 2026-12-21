import React, { useMemo, useState } from 'react'
import { Search, Database, Upload, Pencil, Trash2, Eye, CopyCheck, Tags } from 'lucide-react'
import { Card, Btn, Tag, Empty, Field, Modal } from './ui.jsx'
import { SUBJECTS, answerText } from '../lib/utils.js'
import { questionKey } from '../lib/parser.js'
import KnowledgeProof from './KnowledgeProof.jsx'
import { NoteBox } from './Practice.jsx'
import { pointName, pointsOfSubject } from '../lib/knowledge.js'

const PAGE_SIZE = 12

export default function Bank({ questions, progressMap, onUpdateQuestion, onDeleteQuestion, onDeleteMany, onOpenImport, notesMap, onSaveNote }) {
  const [subject, setSubject] = useState('全部科目')
  const [chapter, setChapter] = useState('全部章节')
  const [type, setType] = useState('全部题型')
  const [source, setSource] = useState('全部来源')
  const [year, setYear] = useState('全部年份')
  const [kw, setKw] = useState('')
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState(null)
  const [editing, setEditing] = useState(null)
  const [dupOpen, setDupOpen] = useState(false)
  const [dupGroups, setDupGroups] = useState([])
  const [keepMap, setKeepMap] = useState({})
  const [view, setView] = useState('list')

  function openDupCheck() {
    const map = new Map()
    for (const q of questions) {
      const k = questionKey(q)
      if (!map.has(k)) map.set(k, [])
      map.get(k).push(q)
    }
    const groups = [...map.entries()].filter(([, items]) => items.length > 1).map(([key, items]) => ({ key, items }))
    setDupGroups(groups)
    setKeepMap(Object.fromEntries(groups.map((g) => [g.key, g.items[0].id])))
    setDupOpen(true)
  }
  const dupDeleteCount = dupGroups.reduce((s, g) => s + g.items.length - 1, 0)

  const sources = useMemo(() => ['全部来源', ...new Set(questions.map((q) => q.source))], [questions])
  const years = useMemo(() => ['全部年份', ...[...new Set(questions.map((q) => q.year).filter(Boolean))].sort().reverse()], [questions])
  const chapters = useMemo(() => {
    const list = subject === '全部科目' ? questions : questions.filter((q) => q.subject === subject)
    return ['全部章节', ...[...new Set(list.map((q) => q.chapterTitle).filter(Boolean))].sort((a, b) => {
      const na = list.find((q) => q.chapterTitle === a)?.chapterNo || 0
      const nb = list.find((q) => q.chapterTitle === b)?.chapterNo || 0
      return na - nb
    })]
  }, [questions, subject])

  const filtered = useMemo(() => questions.filter((q) => {
    if (subject !== '全部科目' && q.subject !== subject) return false
    if (chapter !== '全部章节' && q.chapterTitle !== chapter) return false
    if (type !== '全部题型' && q.typeLabel !== type) return false
    if (source !== '全部来源' && q.source !== source) return false
    if (year !== '全部年份' && q.year !== year) return false
    if (kw) {
      const k = kw.trim()
      if (k && !q.stem.includes(k) && !q.chapterTitle.includes(k) && !String(q.answer || '').includes(k)
        && !String(q.explain || '').includes(k) && !(q.options || []).some((o) => String(o.text || '').includes(k))
        && !(q.knowledgePoints || []).some((id) => pointName(id).includes(k))) return false
    }
    return true
  }), [questions, subject, chapter, type, source, year, kw])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  return (
    <div className="fade-in space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight">题库管理</h1>
          <p className="mt-1 text-[13px] text-[#8a90a6]">共 {questions.length.toLocaleString()} 道题 · 支持自动识别导入、来源标记与分类筛选</p>
        </div>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={() => setView(view === 'list' ? 'kp' : 'list')}><Tags size={15} /> {view === 'list' ? '知识点校对' : '题目列表'}</Btn>
          <Btn variant="ghost" onClick={openDupCheck}><CopyCheck size={15} /> 查重清理</Btn>
          <Btn onClick={onOpenImport}><Upload size={15} /> 导入题库</Btn>
        </div>
      </div>

      {view === 'kp' && <KnowledgeProof questions={questions} onUpdateQuestion={onUpdateQuestion} onBack={() => setView('list')} />}
      {view === 'list' && (<>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a3a9bc]" />
            <input className="w-64" style={{ paddingLeft: 36 }} placeholder="搜索题干/答案/解析/选项" value={kw} onChange={(e) => { setKw(e.target.value); setPage(1) }} />
          </div>
          <select value={subject} onChange={(e) => { setSubject(e.target.value); setChapter('全部章节'); setPage(1) }}>
            {['全部科目', ...SUBJECTS].map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={chapter} onChange={(e) => { setChapter(e.target.value); setPage(1) }}>
            {chapters.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={type} onChange={(e) => { setType(e.target.value); setPage(1) }}>
            {['全部题型', '单选题', '多选题', '判断题', '计算分析题', '综合题', '简答题'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={source} onChange={(e) => { setSource(e.target.value); setPage(1) }}>
            {sources.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={year} onChange={(e) => { setYear(e.target.value); setPage(1) }}>
            {years.map((s) => <option key={s}>{s}</option>)}
          </select>
          <div className="ml-auto text-[12px] text-[#8b91a8]">筛选结果 <b className="text-[#5b5bd6]">{filtered.length}</b> 题</div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {rows.length ? (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_130px_120px_150px_110px] gap-3 border-b border-[#eef0f6] bg-[#fafbfe] px-5 py-3 text-[11px] font-bold text-[#8b91a8]">
              <div>题干</div><div>科目 / 章节</div><div>题型 / 年份</div><div>来源</div><div className="text-right">操作</div>
            </div>
            <div className="divide-y divide-[#f2f3f8]">
              {rows.map((q) => (
                <div key={q.id} className="grid grid-cols-[minmax(0,1fr)_130px_120px_150px_110px] items-center gap-3 px-5 py-3.5 text-[12px] transition-colors hover:bg-[#fcfcff]">
                  <div className="truncate font-medium text-[#363c55]" title={q.stem}>{q.stem}</div>
                  <div>
                    <div className="truncate font-semibold">{q.subject}</div>
                    <div className="mt-0.5 truncate text-[11px] text-[#9aa0b5]">第{q.chapterNo}章 {q.chapterTitle}</div>
                  </div>
                  <div><div>{q.typeLabel}</div><div className="mt-0.5 text-[11px] text-[#9aa0b5]">{q.year || '—'}</div></div>
                  <div className="truncate text-[#7b829c]" title={q.source}>{q.source}</div>
                  <div className="flex justify-end gap-1">
                    <button className="rounded-md p-1.5 text-[#8b91a8] hover:bg-[#f1f2f8] hover:text-[#5b5bd6]" title="查看" onClick={() => setDetail(q)}><Eye size={15} /></button>
                    <button className="rounded-md p-1.5 text-[#8b91a8] hover:bg-[#f1f2f8] hover:text-[#5b5bd6]" title="编辑题目" onClick={() => setEditing({ ...q, options: [...(q.options || [])] })}><Pencil size={15} /></button>
                    <button className="rounded-md p-1.5 text-[#8b91a8] hover:bg-[#fff1f1] hover:text-[#e5484d]" title="删除" onClick={() => { if (window.confirm('确定删除这道题？')) onDeleteQuestion(q.id) }}><Trash2 size={15} /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-[#eef0f6] px-5 py-3">
              <span className="text-[12px] text-[#9298ad]">第 {current} / {totalPages} 页</span>
              <div className="flex gap-2">
                <Btn variant="ghost" disabled={current <= 1} onClick={() => setPage(current - 1)}>上一页</Btn>
                <Btn variant="ghost" disabled={current >= totalPages} onClick={() => setPage(current + 1)}>下一页</Btn>
              </div>
            </div>
          </>
        ) : <Empty icon={Database} title="没有匹配的题目" hint="换个筛选条件，或导入新的题库文件" action={<Btn variant="soft" onClick={onOpenImport}>导入题库</Btn>} />}
      </Card>

      <Modal open={!!detail} onClose={() => setDetail(null)} title="题目详情" width={720}>
        {detail && (
          <div>
            <div className="flex flex-wrap gap-2">
              <Tag tone="brand">{detail.typeLabel}</Tag><Tag>{detail.subject}</Tag>
              <Tag>第{detail.chapterNo}章 {detail.chapterTitle}</Tag>
              {detail.year && <Tag tone="warn">{detail.year}年</Tag>}
              <Tag>{detail.source}</Tag>
              {(detail.knowledgePoints || []).map((id) => <Tag key={id} tone="brand">{pointName(id)}</Tag>)}
            </div>
            <div className="q-stem mt-5">{detail.stem}</div>
            {detail.options.length > 0 && <div className="mt-4 space-y-2">{detail.options.map((o) => (
              <div key={o.key} className={`flex gap-3 rounded-lg px-3 py-2 text-[14px] ${detail.answer.includes(o.key) ? 'bg-[#f0fdf4] text-[#166534]' : 'bg-[#f7f8fc]'}`}>
                <b>{o.key}.</b><span>{o.text}</span>
              </div>
            ))}</div>}
            <div className="mt-5 rounded-xl bg-[#f4fcf7] p-4 text-[13px]"><b className="text-[#16a34a]">正确答案：</b>{answerText(detail)}</div>
            {detail.explain && <div className="mt-3 rounded-xl bg-[#f7f8fc] p-4"><div className="mb-1 text-[12px] font-bold text-[#5b5bd6]">解析</div><div className="q-text text-[13px]">{detail.explain}</div></div>}
            <NoteBox qid={detail.id} text={notesMap?.[detail.id]?.text} savedAt={notesMap?.[detail.id]?.updatedAt} onSave={onSaveNote} />
            <div className="mt-4 text-[11px] text-[#a0a6b9]">来源文件：{detail.sourceFile || '内置题库'}</div>
          </div>
        )}
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="编辑题目" width={760}
        footer={<><Btn variant="ghost" onClick={() => setEditing(null)}>取消</Btn><Btn onClick={() => { onUpdateQuestion(editing); setEditing(null) }}>保存</Btn></>}>
        {editing && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="科目">
                <select className="w-full" value={editing.subject} onChange={(e) => {
                  const sub = e.target.value
                  const first = questions.find((q) => q.subject === sub)
                  setEditing({ ...editing, subject: sub, subjectCode: first?.subjectCode || editing.subjectCode, chapterNo: first?.chapterNo || 0, chapterTitle: first?.chapterTitle || '' })
                }}>
                  {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="章节">
                <select className="w-full" value={editing.chapterTitle || ''} onChange={(e) => {
                  const found = questions.find((q) => q.subject === editing.subject && q.chapterTitle === e.target.value)
                  setEditing({ ...editing, chapterTitle: e.target.value, chapterNo: found?.chapterNo ?? editing.chapterNo })
                }}>
                  {[...new Set(questions.filter((q) => q.subject === editing.subject).map((q) => q.chapterTitle).filter(Boolean))].sort((a, b) => {
                    const na = questions.find((q) => q.subject === editing.subject && q.chapterTitle === a)?.chapterNo || 0
                    const nb = questions.find((q) => q.subject === editing.subject && q.chapterTitle === b)?.chapterNo || 0
                    return na - nb
                  }).map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="题型">
                <select className="w-full" value={editing.typeLabel} onChange={(e) => {
                  const map = { '单选题': 'single', '多选题': 'multi', '判断题': 'judge', '不定项': 'indefinite', '计算分析题': 'calculation', '综合题': 'comprehensive', '简答题': 'short' }
                  setEditing({ ...editing, typeLabel: e.target.value, type: map[e.target.value] || editing.type })
                }}>
                  {['单选题', '多选题', '判断题', '不定项', '计算分析题', '综合题', '简答题'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="年份">
                <input className="w-full" placeholder="如 2024" value={editing.year || ''} onChange={(e) => setEditing({ ...editing, year: e.target.value })} />
              </Field>
              <Field label="题目来源"><input className="w-full" value={editing.source || ''} onChange={(e) => setEditing({ ...editing, source: e.target.value })} /></Field>
              <Field label="来源文件"><input className="w-full" value={editing.sourceFile || ''} onChange={(e) => setEditing({ ...editing, sourceFile: e.target.value })} /></Field>
            </div>

            <Field label="题干">
              <textarea className="w-full" style={{ minHeight: 90 }} value={editing.stem || ''} onChange={(e) => setEditing({ ...editing, stem: e.target.value })} />
            </Field>

            <Field label={`选项（勾选正确答案 · 当前答案 ${editing.answer || '—'}）`}>
              <div className="space-y-2">
                {(editing.options || []).map((o, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input type="checkbox" checked={String(editing.answer || '').includes(o.key)} onChange={(e) => {
                      const cur = String(editing.answer || '').split('').filter(Boolean)
                      const next = e.target.checked ? [...new Set([...cur, o.key])].sort() : cur.filter((c) => c !== o.key)
                      setEditing({ ...editing, answer: next.join(''), answerKind: 'choice' })
                    }} />
                    <input className="w-12 text-center" value={o.key} onChange={(e) => {
                      const opts = [...editing.options]; opts[i] = { ...o, key: e.target.value.toUpperCase() }
                      setEditing({ ...editing, options: opts })
                    }} />
                    <input className="flex-1" value={o.text} onChange={(e) => {
                      const opts = [...editing.options]; opts[i] = { ...o, text: e.target.value }
                      setEditing({ ...editing, options: opts })
                    }} />
                    <button className="rounded-md px-2 py-1 text-[12px] text-[#d3454a] hover:bg-[#fff1f1]" onClick={() => setEditing({ ...editing, options: editing.options.filter((_, j) => j !== i) })}>删</button>
                  </div>
                ))}
                <button className="text-[12px] font-semibold text-[#5b5bd6] hover:underline" onClick={() => {
                  const used = (editing.options || []).map((o) => o.key)
                  const key = 'ABCDEFGH'.split('').find((k) => !used.includes(k)) || 'H'
                  setEditing({ ...editing, options: [...(editing.options || []), { key, text: '' }] })
                }}>+ 添加选项</button>
              </div>
            </Field>

            <Field label="答案（选择题请勾选上方选项；主观题在此填写参考答案文字）">
              {editing.answerKind === 'text' ? (
                <textarea className="w-full" style={{ minHeight: 80 }} value={editing.answer || ''} onChange={(e) => setEditing({ ...editing, answer: e.target.value })} />
              ) : (
                <input className="w-full" placeholder="如 ABD" value={editing.answer || ''} onChange={(e) => setEditing({ ...editing, answer: e.target.value.toUpperCase().replace(/[^A-H]/g, '') })} />
              )}
            </Field>

            <Field label="解析">
              <textarea className="w-full" style={{ minHeight: 90 }} value={editing.explain || ''} onChange={(e) => setEditing({ ...editing, explain: e.target.value })} />
            </Field>

            <Field label="知识点（可多选）">
              <div className="flex flex-wrap gap-1.5 rounded-lg border border-[#eceef5] p-2">
                {pointsOfSubject(editing.subject).map((p) => (
                  <label key={p.id} className={`cursor-pointer rounded-md px-2 py-1 text-[11px] ${(editing.knowledgePoints || []).includes(p.id) ? 'bg-[#5b5bd6] text-white' : 'bg-[#f2f3fa] text-[#6f7690]'}`}>
                    <input type="checkbox" className="hidden" checked={(editing.knowledgePoints || []).includes(p.id)} onChange={(e) => {
                      const cur = editing.knowledgePoints || []
                      const next = e.target.checked ? [...cur, p.id] : cur.filter((x) => x !== p.id)
                      setEditing({ ...editing, knowledgePoints: next, kpSource: 'manual' })
                    }} />
                    {p.name}
                  </label>
                ))}
                {!pointsOfSubject(editing.subject).length && <span className="text-[11px] text-[#a0a6b9]">该科目暂无知识点词表</span>}
              </div>
            </Field>

            <Field label="自定义标签（逗号分隔）">
              <input className="w-full" placeholder="例如：高频考点,易错" value={(editing.tags || []).join(',')} onChange={(e) => setEditing({ ...editing, tags: e.target.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean) })} />
            </Field>
          </div>
        )}
      </Modal>

      <Modal open={dupOpen} onClose={() => setDupOpen(false)} title={`重复题清理（${dupGroups.length} 组 / ${dupDeleteCount} 道可删）`} width={780}
        footer={<>
          <Btn variant="ghost" onClick={() => setDupOpen(false)}>取消</Btn>
          <Btn variant="danger" disabled={!dupDeleteCount} onClick={() => {
            const ids = dupGroups.flatMap((g) => g.items.filter((q) => q.id !== keepMap[g.key]).map((q) => q.id))
            onDeleteMany?.(ids); setDupOpen(false)
          }}><Trash2 size={15} /> 删除 {dupDeleteCount} 道重复题</Btn>
        </>}>
        {dupGroups.length ? (
          <div className="space-y-4">
            <div className="rounded-lg bg-[#f5f8ff] p-3 text-[12px] text-[#6f7690]">每组选择一道保留题，其余将被删除；做题进度保存在题目 ID 上，保留原题可避免进度丢失。</div>
            {dupGroups.map((g) => (
              <div key={g.key} className="rounded-xl border border-[#eceef5] p-4">
                <div className="text-[13px] font-semibold text-[#363c55]">{g.items[0].stem}</div>
                <div className="mt-2 space-y-1.5">
                  {g.items.map((q) => (
                    <label key={q.id} className="flex cursor-pointer items-center gap-2 rounded-lg bg-[#f8f9fd] px-3 py-2 text-[11px]">
                      <input type="radio" name={`dup-${g.key}`} checked={keepMap[g.key] === q.id} onChange={() => setKeepMap({ ...keepMap, [g.key]: q.id })} />
                      <span className="w-16 shrink-0 font-semibold text-[#5b5bd6]">{keepMap[g.key] === q.id ? '保留' : '删除'}</span>
                      <span className="min-w-0 flex-1 text-[#6f7690]">{q.subject} · 第{q.chapterNo}章 {q.chapterTitle} · 来源：{q.source}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : <Empty icon={CopyCheck} title="没有发现重复题目" hint="按科目与标准化题干查重，未发现重复内容" />}
      </Modal>
      </>)}
    </div>
  )
}
