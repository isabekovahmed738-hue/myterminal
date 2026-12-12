import { useState } from 'react'
import type { IndicatorConfig, IndicatorType } from '../../../shared/types'
import { useWs } from '../../store/workspace'
import { INDICATORS, INDICATOR_LIST, createIndicator } from './registry'

/** Диалог: выбор индикатора из библиотеки (id = 'new') или правка параметров/цветов/толщины существующего. */
export function IndicatorDialog({ paneId, id, onClose }: { paneId: string; id: string; onClose: () => void }) {
  const pane = useWs((s) => s.ws.panes.find((p) => p.id === paneId)!)
  const existing = pane.indicators.find((i) => i.id === id)
  const [type, setType] = useState<IndicatorType>('sma')
  const [draft, setDraft] = useState<IndicatorConfig>(() => existing ?? createIndicator('sma'))
  const def = INDICATORS[draft.type]
  const isNew = !existing

  const pick = (t: IndicatorType) => { setType(t); setDraft(createIndicator(t)) }
  const save = () => {
    if (isNew) useWs.getState().addIndicator(paneId, draft)
    else useWs.getState().updateIndicator(paneId, draft)
    onClose()
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onPointerDown={(e) => e.stopPropagation()} onClick={onClose}>
      <div className="w-[420px] rounded border border-line bg-bg1 p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 text-sm font-semibold">{isNew ? 'Добавить индикатор' : `Настройки: ${def.name}`}</div>
        {isNew && (
          <div className="mb-3 grid grid-cols-3 gap-1">
            {INDICATOR_LIST.map((d) => (
              <button key={d.type} className={`btn ${type === d.type ? '!bg-accent text-white' : ''}`} onClick={() => pick(d.type)}>{d.name}</button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 items-center">
          {def.params.map((p) => (
            <div key={p.key} className="contents">
              <label className="text-mute">{p.label}</label>
              {p.options ? (
                <select value={String(draft.params[p.key])} onChange={(e) => setDraft({ ...draft, params: { ...draft.params, [p.key]: e.target.value } })}>
                  {p.options.map((o) => <option key={o}>{o}</option>)}
                </select>
              ) : (
                <input type="number" min={p.min} max={p.max} step={p.step ?? 1} value={Number(draft.params[p.key])}
                  onChange={(e) => setDraft({ ...draft, params: { ...draft.params, [p.key]: Number(e.target.value) } })} />
              )}
            </div>
          ))}
          <label className="text-mute">Толщина линии</label>
          <select value={draft.width} onChange={(e) => setDraft({ ...draft, width: Number(e.target.value) })}>{[1, 2, 3, 4].map((w) => <option key={w}>{w}</option>)}</select>
          {draft.colors.map((c, i) => (
            <div key={i} className="contents">
              <label className="text-mute">Цвет {draft.colors.length > 1 ? i + 1 : ''}</label>
              <input type="color" className="h-7 p-0 w-full" value={c} onChange={(e) => setDraft({ ...draft, colors: draft.colors.map((x, k) => (k === i ? e.target.value : x)) })} />
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-between">
          {!isNew ? <button className="btn !text-down" onClick={() => { useWs.getState().removeIndicator(paneId, draft.id); onClose() }}>Удалить</button> : <span />}
          <div className="flex gap-2"><button className="btn" onClick={onClose}>Отмена</button><button className="btn-primary" onClick={save}>{isNew ? 'Добавить' : 'Применить'}</button></div>
        </div>
      </div>
    </div>
  )
}
