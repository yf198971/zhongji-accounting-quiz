import React, { useEffect, useMemo, useState } from 'react'
import {
  LayoutDashboard, Layers3, Dices, CalendarDays, BookMarked, Database,
  BarChart3, Settings2, Upload, DatabaseBackup, GraduationCap,
} from 'lucide-react'
import INITIAL_QUESTIONS from './data/questions.json'
import { loadAll, get, put, putMany, remove, clearStore, exportBackup, importBackup, DEFAULT_SETTINGS } from './lib/db.js'
import { pickLRU, todayKey } from './lib/utils.js'
import { gradeOf, schedule, migrateProgress, buildReviewQueue, buildDueQueue, dueCount } from './lib/srs.js'
import { questionKey } from './lib/parser.js'
import { autoTagQuestion } from './lib/knowledge.js'
import { Btn, Tag } from './components/ui.jsx'
import Dashboard from './components/Dashboard.jsx'
import Practice from './components/Practice.jsx'
import WrongBook from './components/WrongBook.jsx'
import Bank from './components/Bank.jsx'
import Stats from './components/Stats.jsx'
import SettingsPage from './components/SettingsPage.jsx'
import ImportDialog from './components/ImportDialog.jsx'

const NAV = [
  { id: 'dashboard', label: '学习总览', icon: LayoutDashboard },
  { id: 'practice', label: '刷题练习', icon: Layers3 },
  { id: 'wrong', label: '错题本', icon: BookMarked },
  { id: 'bank', label: '题库管理', icon: Database },
  { id: 'stats', label: '学习统计', icon: BarChart3 },
  { id: 'settings', label: '设置与数据', icon: Settings2 },
]
const TITLES = { dashboard: '学习总览', practice: '刷题练习', wrong: '错题本', bank: '题库管理', stats: '学习统计', settings: '设置与数据' }

