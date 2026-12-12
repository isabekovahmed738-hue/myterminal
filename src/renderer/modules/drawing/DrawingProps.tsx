import type { Drawing, FibLevel } from '../../../shared/types'
import { useSession } from '../../store/session'
import { commit } from './history'
import { toolDef } from './tools'

interface Props { paneId: string; secid: string; drawings: Drawing[]; drawing: Drawing }

/** Панель свойств выделенного объекта: стиль, текст, редактирование уровней Фибоначчи. */
export function DrawingProps({ paneId, secid, drawings, drawing: d }: Props) {
  const select = useSession((s) => s.select)
  const setClipboard = useSession((s) => s.setClipboard)
  const update = (patch: Partial<Drawing>) =>
    commit(paneId, secid, drawings.map((x) => (x.id === d.id ? { ...x, ...patch } : x)), undefined, `props:${d.id}`)
  const style = (patch: Partial<Drawing['style']>) => update({ style: { ...d.style, ...patch } })
  const setLevel = (i: number, patch: Partial<FibLevel>) => update({ levels: (d.levels ?? []).map((l, k) => (k === i ? { ...l, ...patch } : l)) })
  const isFib = d.kind.startsWith('fib')
  const hasText = d.kind === 'text' || d.kind === 'note'

  return (
    <div className="absolute right-2 top-9 z-20 w-60 max-h-[70%] overflow-auto rounded border border-line bg-bg2/95 p-2 text-xs shadow-xl" onPointerDown={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between mb-2">
        <span className="font-semibold">{toolDef(d.kind).label}</span>
        <button className="btn-ghost" onClick={() => select(null)}>✕</button>
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 items-center">
        <label className="text-mute">Цвет</label>
        <input type="color" className="h-6 p-0 w-full" value={d.style.color} onChange={(e) => style({ color: e.target.value })} />
        <label className="text-mute">Толщина</label>
        <select value={d.style.width} onChange={(e) => style({ width: Number(e.target.value) })}>
          {[1, 1.5, 2, 3, 4].map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
        <label className="text-mute">Линия</label>
        <select value={d.style.dash} onChange={(e) => style({ dash: e.target.value as Drawing['style']['dash'] })}>
          <option value="solid">сплошная</option><option value="dashed">пунктир</option><option value="dotted">точки</option>
        </select>
        <label className="text-mute">Заливка</label>
        <input type="range" min={0} max={0.6} step={0.02} value={d.style.fill} onChange={(e) => style({ fill: Number(e.target.value) })} />
        {hasText && (<>
          <label className="text-mute">Текст</label>
          <input defaultValue={d.text ?? ''} key={d.id} onBlur={(e) => update({ text: e.target.value })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
          <label className="text-mute">Размер</label>
          <input type="number" min={8} max={40} defaultValue={d.style.fontSize} key={`fs${d.id}`} onBlur={(e) => style({ fontSize: Number(e.target.value) || 12 })} />
        </>)}
      </div>

      {isFib && d.levels && (
        <div className="mt-2">
          <div className="panel-title mb-1">Уровни</div>
          {d.levels.map((l, i) => (
            <div key={i} className="flex items-center gap-1 mb-1">
              <input type="checkbox" checked={l.visible} onChange={(e) => setLevel(i, { visible: e.target.checked })} />
              <input type="number" step="any" className="w-20" defaultValue={l.value} key={`${d.id}-${i}-${l.value}`}
                onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) setLevel(i, { value: v }) }}
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
              <input type="color" className="h-6 w-8 p-0" value={l.color} onChange={(e) => setLevel(i, { color: e.target.value })} />
              <button className="btn-ghost" title="Удалить уровень" onClick={() => update({ levels: (d.levels ?? []).filter((_, k) => k !== i) })}>✕</button>
            </div>
          ))}
          <button className="btn w-full mt-1" onClick={() => update({ levels: [...(d.levels ?? []), { value: 1.5, color: '#8a93a2', visible: true }] })}>+ Добавить уровень</button>
          <label className="flex items-center gap-2 mt-2"><input type="checkbox" checked={d.showPrices !== false} onChange={(e) => update({ showPrices: e.target.checked })} />Показывать цены</label>
          {(d.kind === 'fibRetr' || d.kind === 'fibExt' || d.kind === 'fibProj') && (
            <label className="flex items-center gap-2 mt-1"><input type="checkbox" checked={!!d.extendRight} onChange={(e) => update({ extendRight: e.target.checked })} />Продлить вправо</label>
          )}
        </div>
      )}

      <div className="flex gap-1 mt-3">
        <button className="btn flex-1" onClick={() => setClipboard(d)}>Копировать</button>
        <button className="btn flex-1 !text-down" onClick={() => { commit(paneId, secid, drawings.filter((x) => x.id !== d.id)); select(null) }}>Удалить</button>
      </div>
      <div className="mt-2 text-[10px] text-mute">Ctrl+C / Ctrl+V — копировать/вставить, Del — удалить, Ctrl+Z / Ctrl+Y — отмена/повтор</div>
    </div>
  )
}
