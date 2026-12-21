import React from 'react'
import { createPortal } from 'react-dom'

export function Card({ className = '', children, ...rest }) {
  return <div className={`card ${className}`} {...rest}>{children}</div>
}

export function Btn({ variant = 'primary', className = '', children, ...rest }) {
  const map = { primary: 'btn-primary', ghost: 'btn-ghost', soft: 'btn-soft', danger: 'btn-danger' }
  return <button className={`btn ${map[variant] || ''} ${className}`} {...rest}>{children}</button>
}

export function Tag({ tone = '', children, className = '' }) {
  return <span className={`tag ${tone ? 'tag-' + tone : ''} ${className}`}>{children}</span>
}

export function Progress({ value, color = '#5b5bd6', height = 8, className = '' }) {
  return (
    <div className={`w-full overflow-hidden rounded-full bg-[#eceefa] ${className}`} style={{ height }}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
    </div>
  )
}

export function Empty({ icon: Icon, title, hint, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {Icon && <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f1f2fb] text-[#8b8fd0]"><Icon size={30} /></div>}
      <div className="text-[15px] font-semibold text-[#3a4058]">{title}</div>
      {hint && <div className="mt-1.5 max-w-sm text-[13px] text-[#9298ad]">{hint}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Modal({ open, onClose, title, children, width = 620, footer }) {
  if (!open) return null
  // 用 Portal 挂到 body，避免被祖先元素的 transform/filter 创建的新包含块影响
  // （否则 position:fixed 会相对祖先而非视口定位，导致弹窗在矮窗口下顶部被裁）
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-[#151a30]/45 p-4 backdrop-blur-[2px] sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <div className="pop my-auto flex max-h-none w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" style={{ width, maxHeight: 'calc(100vh - 48px)' }}>
        <div className="flex shrink-0 items-center justify-between border-b border-[#eef0f6] px-6 py-4">
          <div className="text-[16px] font-bold">{title}</div>
          <button className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9aa0b5] hover:bg-[#f3f4f9]" onClick={onClose}>✕</button>
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex shrink-0 justify-end gap-2 border-t border-[#eef0f6] bg-[#fbfbfe] px-6 py-3.5">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
      <div>
        <div className="text-[14px] font-semibold">{label}</div>
        {hint && <div className="mt-0.5 text-[12px] text-[#9298ad]">{hint}</div>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-[#5b5bd6]' : 'bg-[#d8dbe8]'}`}
      >
        <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${checked ? 'left-[23px]' : 'left-[3px]'}`} />
      </button>
    </label>
  )
}

export function StatCard({ icon: Icon, label, value, suffix, tone = '#5b5bd6', hint, onClick }) {
  const inner = (
    <>
      <div className="absolute -right-6 -top-7 h-24 w-24 rounded-full opacity-[.07]" style={{ background: tone }} />
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[12px] font-medium text-[#8b91a8]">{label}</div>
          <div className="mt-2 text-[28px] font-bold leading-none tracking-tight">{value}<span className="ml-1 text-[13px] font-medium text-[#9aa0b5]">{suffix}</span></div>
          {hint && <div className="mt-2 text-[11px] text-[#a0a6b9]">{hint}</div>}
        </div>
        {Icon && <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: tone + '16', color: tone }}><Icon size={19} /></div>}
      </div>
    </>
  )
  if (!onClick) return <Card className="relative overflow-hidden p-5">{inner}</Card>
  return <button onClick={onClick} className="card relative block w-full overflow-hidden p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0">{inner}<span className="absolute bottom-3 right-4 text-[11px] font-semibold" style={{ color: tone }}>点击开始 →</span></button>
}

export function Field({ label, children, className = '' }) {
  return <div className={className}><div className="mb-1.5 text-[12px] font-semibold text-[#6f7690]">{label}</div>{children}</div>
}
