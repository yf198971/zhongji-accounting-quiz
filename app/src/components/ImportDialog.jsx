import React, { useEffect, useMemo, useState } from 'react'
import {
  Upload, FolderOpen, FileText, X, Check, LoaderCircle, AlertTriangle,
  PenLine, ClipboardPaste, CopyCheck, Trash2, Replace, SkipForward, Sparkles,
} from 'lucide-react'
import { Modal, Btn, Field, Tag } from './ui.jsx'
import { importFiles, parseDocument, detectSubject, makeQuestion, questionKey } from '../lib/parser.js'
import { pointName, autoTagQuestion } from '../lib/knowledge.js'

const TYPES = [
  ['single', '单选题'], ['multi', '多选题'], ['judge', '判断题'],
  ['indefinite', '不定项选择题'], ['calculation', '计算分析题'],
  ['comprehensive', '综合题'], ['short', '简答题'],
]
const SUBJECT_OPTIONS = ['中级会计实务', '经济法', '财务管理', '未分类']
const TEXT_TYPES = ['calculation', 'comprehensive', 'short']
const emptyForm = {
  subject: '中级会计实务', chapterNo: '', chapterTitle: '', type: 'single',
  source: '2026年知了精讲班', year: '', stem: '', optionsText: '',
  answer: '', explain: '', tags: '', no: '1',
}

function optionsFromText(text) {
  return String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line, i) => {
    const m = /^([A-Fa-f])[.．、:：]\s*(.*)$/.exec(line) || /^[（(]([A-Fa-f])[）)]\s*(.*)$/.exec(line)
    return m ? { key: m[1].toUpperCase(), text: m[2] } : { key: 'ABCDEF'[i] || 'A', text: line }
  })
}

