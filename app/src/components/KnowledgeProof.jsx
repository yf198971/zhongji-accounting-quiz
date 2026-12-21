import React, { useMemo, useState } from 'react'
import { ArrowLeft, Tags, Pencil, Sparkles } from 'lucide-react'
import { Card, Btn, Tag, Empty, Modal, Progress } from './ui.jsx'
import { pointsOfSubject, pointName } from '../lib/knowledge.js'
import { SUBJECTS } from '../lib/utils.js'

export default function KnowledgeProof({ questions, onUpdateQuestion, onBack }) {
  const [subject, setSubject] = useState('中级会计实务')
  const [editing, setEditing] = useState(null)
  const [pick, setPick] = useState([])
  const [onlyUntagged, setOnlyUntagged] = useState(false)

  const tagged = questions.filter((q) => q.knowledgePoints?.length)
  const points = useMemo(() => pointsOfSubject(subject), [subject])
  const scoped = useMemo(() => questions.filter((q) => q.subject === subject && (!onlyUntagged || !q.knowledgePoints?.length)), [questions, subject, onlyUntagged])

  const groups = useMemo(() => points.map((p) => ({ ...p, items: scoped.filter((q) => q.knowledgePoints?.includes(p.id)) })), [points, scoped])

  function openEdit(q) {
    setEditing(q)
    setPick(q.knowledgePoints || [])
  }

  return (
    <div className="fade-in space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Btn variant="ghost" onClick={onBack}><ArrowLeft size={15} /> 返回题库</Btn>
            <h1 className="text-[22px] font-bold">知识点校对</h1>
          </div>
          <p className="mt-2 text-[13px] text-[#8a90a6]">全科目受控词表 · 三科 42 章 · 当前科目 {points.length} 个知识点</p>
        </div>
        <Tag tone="brand"><Tags size={13} /> 已打标 {tagged.length} 题</Tag>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-3">
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
          </select>
          <button className={`rounded-lg border px-3 py-2 text-[12px] font-semibold ${onlyUntagged ? 'border-[#5b5bd6] bg-[#efefff] text-[#5b5bd6]' : 'border-[#e8eaf3] text-[#8b91a8]'}`} onClick={() => setOnlyUntagged((v) => !v)}>
            只看未打标（{questions.filter((q) => q.subject === subject && !q.knowledgePoints?.length).length}）
          </button>
          <div className="ml-auto flex items-center gap-3 text-[12px] text-[#8b91a8]">
            <span>本页 {scoped.length} 题</span>
            <div className="w-32"><Progress value={scoped.length ? (scoped.filter((q) => q.knowledgePoints?.length).length / scoped.length) * 100 : 0} /></div>
          </div>
        </div>
      </Card>

      {!points.length ? (
        <Card><Empty icon={Sparkles} title="该科目暂无知识点词表" hint="请在题库管理中导入题目后再校对" /></Card>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {groups.map((g) => (
            <Card key={g.id} className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[14px] font-bold">{g.name}</div>
                  <div className="mt-0.5 text-[11px] text-[#9aa0b5]">第{g.chapterNo}章 {g.chapterTitle} · {g.id}</div>
                </div>
                <Tag tone={g.items.length ? 'brand' : ''}>{g.items.length} 题</Tag>
              </div>
              <div className="mt-3 space-y-1.5">
                {g.items.length ? g.items.map((q) => (
                  <div key={q.id} className="flex items-center gap-2 rounded-lg bg-[#f8f9fd] px-3 py-2">
                    <span className="shrink-0 text-[11px] font-semibold text-[#9aa0b5]">#{q.no}</span>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-[#4a5068]">{q.stem}</span>
                    <button className="text-[#9aa0b5] hover:text-[#5b5bd6]" onClick={() => openEdit(q)}><Pencil size={14} /></button>
                  </div>
                )) : <div className="rounded-lg border border-dashed border-[#e8eaf3] py-3 text-center text-[11px] text-[#a0a6b9]">暂无题目</div>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title="编辑题目知识点" width={560}
        footer={<>
          <Btn variant="ghost" onClick={() => setEditing(null)}>取消</Btn>
          <Btn onClick={() => { onUpdateQuestion?.({ ...editing, knowledgePoints: pick, kpSource: 'manual' }); setEditing(null) }}>保存</Btn>
        </>}>
        {editing && (
          <div className="space-y-4">
            <div className="rounded-lg bg-[#f7f8fc] p-3 text-[13px] font-semibold">{editing.stem}</div>
            <div className="grid grid-cols-2 gap-2">
              {pointsOfSubject(editing.subject).map((p) => (
                <label key={p.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-[#eceef5] p-2.5 text-[12px]">
                  <input type="checkbox" className="mt-0.5" checked={pick.includes(p.id)} onChange={() => setPick((v) => v.includes(p.id) ? v.filter((x) => x !== p.id) : [...v, p.id])} />
                  <span><b className="block text-[#3a4058]">{p.name}</b><span className="text-[11px] text-[#a0a6b9]">第{p.chapterNo}章</span></span>
                </label>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
