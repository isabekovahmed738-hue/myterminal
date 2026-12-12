import { useRef } from 'react'
import { create } from 'zustand'

// Electron не поддерживает window.prompt(), поэтому используем собственный диалог.
interface P { title: string; value: string; resolve: ((v: string | null) => void) | null }
const usePrompt = create<P>(() => ({ title: '', value: '', resolve: null }))

export function askText(title: string, value = ''): Promise<string | null> {
  return new Promise((resolve) => usePrompt.setState({ title, value, resolve }))
}

export function PromptHost() {
  const { title, value, resolve } = usePrompt()
  const ref = useRef<HTMLInputElement>(null)
  if (!resolve) return null
  const close = (v: string | null) => { usePrompt.setState({ resolve: null }); resolve(v) }
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50" key={title + value} onClick={() => close(null)}>
      <div className="w-80 rounded border border-line bg-bg1 p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 text-sm">{title}</div>
        <input ref={ref} autoFocus className="w-full" defaultValue={value}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') close((e.target as HTMLInputElement).value.trim() || null); if (e.key === 'Escape') close(null) }} />
        <div className="mt-3 flex justify-end gap-2"><button className="btn" onClick={() => close(null)}>Отмена</button><button className="btn-primary" onClick={() => close(ref.current?.value.trim() || null)}>OK</button></div>
      </div>
    </div>
  )
}