export default function ImportDialog({ open, onClose, onImported, existingQuestions = [] }) {
  const [tab, setTab] = useState('file')
  const [paths, setPaths] = useState([])
  const [source, setSource] = useState('2026年知了精讲班')
  const [subject, setSubject] = useState('auto')
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState('select')
  const [dupMode, setDupMode] = useState('skip')
  const [selectedDups, setSelectedDups] = useState(new Set())
  const [form, setForm] = useState({ ...emptyForm })
  const [pasteText, setPasteText] = useState('')
  const [singleError, setSingleError] = useState('')
  const [singleDup, setSingleDup] = useState(null)
  const [forceAdd, setForceAdd] = useState(false)

  const existingMap = useMemo(
    () => new Map(existingQuestions.map((q) => [questionKey(q), q])),
    [existingQuestions],
  )
  useEffect(() => { setForceAdd(false); setSingleDup(null) }, [form])

  async function pick(mode) {
    const api = window.electronAPI
    if (!api?.pickPaths) { alert('请在桌面应用中使用文件选择功能'); return }
    const res = await api.pickPaths(mode)
    if (res.ok) {
      setPaths((p) => [...new Set([...p, ...res.files])])
      setPreview(null); setStep('select')
    }
  }

  async function doPreview() {
    if (!paths.length) return
    setBusy(true)
    try {
      const res = await importFiles(paths, { source, subject })
      res.questions = res.questions.map((q) => q.knowledgePoints?.length ? q : { ...q, knowledgePoints: autoTagQuestion(q), kpSource: 'auto-import' })
      const unique = [], duplicates = [], batch = new Map()
      for (const q of res.questions) {
        const key = questionKey(q)
        const exist = existingMap.get(key) || batch.get(key)
        if (exist) duplicates.push({ key, incoming: q, existing: exist, insideBatch: !existingMap.has(key) })
        else { batch.set(key, q); unique.push(q) }
      }
      setPreview({ ...res, unique, duplicates })
      setSelectedDups(new Set(duplicates.map((d) => d.key)))
      setDupMode('skip')
      setStep('preview')
    } catch (e) { alert('解析失败：' + e.message) }
    finally { setBusy(false) }
  }

  function toggleDup(key) {
    setSelectedDups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key); else next.add(key)
      return next
    })
  }

  function doImport() {
    if (!preview) return
    const chosen = preview.duplicates.filter((d) => selectedDups.has(d.key))
    if (dupMode === 'skip') {
      onImported(preview.unique)
    } else if (dupMode === 'replace') {
      const replace = chosen.map((d) => ({ ...d.incoming, id: d.existing.id }))
      onImported(preview.unique, { replace })
    } else {
      const deleteIds = [...new Set(chosen.map((d) => d.existing.id))]
      onImported([...preview.unique, ...chosen.map((d) => d.incoming)], { deleteIds })
    }
    setPaths([]); setPreview(null); setStep('select'); onClose()
  }

  const currentOptions = useMemo(() => form.optionsText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    .map((line, i) => {
      const m = /^([A-Fa-f])[.．、:：]\s*(.*)$/.exec(line) || /^[（(]([A-Fa-f])[）)]\s*(.*)$/.exec(line)
      return m ? { key: m[1].toUpperCase(), text: m[2] } : { key: 'ABCDEF'[i] || 'A', text: line }
    }), [form.optionsText])

  function fillFromPaste() {
    if (!pasteText.trim()) { setSingleError('请先粘贴题目文本'); return }
    const r = parseDocument(pasteText, {
      fileName: '粘贴题目.txt',
      subject: form.subject === 'auto' ? detectSubject('') : detectSubject(form.subject),
      chapter: { no: +form.chapterNo || 0, title: form.chapterTitle || '' },
    }, form.source || '手动录入')
    if (!r.questions.length) { setSingleError('未能从粘贴文本中识别出题目，请检查答案区格式'); return }
    if (r.questions.length > 1) { setSingleError(`识别到 ${r.questions.length} 道题，单题录入一次只能添加 1 题，请改用文件导入`); return }
    const q = r.questions[0]
    setForm((f) => ({
      ...f, stem: q.stem, type: q.type,
      optionsText: q.options.map((o) => `${o.key}. ${o.text}`).join('\n'),
      answer: q.answer, explain: q.explain, year: q.year,
      chapterNo: String(q.chapterNo || f.chapterNo || ''),
      chapterTitle: q.chapterTitle || f.chapterTitle,
    }))
    setSingleError(''); setSingleDup(null); setForceAdd(false)
  }

  function submitSingle(force = false) {
    const q = makeQuestion({ ...form, options: currentOptions, no: 1 })
    if (!form.stem.trim()) { setSingleError('请填写题干'); return }
    if (!q.answer) { setSingleError('请填写答案'); return }
    if (form.type === 'judge' && !['√', '×'].includes(q.answer)) { setSingleError('判断题答案只能填 √ 或 ×'); return }
    if (!TEXT_TYPES.includes(form.type)) {
      if (q.options.length < 2) { setSingleError('至少填写 2 个选项'); return }
      if (![...q.answer].every((k) => q.options.some((o) => o.key === k))) { setSingleError('答案字母必须在选项中'); return }
    }
    const dup = existingMap.get(questionKey(q))
    if (dup && !force && !forceAdd) { setSingleDup(dup); setSingleError(''); return }
    onImported([{ ...q, knowledgePoints: q.knowledgePoints?.length ? q.knowledgePoints : autoTagQuestion(q), kpSource: 'auto-import' }])
    setForm({ ...emptyForm }); setPasteText(''); setSingleDup(null); setForceAdd(false)
    setSingleError(''); onClose()
  }

  const dupCount = preview?.duplicates.length || 0
  const chosenCount = preview?.duplicates.filter((d) => selectedDups.has(d.key)).length || 0

  return (
    <Modal open={open} onClose={onClose} title="题库导入中心" width={820}
      footer={tab === 'file' && step === 'preview' ? (
        <>
          <Btn variant="ghost" onClick={() => setStep('select')}>重新选择</Btn>
          <Btn onClick={doImport} disabled={!preview?.unique.length && !chosenCount}>
            <Check size={15} />
            {dupMode === 'skip' ? `确认入库 ${preview?.unique.length || 0} 题` :
              dupMode === 'replace' ? `入库 ${preview?.unique.length || 0} 题 + 覆盖 ${chosenCount} 题` :
                `删除 ${chosenCount} 题后入库 ${(preview?.unique.length || 0) + chosenCount} 题`}
          </Btn>
        </>
      ) : tab === 'single' ? (
        <>
          <Btn variant="ghost" onClick={onClose}>取消</Btn>
          <Btn onClick={() => submitSingle()}><Check size={15} /> {forceAdd ? '仍要添加' : '加入题库'}</Btn>
        </>
      ) : (
        <>
          <Btn variant="ghost" onClick={onClose}>取消</Btn>
          {step === 'select' && <Btn onClick={doPreview} disabled={!paths.length || busy}>
            {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Upload size={15} />} 解析并预览
          </Btn>}
        </>
      )}>
      <div className="mb-5 flex gap-2 border-b border-[#eef0f6]">
        {[['file', '文件 / 批量导入', Upload], ['single', '单题录入 / 粘贴识别', PenLine]].map(([id, label, Icon]) => (
          <button key={id} onClick={() => { setTab(id); setSingleError(''); setSingleDup(null) }}
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-[13px] font-semibold transition-colors ${tab === id ? 'border-[#5b5bd6] text-[#5b5bd6]' : 'border-transparent text-[#8b91a8] hover:text-[#5b5bd6]'}`}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === 'file' && step === 'select' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <Field label="题目来源标记">
              <input className="w-full" value={source} onChange={(e) => setSource(e.target.value)} placeholder="例如：2026年知了精讲班" />
            </Field>
            <Field label="科目（留空自动识别）">
              <select className="w-full" value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="auto">根据文件名/文件夹自动识别</option>
                {SUBJECT_OPTIONS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => pick('file')} className="flex items-center gap-3 rounded-xl border-2 border-dashed border-[#d8daea] p-5 text-left transition-colors hover:border-[#8f8fe0] hover:bg-[#fafaff]">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eeefff] text-[#5b5bd6]"><FileText size={19} /></span>
              <span><span className="block text-[13px] font-bold">选择题库文件</span><span className="mt-0.5 block text-[11px] text-[#9298ad]">PDF / DOCX / TXT / MD</span></span>
            </button>
            <button onClick={() => pick('folder')} className="flex items-center gap-3 rounded-xl border-2 border-dashed border-[#d8daea] p-5 text-left transition-colors hover:border-[#8f8fe0] hover:bg-[#fafaff]">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eeefff] text-[#5b5bd6]"><FolderOpen size={19} /></span>
              <span><span className="block text-[13px] font-bold">选择题库文件夹</span><span className="mt-0.5 block text-[11px] text-[#9298ad]">自动扫描文件夹内所有题库文件</span></span>
            </button>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between text-[12px] font-semibold text-[#6f7690]">
              <span>已选择 {paths.length} 个文件</span>
              {paths.length > 0 && <button className="text-[#9298ad] hover:text-[#e5484d]" onClick={() => setPaths([])}>清空</button>}
            </div>
            <div className="scroll-thin max-h-[190px] space-y-1.5 overflow-y-auto">
              {paths.length ? paths.map((p) => (
                <div key={p} className="flex items-center gap-2 rounded-lg bg-[#f7f8fc] px-3 py-2 text-[12px]">
                  <FileText size={14} className="shrink-0 text-[#8b91a8]" />
                  <span className="min-w-0 flex-1 truncate" title={p}>{p.split(/[\\/]/).pop()}</span>
                  <button className="text-[#a0a6b9] hover:text-[#e5484d]" onClick={() => setPaths(paths.filter((x) => x !== p))}><X size={14} /></button>
                </div>
              )) : <div className="rounded-lg border border-dashed border-[#e8eaf3] py-7 text-center text-[12px] text-[#a0a6b9]">尚未选择文件</div>}
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-lg bg-[#f5f8ff] p-3 text-[12px] text-[#6f7690]">
            <Sparkles size={15} className="mt-0.5 shrink-0 text-[#5b5bd6]" />
            <span>支持常规与多种非标准排版：1. / （1） / 【例1】 / 第1题 / Q1，同行多选项、内联答案、答案表等均会自动识别。</span>
          </div>
        </div>
      )}

      {tab === 'file' && step === 'preview' && preview && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#f1f1ff] p-4 text-center"><div className="text-[24px] font-bold text-[#5b5bd6]">{preview.unique.length}</div><div className="mt-1 text-[11px] text-[#7f86a0]">可入库题目</div></div>
            <div className="rounded-xl bg-[#fff5e6] p-4 text-center"><div className="text-[24px] font-bold text-[#d08a2a]">{dupCount}</div><div className="mt-1 text-[11px] text-[#7f86a0]">重复题目</div></div>
            <div className="rounded-xl bg-[#f7f8fc] p-4 text-center"><div className="text-[24px] font-bold text-[#8b91a8]">{preview.errors.length}</div><div className="mt-1 text-[11px] text-[#7f86a0]">识别提示</div></div>
          </div>

          {dupCount > 0 && (
            <div className="rounded-xl border border-[#f5dfae] bg-[#fffbf2] p-4">
              <div className="flex items-center gap-2 text-[13px] font-bold text-[#9a7430]"><AlertTriangle size={16} /> 检测到 {dupCount} 道重复题</div>
              <p className="mt-1 text-[11px] text-[#a3834a]">题库中已存在相同题干的题目。请选择处理方式，并勾选需要处理的重复题：</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  ['skip', '跳过重复', SkipForward],
                  ['replace', '覆盖原题目（保留做题进度）', Replace],
                  ['delete', '删除原题后导入新题', Trash2],
                ].map(([id, label, Icon]) => (
                  <button key={id} onClick={() => setDupMode(id)}
                    className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-semibold ${dupMode === id ? 'border-[#5b5bd6] bg-[#efefff] text-[#5b5bd6]' : 'border-[#eadfc7] bg-white text-[#8b7a55] hover:border-[#c9b98f]'}`}>
                    <Icon size={13} /> {label}
                  </button>
                ))}
                <button className="ml-auto text-[11px] font-semibold text-[#5b5bd6] hover:underline"
                  onClick={() => setSelectedDups(selectedDups.size === dupCount ? new Set() : new Set(preview.duplicates.map((d) => d.key)))}>
                  {selectedDups.size === dupCount ? '取消全选' : '全选重复题'}
                </button>
              </div>
              <div className="scroll-thin mt-3 max-h-[170px] space-y-1.5 overflow-y-auto">
                {preview.duplicates.map((d) => (
                  <label key={d.key} className="flex cursor-pointer items-start gap-2 rounded-lg bg-white p-2 text-[11px]">
                    <input type="checkbox" className="mt-1" checked={selectedDups.has(d.key)} onChange={() => toggleDup(d.key)} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-[#4a5068]">{d.incoming.stem}</div>
                      <div className="mt-0.5 text-[#9aa0b5]">
                        {d.insideBatch ? '本次导入内部重复' : `库中已有：${d.existing.subject} · ${d.existing.chapterTitle || '未分章节'} · 来源 ${d.existing.source}`}
                      </div>
                    </div>
                    <Tag tone="warn">{d.insideBatch ? '批内重复' : '重复'}</Tag>
                  </label>
                ))}
              </div>
            </div>
          )}

          {preview.errors.length > 0 && (
            <div className="scroll-thin max-h-28 overflow-y-auto rounded-lg bg-[#f7f8fc] p-3 text-[11px] leading-6 text-[#7b829c]">
              {preview.errors.slice(0, 20).map((e, i) => <div key={i}>· {e}</div>)}
            </div>
          )}
          {preview.unique.length > 0 && (
            <div>
              <div className="mb-2 text-[12px] font-bold text-[#6f7690]">可入库题目预览（前 5 题）</div>
              <div className="space-y-2">
                {preview.unique.slice(0, 5).map((q) => (
                  <div key={q.id} className="rounded-lg border border-[#eceef5] p-3">
                    <div className="flex gap-2"><Tag tone="brand">{q.typeLabel}</Tag><Tag>第{q.chapterNo}章 {q.chapterTitle}</Tag>{q.year && <Tag tone="warn">{q.year}</Tag>}</div>
                    <div className="mt-2 line-clamp-2 text-[12px] text-[#4a5068]">{q.stem}</div>
                    {q.knowledgePoints?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">{q.knowledgePoints.map((id) => <Tag key={id} tone="brand">{pointName(id)}</Tag>)}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'single' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#f7f8fc] p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[13px] font-bold"><ClipboardPaste size={15} className="text-[#5b5bd6]" /> 粘贴题目自动识别</div>
              <button className="text-[11px] text-[#9aa0b5] hover:text-[#5b5bd6]" onClick={() => setPasteText('1.【单选·2023】示例题干？（ ）\nA.选项一\nB.选项二\n参考答案\n1.【答案】A\n【解析】示例解析。')}>填入示例</button>
            </div>
            <textarea className="h-24 w-full resize-none text-[12px]" placeholder="把一整道题（含选项和答案）粘贴到这里，点「识别并填充」自动填写下方表单…" value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
            <Btn variant="soft" className="mt-2" onClick={fillFromPaste}><Sparkles size={14} /> 识别并填充</Btn>
          </div>

          <div className="grid grid-cols-4 gap-3">
            <Field label="科目">
              <select className="w-full" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}>
                {SUBJECT_OPTIONS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="章节号">
              <input className="w-full" type="number" min="0" value={form.chapterNo} onChange={(e) => setForm({ ...form, chapterNo: e.target.value })} placeholder="如 1" />
            </Field>
            <Field label="题型">
              <select className="w-full" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="年份">
              <input className="w-full" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} placeholder="如 2024" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="章节名称"><input className="w-full" value={form.chapterTitle} onChange={(e) => setForm({ ...form, chapterTitle: e.target.value })} placeholder="如 总论" /></Field>
            <Field label="题目来源"><input className="w-full" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} /></Field>
          </div>
          <Field label="题干">
            <textarea className="h-20 w-full resize-none" value={form.stem} onChange={(e) => setForm({ ...form, stem: e.target.value })} placeholder="请输入题干" />
          </Field>
          {form.type !== 'judge' && (
            <Field label="选项（每行一个，可写 A. 选项内容；计算/简答题可不填）">
              <textarea className="h-24 w-full resize-none" value={form.optionsText} onChange={(e) => setForm({ ...form, optionsText: e.target.value })} placeholder={'A. 选项一\nB. 选项二\nC. 选项三\nD. 选项四'} />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label={form.type === 'judge' ? '答案（√ 或 ×）' : TEXT_TYPES.includes(form.type) ? '参考答案（文本）' : '答案（如 A / ABCD）'}>
              <input className="w-full" value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} />
              {form.type === 'judge' && <div className="mt-2 flex gap-2">
                <Btn variant="soft" onClick={() => setForm({ ...form, answer: '√' })}>√ 正确</Btn>
                <Btn variant="soft" onClick={() => setForm({ ...form, answer: '×' })}>× 错误</Btn>
              </div>}
            </Field>
            <Field label="标签（逗号分隔，可选）">
              <input className="w-full" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="如 高频考点,易错" />
            </Field>
          </div>
          <Field label="解析（可选）">
            <textarea className="h-20 w-full resize-none" value={form.explain} onChange={(e) => setForm({ ...form, explain: e.target.value })} />
          </Field>

          {singleError && <div className="flex items-center gap-2 rounded-lg bg-[#fff1f1] p-3 text-[12px] text-[#c9383d]"><AlertTriangle size={15} /> {singleError}</div>}
          {singleDup && (
            <div className="rounded-lg border border-[#f5dfae] bg-[#fffbf2] p-3 text-[12px] text-[#9a7430]">
              <div className="flex items-center gap-2 font-bold"><CopyCheck size={15} /> 题库中已有相同题目</div>
              <div className="mt-1">来源：{singleDup.source} · {singleDup.subject} · {singleDup.chapterTitle || '未分章节'}</div>
              <div className="mt-2 flex gap-2">
                <button className="font-semibold text-[#5b5bd6] hover:underline" onClick={() => { setForceAdd(true); setTimeout(() => submitSingle(true), 0) }}>仍要添加为新题</button>
                <span className="text-[#b49b68]">· 也可到题库管理里清理重复题</span>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
