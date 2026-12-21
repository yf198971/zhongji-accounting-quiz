import React, { useMemo, useState } from 'react'
import { Settings2, DatabaseBackup, RotateCcw, Trash2, ShieldCheck, Info, ClipboardList } from 'lucide-react'
import { Card, Btn, Toggle, Tag } from './ui.jsx'
import { fmtDate, pct, SUBJECTS } from '../lib/utils.js'

const MODE_NAME = { chapter: '章节练习', random: '随机组卷', daily: '每日一练', review: '智能复习', due: '今日待复习', wrong: '错题重刷' }

export default function SettingsPage({ settings, questionCount, version, onSettingsChange, onBackup, onRestore, onReset, onResetInitial, records = [], onDeleteRecord, onDeleteManyRecords }) {
  const [busy, setBusy] = useState(false)
  const [recSubject, setRecSubject] = useState('全部科目')
  const [recMode, setRecMode] = useState('全部模式')
  const [recChecked, setRecChecked] = useState({})

  const modes = useMemo(() => ['全部模式', ...[...new Set(records.map((r) => r.mode).filter(Boolean))]], [records])
  const shownRecords = useMemo(() => [...records]
    .filter((r) => recSubject === '全部科目' || (r.subject || '').includes(recSubject))
    .filter((r) => recMode === '全部模式' || r.mode === recMode)
    .sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date))), [records, recSubject, recMode])
  const checkedIds = Object.keys(recChecked).filter((k) => recChecked[k])
  const toggleRec = (id) => setRecChecked((m) => ({ ...m, [id]: !m[id] }))
  const delOne = (r) => { if (window.confirm(`删除这条 ${r.date} 的答题记录？`)) onDeleteRecord?.(r.id) }
  const delChecked = () => {
    if (!checkedIds.length) return
    if (!window.confirm(`删除选中的 ${checkedIds.length} 条答题记录？`)) return
    onDeleteManyRecords?.(checkedIds); setRecChecked({})
  }
  const delAll = () => {
    if (!window.confirm(`⚠️ 将删除全部 ${records.length} 条答题记录，且不可恢复。进度、错题本和题目不受影响。确定继续吗？`)) return
    onDeleteManyRecords?.(records.map((r) => r.id)); setRecChecked({})
  }

  async function backup() { setBusy(true); try { await onBackup() } finally { setBusy(false) } }
  async function restore() {
    if (!window.confirm('恢复备份会覆盖当前所有题库、进度和成绩记录，确定继续吗？')) return
    setBusy(true); try { await onRestore() } finally { setBusy(false) }
  }

  return (
    <div className="fade-in mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-tight">设置与数据</h1>
        <p className="mt-1 text-[13px] text-[#8a90a6]">所有数据保存在本机，不会上传到任何服务器</p>
      </div>

      <Card className="p-6">
        <div className="mb-2 flex items-center gap-2 text-[15px] font-bold"><Settings2 size={17} className="text-[#5b5bd6]" /> 练习偏好</div>
        <div className="divide-y divide-[#f0f1f6]">
          <Toggle label="多选题漏选得一半分" hint="关闭则必须全部选对才得分。机考实际为「少选按正确项比例得分，多选/错选/不选 0 分」，此处是固定半分的练习简化规则"
            checked={!!settings.multiPartial} onChange={(v) => onSettingsChange({ multiPartial: v })} />
          <Toggle label="启用间隔重复（SM-2-lite）" hint="关闭后每日一练恢复为「最久未做优先」随机组卷，方便对比效果"
            checked={settings.srsEnabled !== false} onChange={(v) => onSettingsChange({ srsEnabled: v })} />
          <div className="flex items-center justify-between py-3">
            <div><div className="text-[14px] font-semibold">每日一练题量</div><div className="mt-0.5 text-[12px] text-[#9298ad]">每天自动生成的题目数量</div></div>
            <input className="w-24 text-center" type="number" min="1" max="200" value={settings.dailyCount}
              onChange={(e) => onSettingsChange({ dailyCount: Math.max(1, Math.min(200, +e.target.value || 20)) })} />
          </div>
          <div className="flex items-center justify-between py-3">
            <div><div className="text-[14px] font-semibold">错题自动移出阈值</div><div className="mt-0.5 text-[12px] text-[#9298ad]">连续答对指定次数后移出错题本</div></div>
            <input className="w-24 text-center" type="number" min="1" max="10" value={settings.wrongRemoveThreshold}
              onChange={(e) => onSettingsChange({ wrongRemoveThreshold: Math.max(1, Math.min(10, +e.target.value || 2)) })} />
          </div>
          {settings.srsEnabled !== false && <>
            <div className="flex items-center justify-between py-3">
              <div><div className="text-[14px] font-semibold">到期题占比</div><div className="mt-0.5 text-[12px] text-[#9298ad]">每日任务中优先安排到期的比例，其余给薄弱知识点和新题</div></div>
              <select className="w-28" value={settings.reviewRatio ?? 0.7} onChange={(e) => onSettingsChange({ reviewRatio: +e.target.value })}>
                <option value={0.5}>50%</option><option value={0.7}>70%</option><option value={0.85}>85%</option><option value={1}>100%</option>
              </select>
            </div>
            <div className="flex items-center justify-between py-3">
              <div><div className="text-[14px] font-semibold">每日新题上限</div><div className="mt-0.5 text-[12px] text-[#9298ad]">避免复习任务被新题挤满</div></div>
              <input className="w-24 text-center" type="number" min="0" max="50" value={settings.dailyNewQuota ?? 4}
                onChange={(e) => onSettingsChange({ dailyNewQuota: Math.max(0, Math.min(50, +e.target.value || 0)) })} />
            </div>
          </>}
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-4 flex items-center gap-2 text-[15px] font-bold"><DatabaseBackup size={17} className="text-[#5b5bd6]" /> 数据备份与恢复</div>
        <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#f7f8fc] p-4 text-center">
          <div><div className="text-[22px] font-bold text-[#5b5bd6]">{questionCount.toLocaleString()}</div><div className="mt-1 text-[11px] text-[#9298ad]">题库题目</div></div>
          <div><div className="text-[22px] font-bold text-[#16a34a]">本地</div><div className="mt-1 text-[11px] text-[#9298ad]">存储位置</div></div>
          <div><div className="text-[22px] font-bold text-[#f59e0b]">v{version}</div><div className="mt-1 text-[11px] text-[#9298ad]">应用版本</div></div>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Btn onClick={backup} disabled={busy}><DatabaseBackup size={15} /> 导出备份文件</Btn>
          <Btn variant="ghost" onClick={restore} disabled={busy}><RotateCcw size={15} /> 从备份恢复</Btn>
        </div>
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-[#f5f8ff] p-3 text-[12px] text-[#6f7690]">
          <Info size={15} className="mt-0.5 shrink-0 text-[#5b5bd6]" />
          <span>备份文件包含题库、做题进度、错题本、复习排期、成绩记录和设置。建议每周导出一次，存放到网盘或 U 盘。</span>
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-1 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[15px] font-bold"><ClipboardList size={17} className="text-[#5b5bd6]" /> 答题记录管理</div>
          <span className="text-[11px] text-[#9aa0b5]">共 {records.length} 条 · 当前显示 {shownRecords.length} 条</span>
        </div>
        <p className="mt-1 text-[12px] text-[#9298ad]">删除记录只影响学习统计里的历史成绩与趋势，不会删除做题进度、错题本或复习排期。</p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select value={recSubject} onChange={(e) => setRecSubject(e.target.value)} className="w-36">
            <option>全部科目</option>{SUBJECTS.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={recMode} onChange={(e) => setRecMode(e.target.value)} className="w-36">
            {modes.map((m) => <option key={m}>{m}</option>)}
          </select>
          <div className="ml-auto flex items-center gap-2">
            <Btn variant="ghost" disabled={!checkedIds.length} onClick={delChecked}><Trash2 size={14} /> 删除选中 {checkedIds.length ? `(${checkedIds.length})` : ''}</Btn>
            <Btn variant="danger" disabled={!records.length} onClick={delAll}><Trash2 size={14} /> 清空全部记录</Btn>
          </div>
        </div>

        {shownRecords.length ? (
          <div className="scroll-thin mt-4 max-h-[320px] overflow-y-auto rounded-xl border border-[#eceef5]">
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-[#f7f8fc] text-left text-[#8b91a8]">
                <tr>
                  <th className="w-9 py-2 pl-3"><input type="checkbox" checked={!!shownRecords.length && shownRecords.every((r) => recChecked[r.id])} onChange={(e) => setRecChecked((m) => { const n = { ...m }; shownRecords.forEach((r) => { n[r.id] = e.target.checked }); return n })} /></th>
                  <th className="py-2">日期</th><th>模式</th><th>科目范围</th><th>题数</th><th>正确率</th><th className="pr-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f3f8]">
                {shownRecords.map((r) => {
                  const rate = r.total ? pct(r.correct, r.total) : 0
                  return (
                    <tr key={r.id} className={recChecked[r.id] ? 'bg-[#fafaff]' : ''}>
                      <td className="py-2 pl-3"><input type="checkbox" checked={!!recChecked[r.id]} onChange={() => toggleRec(r.id)} /></td>
                      <td className="py-2">{fmtDate(r.date)} {r.time || ''}</td>
                      <td>{MODE_NAME[r.mode] || r.mode || '练习'}</td>
                      <td className="text-[#8b91a8]">{r.subject || '全部科目'}</td>
                      <td>{r.total}</td>
                      <td><Tag tone={rate >= 80 ? 'ok' : rate >= 60 ? 'warn' : 'err'}>{rate}%</Tag></td>
                      <td className="pr-3 text-right"><button className="text-[#d3454a] hover:underline" onClick={() => delOne(r)}>删除</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : <div className="mt-4 rounded-xl bg-[#f8f9fd] px-4 py-8 text-center text-[12px] text-[#9aa0b5]">{records.length ? '当前筛选下没有记录' : '暂无答题记录'}</div>}
      </Card>

      <Card className="p-6">
        <div className="mb-4 flex items-center gap-2 text-[15px] font-bold"><ShieldCheck size={17} className="text-[#5b5bd6]" /> 数据维护</div>
        <div className="flex flex-wrap gap-3">
          <Btn variant="ghost" onClick={() => { if (window.confirm('将初始 1,680 道精讲班题目重新写回题库（不会删除后续导入的题目），确定吗？')) onResetInitial() }}>恢复初始题库</Btn>
          <Btn variant="danger" onClick={() => { if (window.confirm('⚠️ 此操作会清空全部做题进度、错题本、成绩和自定义导入题目，且不可恢复。确定继续吗？')) onReset() }}><Trash2 size={15} /> 清空所有学习数据</Btn>
        </div>
      </Card>
    </div>
  )
}