export default function App() {
  const [data, setData] = useState(null)
  const [page, setPage] = useState('dashboard')
  const [mode, setMode] = useState('chapter')
  const [dailyQueue, setDailyQueue] = useState([])
  const [reviewQueue, setReviewQueue] = useState([])
  const [focusQueue, setFocusQueue] = useState([])
  const [focusTitle, setFocusTitle] = useState('')
  const [session, setSession] = useState(null)
  const [resumeQueue, setResumeQueue] = useState([])
  const [importOpen, setImportOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [version, setVersion] = useState('1.0.0')

  const notify = (msg) => { setToast(msg); setTimeout(() => setToast(''), 3200) }

  async function reload() {
    const d = await loadAll()
    setData(d)
    return d
  }

  useEffect(() => {
    ;(async () => {
      let d = await loadAll()
      const fresh = !d.questions.length
      if (fresh) {
        await putMany('questions', INITIAL_QUESTIONS)
        for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) await put('settings', { key, value })
      }
      // 内置题库版本升级：补齐新增章节题目，不影响用户导入的题目和做题进度
      const bankVer = await get('settings', 'bankVersion')
      if (fresh || !bankVer || bankVer.value < 2) {
        await putMany('questions', INITIAL_QUESTIONS)
        await put('settings', { key: 'bankVersion', value: 2 })
      }
      // v3：补齐知识点标签，只补充缺失项，不覆盖用户已校对过的标签
      const ver3 = await get('settings', 'bankVersion')
      if (!ver3 || ver3.value < 3) {
        const initialMap = new Map(INITIAL_QUESTIONS.filter((q) => q.knowledgePoints?.length).map((q) => [q.id, q.knowledgePoints]))
        const patch = []
        for (const q of d.questions) {
          if (!q.knowledgePoints?.length && initialMap.has(q.id)) {
            patch.push({ ...q, knowledgePoints: initialMap.get(q.id), kpSource: 'pilot-v1' })
          }
        }
        if (patch.length) await putMany('questions', patch)
        await put('settings', { key: 'bankVersion', value: 3 })
      }
      // v4：全科目知识点标签（已人工校对/导入的标签不覆盖）
      const ver4 = await get('settings', 'bankVersion')
      if (!ver4 || ver4.value < 4) {
        const initialMap = new Map(INITIAL_QUESTIONS.filter((q) => q.knowledgePoints?.length).map((q) => [q.id, q.knowledgePoints]))
        const patch = []
        for (const q of d.questions) {
          if (!q.knowledgePoints?.length && initialMap.has(q.id)) {
            patch.push({ ...q, knowledgePoints: initialMap.get(q.id), kpSource: q.kpSource || 'auto' })
          }
        }
        if (patch.length) await putMany('questions', patch)
        await put('settings', { key: 'bankVersion', value: 4 })
      }
      // v5：间隔重复字段迁移，只补缺失字段，不覆盖已有排期
      const ver5 = await get('settings', 'srsVersion')
      if (!ver5 || ver5.value < 1) {
        const today = todayKey()
        const patch = d.progress.map((p) => migrateProgress(p, today, p.qid))
        if (patch.length) await putMany('progress', patch)
        for (const [key, value] of Object.entries({ srsEnabled: true, reviewRatio: 0.7, dailyNewQuota: 4 })) {
          if (!(await get('settings', key))) await put('settings', { key, value })
        }
        await put('settings', { key: 'srsVersion', value: 1 })
      }
      d = await loadAll()
      setData(d)
      const saved = await get('sessions', 'current')
      if (saved && saved.qids?.length) setSession(saved)
      if (window.electronAPI?.getVersion) window.electronAPI.getVersion().then((v) => setVersion(v)).catch(() => {})
    })().catch((e) => notify('数据加载失败：' + e.message))
  }, [])

  const progressMap = useMemo(() => Object.fromEntries((data?.progress || []).map((p) => [p.qid, p])), [data?.progress])
  const questions = data?.questions || []
  const settings = data?.settings || DEFAULT_SETTINGS

  async function changeSettings(patch) {
    for (const [key, value] of Object.entries(patch)) await put('settings', { key, value })
    setData((d) => ({ ...d, settings: { ...d.settings, ...patch } }))
  }

  async function handleAnswer(q, value, result) {
    const prev = progressMap[q.id] || { qid: q.id, attempts: 0, correct: 0, wrongCount: 0, rightStreak: 0, inWrongBook: false }
    let entry = {
      ...prev,
      attempts: (prev.attempts || 0) + 1,
      correct: (prev.correct || 0) + (result.correct ? 1 : 0),
      lastAt: new Date().toISOString(),
      lastCorrect: result.correct,
      lastAnswer: value,
    }
    if (result.correct) {
      entry.rightStreak = (prev.rightStreak || 0) + 1
      if (entry.rightStreak >= settings.wrongRemoveThreshold && prev.inWrongBook) {
        entry.inWrongBook = false; entry.rightStreak = 0
        notify(`「${q.chapterTitle}」一道错题已掌握，移出错题本`)
      }
    } else {
      entry.wrongCount = (prev.wrongCount || 0) + 1
      entry.rightStreak = 0
      entry.inWrongBook = true
    }
    if (settings.srsEnabled !== false) {
      Object.assign(entry, schedule(entry, gradeOf(result), todayKey()))
    }
    await put('progress', entry)
    setData((d) => ({ ...d, progress: [...d.progress.filter((p) => p.qid !== q.id), entry] }))
  }

  function dayDiff(a, b) {
    if (!a || !b) return 999
    return Math.round((new Date(b) - new Date(a)) / 86400000)
  }

  async function handleFinish(r) {
    setResumeQueue([])
    await put('records', r)
    let patch = {}
    const today = todayKey()
    if (r.mode === 'daily') {
      const entry = (data.daily || []).find((d) => d.date === today) || { date: today, qids: (dailyQueue || []).map((q) => q.id), doneIds: [] }
      entry.doneIds = [...new Set([...(entry.doneIds || []), ...r.details.map((d) => d.qid)])]
      await put('daily', entry)
      if (settings.lastDailyDate !== today) {
        patch.streak = dayDiff(settings.lastDailyDate, today) === 1 ? (settings.streak || 0) + 1 : 1
        patch.lastDailyDate = today
      }
    }
    for (const [key, value] of Object.entries(patch)) await put('settings', { key, value })
    setData((d) => ({
      ...d,
      records: [...d.records, r],
      daily: r.mode === 'daily' ? [...d.daily.filter((x) => x.date !== today), (d.daily || []).find((x) => x.date === today) || { date: today, qids: [], doneIds: [] }] : d.daily,
      settings: { ...d.settings, ...patch },
    }))
  }

  async function setWrong(qid, flag) {
    const prev = progressMap[qid] || { qid, attempts: 0, correct: 0 }
    const entry = { ...prev, inWrongBook: flag, rightStreak: 0 }
    await put('progress', entry)
    setData((d) => ({ ...d, progress: [...d.progress.filter((p) => p.qid !== qid), entry] }))
  }

  function startFocus(list, title) {
    setResumeQueue([])
    setFocusQueue(list || [])
    setFocusTitle(title || '专项练习')
    setMode('focus')
    setPage('practice')
  }

  async function start(m) {
    setResumeQueue([])
    setMode(m)
    const ex = Object.values(progressMap).filter((p) => p.lastAt && Date.now() - new Date(p.lastAt).getTime() < 30 * 60000).map((p) => p.qid)
    const count = Math.min(settings.dailyCount || 20, questions.length)
    if (m === 'review' || m === 'due') {
      const q = m === 'due'
        ? buildDueQueue({ questions, progressMap, count, exclude: ex })
        : buildReviewQueue({ questions, progressMap, count, settings, exclude: ex })
      setReviewQueue(q)
      setPage('practice')
      return
    }
    if (m === 'daily') {
      const today = todayKey()
      let d = (data.daily || []).find((x) => x.date === today)
      if (!d) {
        const qids = (settings.srsEnabled === false
          ? pickLRU(questions, progressMap, count, ex)
          : buildReviewQueue({ questions, progressMap, count, settings, exclude: ex })
        ).map((q) => q.id)
        d = { date: today, qids, doneIds: [] }
        await put('daily', d)
        setData((prev) => ({ ...prev, daily: [...prev.daily, d] }))
      }
      const map = Object.fromEntries(questions.map((q) => [q.id, q]))
      setDailyQueue((d.qids || []).map((id) => map[id]).filter(Boolean))
    }
    setPage('practice')
  }

  async function saveSession(snap) {
    await put('sessions', { id: 'current', ...snap })
    setSession({ id: 'current', ...snap })
  }

  async function clearSession() {
    // 立即清 state 隐藏横幅，再异步删库；同时清残留队列，避免切页时自动写回
    setSession(null)
    setResumeQueue([])
    await remove('sessions', 'current')
  }

  function resumeSession() {
    if (!session?.qids?.length) return
    const map = Object.fromEntries(questions.map((q) => [q.id, q]))
    const list = session.qids.map((id) => map[id]).filter(Boolean)
    if (!list.length) { clearSession(); notify('原练习的题目已不存在，无法继续'); return }
    setResumeQueue(list)
    setMode(session.mode || 'chapter')
    setPage('practice')
  }

  async function saveNote(qid, text) {
    const note = { id: qid, qid, text, updatedAt: new Date().toISOString() }
    await put('notes', note)
    setData((d) => ({ ...d, notes: [...(d.notes || []).filter((n) => n.qid !== qid), note] }))
    notify('笔记已保存')
  }

  async function backup() {
    const json = JSON.stringify(await exportBackup(), null, 2)
    const name = `中级会计刷题-备份-${todayKey()}.json`
    const api = window.electronAPI
    if (api?.saveJson) {
      const res = await api.saveJson(name, json)
      if (res.ok) notify(`备份已保存：${res.path}`)
      else if (!res.canceled) notify('备份失败：' + res.error)
    } else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
      a.download = name; a.click(); URL.revokeObjectURL(a.href)
      notify('备份文件已下载')
    }
  }

  async function restore() {
    const api = window.electronAPI
    let text
    if (api?.openJson) {
      const res = await api.openJson()
      if (!res.ok) { if (!res.canceled) notify('读取失败：' + res.error); return }
      text = res.content
    } else {
      const input = document.createElement('input')
      input.type = 'file'; input.accept = '.json'
      text = await new Promise((resolve) => { input.onchange = () => input.files[0]?.text().then(resolve); input.click() })
    }
    try {
      await importBackup(JSON.parse(text))
      await reload()
      notify('备份恢复成功')
    } catch (e) { notify('恢复失败：' + e.message) }
  }

  async function resetAll() {
    for (const s of ['questions', 'progress', 'records', 'daily', 'settings', 'sources', 'notes']) await clearStore(s)
    await putMany('questions', INITIAL_QUESTIONS)
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) await put('settings', { key, value })
    await put('settings', { key: 'bankVersion', value: 4 })
    await put('settings', { key: 'srsVersion', value: 1 })
    await reload(); setPage('dashboard'); notify('已清空并恢复初始状态')
  }

  async function resetInitial() {
    await putMany('questions', INITIAL_QUESTIONS)
    await reload(); notify('初始题库已恢复')
  }

  async function imported(list, options = {}) {
    const { replace = [], deleteIds = [] } = options
    const tagged = (arr) => arr.map((q) => q.knowledgePoints?.length ? q : { ...q, knowledgePoints: autoTagQuestion(q), kpSource: 'auto-import' })
    const newList = tagged(list)
    const newReplace = tagged(replace)
    for (const id of deleteIds) await remove('questions', id)
    if (newReplace.length) await putMany('questions', newReplace)
    if (newList.length) await putMany('questions', newList)
    await reload()
    const parts = []
    if (newList.length) parts.push(`新增 ${newList.length} 题`)
    if (newReplace.length) parts.push(`覆盖 ${newReplace.length} 题`)
    if (deleteIds.length) parts.push(`删除 ${deleteIds.length} 题`)
    const kpCount = [...newList, ...newReplace].filter((q) => q.knowledgePoints?.length).length
    if (kpCount) parts.push(`自动识别知识点 ${kpCount} 题`)
    notify(parts.join(' · ') || '没有需要处理的题目')
  }

  async function deleteMany(ids) {
    for (const id of ids) await remove('questions', id)
    await reload(); notify(`已删除 ${ids.length} 道重复题目`)
  }

  async function deleteRecord(id) {
    await remove('records', id)
    setData((d) => ({ ...d, records: d.records.filter((r) => r.id !== id) }))
  }

  async function deleteManyRecords(ids) {
    for (const id of ids) await remove('records', id)
    const set = new Set(ids)
    setData((d) => ({ ...d, records: d.records.filter((r) => !set.has(r.id)) }))
    notify(`已删除 ${ids.length} 条答题记录`)
  }

  async function updateQuestion(q) {
    await put('questions', q)
    setData((d) => ({ ...d, questions: d.questions.map((x) => x.id === q.id ? q : x) }))
    notify('题目信息已保存')
  }

  async function deleteQuestion(id) {
    await remove('questions', id)
    setData((d) => ({ ...d, questions: d.questions.filter((x) => x.id !== id) }))
    notify('题目已删除')
  }

  if (!data) return (
    <div className="flex h-screen flex-col items-center justify-center gap-4">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#eeefff] text-[#5b5bd6]"><GraduationCap size={28} /></div>
      <div className="text-[15px] font-bold">正在加载题库…</div>
      <div className="h-1 w-40 overflow-hidden rounded-full bg-[#e8eaf3]"><div className="h-full w-1/2 animate-pulse rounded-full bg-[#5b5bd6]" /></div>
    </div>
  )

  const pageName = {
    dashboard: '学习总览', practice: '刷题练习', wrong: '错题本',
    bank: '题库管理', stats: '学习统计', settings: '设置与数据',
  }[page]

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="flex w-[228px] shrink-0 flex-col bg-gradient-to-b from-[#20243d] to-[#2b2f50] text-white">
        <div className="flex items-center gap-3 px-6 py-7">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7b7bec] to-[#5b5bd6] shadow-lg shadow-[#5b5bd6]/30"><GraduationCap size={21} /></div>
          <div>
            <div className="text-[14px] font-bold leading-tight">中级会计</div>
            <div className="text-[11px] text-[#a9aed0]">智能刷题助手</div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {[
            ['dashboard', LayoutDashboard, '学习总览'],
            ['practice', Layers3, '刷题练习'],
            ['wrong', BookMarked, '错题本'],
            ['bank', Database, '题库管理'],
            ['stats', BarChart3, '学习统计'],
            ['settings', Settings2, '设置与数据'],
          ].map(([id, Icon, label]) => {
            const active = page === id || (id === 'practice' && page === 'practice')
            const badge = id === 'wrong' ? data.progress.filter((p) => p.inWrongBook).length : 0
            return (
              <button key={id} onClick={() => {
                if (id === 'practice') { setPage('practice'); setMode('chapter') } else setPage(id)
              }} className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-[13px] font-medium transition-all ${active ? 'bg-white/12 text-white shadow-sm' : 'text-[#b9bdd8] hover:bg-white/6 hover:text-white'}`}>
                <Icon size={17} className={active ? 'text-[#a9a9ff]' : ''} />
                <span className="flex-1 text-left">{label}</span>
                {badge > 0 && <span className="rounded-md bg-[#f59e0b] px-1.5 py-0.5 text-[10px] font-bold text-white">{badge}</span>}
              </button>
            )
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[72px] shrink-0 items-center justify-between border-b border-[#e8eaf3] bg-white/85 px-8 backdrop-blur">
          <div className="flex items-center gap-3">
            <h2 className="text-[15px] font-bold">{pageName}</h2>
            <Tag tone="brand">本地离线</Tag>
          </div>
          <div className="flex items-center gap-2">
            <Btn variant="ghost" onClick={backup}><DatabaseBackup size={15} /> 备份</Btn>
            <Btn onClick={() => setImportOpen(true)}><Upload size={15} /> 导入题库</Btn>
          </div>
        </header>

        <main className="scroll-thin flex-1 overflow-y-auto p-8">
          {page === 'dashboard' && <Dashboard questions={data.questions} progressMap={Object.fromEntries(data.progress.map((p) => [p.qid, p]))} records={data.records} daily={data.daily} settings={data.settings} srsDue={dueCount(Object.fromEntries(data.progress.map((p) => [p.qid, p])), todayKey(), new Set(data.questions.map((q) => q.id)))} onStart={start} onNavigate={setPage} session={session} onResume={resumeSession} onDiscardSession={clearSession} />}
          {page === 'practice' && <Practice key={mode} mode={mode} questions={data.questions} progressMap={Object.fromEntries(data.progress.map((p) => [p.qid, p]))} notesMap={Object.fromEntries((data.notes || []).map((n) => [n.qid, n]))} onSaveNote={saveNote} settings={data.settings} dailyQueue={dailyQueue} reviewQueue={reviewQueue} focusQueue={focusQueue} focusTitle={focusTitle} session={session} onSaveSession={saveSession} onClearSession={clearSession} resumeQueue={resumeQueue} onAnswer={handleAnswer} onFinish={handleFinish} onExit={() => setPage('dashboard')} onSettings={() => setPage('settings')} onUpdateQuestion={updateQuestion} />}
          {page === 'wrong' && <WrongBook questions={data.questions} progressMap={Object.fromEntries(data.progress.map((p) => [p.qid, p]))} settings={data.settings} onAnswer={handleAnswer} onFinish={handleFinish} onSetWrong={setWrong} onExit={() => setPage('dashboard')} onUpdateQuestion={updateQuestion} notesMap={Object.fromEntries((data.notes || []).map((n) => [n.qid, n]))} onSaveNote={saveNote} onSaveSession={saveSession} onClearSession={clearSession} />}
          {page === 'bank' && <Bank questions={data.questions} progressMap={Object.fromEntries(data.progress.map((p) => [p.qid, p]))} notesMap={Object.fromEntries((data.notes || []).map((n) => [n.qid, n]))} onSaveNote={saveNote} onUpdateQuestion={updateQuestion} onDeleteQuestion={deleteQuestion} onDeleteMany={deleteMany} onOpenImport={() => setImportOpen(true)} onNavigate={setPage} />}
          {page === 'stats' && <Stats questions={data.questions} records={data.records} progressMap={Object.fromEntries(data.progress.map((p) => [p.qid, p]))} onPractice={startFocus} />}
          {page === 'settings' && <SettingsPage settings={data.settings} questionCount={data.questions.length} version={version} onSettingsChange={(patch) => {
            setData((d) => ({ ...d, settings: { ...d.settings, ...patch } }))
            Object.entries(patch).forEach(([k, v]) => put('settings', { key: k, value: v }))
          }} onBackup={backup} onRestore={restore} onReset={resetAll} onResetInitial={resetInitial} records={data.records} onDeleteRecord={deleteRecord} onDeleteManyRecords={deleteManyRecords} />}
        </main>
      </div>

      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} onImported={imported} existingQuestions={questions} />
      {toast && <div className="pop fixed bottom-7 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-[#222640] px-5 py-3 text-[13px] font-medium text-white shadow-xl">{toast}</div>}
    </div>
  )
}
