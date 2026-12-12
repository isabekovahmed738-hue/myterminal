import { useState } from 'react'
import { useSession } from '../store/session'
import { useWs } from '../store/workspace'
import { TOOLS } from '../modules/drawing/tools'
import { commit, redoDrawing, undoDrawing } from '../modules/drawing/history'

const GROUPS = [
  { name: 'Линии', icon: '╱' }, { name: 'Фибоначчи', icon: 'ϕ' }, { name: 'Фигуры', icon: '▭' }, { name: 'Измерения', icon: '⟷' }
]

export function LeftToolbar() {
  const [open, setOpen] = useState<string | null>(null)
  const { tool, setTool } = useSession()
  const pane = useWs((s) => s.ws.panes.find((p) => p.id === s.ws.activePaneId)!)
  const secid = pane.instrument.secid
  return (
    <div className="relative flex w-11 flex-col items-center gap-1 border-r border-line bg-bg1 py-2">
      {GROUPS.map((g) => {
        const active = TOOLS.some((t) => t.group === g.name && t.kind === tool)
        return (
          <button key={g.name} title={g.name} onClick={() => setOpen(open === g.name ? null : g.name)}
            className={`h-9 w-9 rounded text-lg ${active || open === g.name ? 'bg-accent/25 text-accent' : 'text-mute hover:bg-bg3 hover:text-txt'}`}>{g.icon}</button>
        )
      })}
      <div className="my-1 h-px w-7 bg-line" />
      <button title="Отменить (Ctrl+Z)" className="h-8 w-9 rounded text-mute hover:bg-bg3 hover:text-txt" onClick={() => undoDrawing(pane.id, secid)}>↶</button>
      <button title="Повторить (Ctrl+Y)" className="h-8 w-9 rounded text-mute hover:bg-bg3 hover:text-txt" onClick={() => redoDrawing(pane.id, secid)}>↷</button>
      <button title="Удалить все рисунки на этом графике" className="h-8 w-9 rounded text-mute hover:bg-bg3 hover:text-down"
        onClick={() => { if ((pane.drawings[secid] ?? []).length && confirm(`Удалить все рисунки для ${secid} на этом графике?`)) commit(pane.id, secid, []) }}>🗑</button>
      {open && (
        <div className="absolute left-11 top-0 z-40 w-60 rounded-r border border-line bg-bg2 py-1 shadow-xl">
          <div className="panel-title px-3 py-1">{open}</div>
          {TOOLS.filter((t) => t.group === open).map((t) => (
            <button key={t.kind} className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-bg3 ${tool === t.kind ? 'text-accent' : ''}`}
              onClick={() => { setTool(tool === t.kind ? null : t.kind); setOpen(null) }}>{t.label}</button>
          ))}
        </div>
      )}
    </div>
  )
}
