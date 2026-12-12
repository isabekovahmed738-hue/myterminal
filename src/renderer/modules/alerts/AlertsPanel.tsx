import { useState } from 'react'
import { ikey, useActivePane } from '../../store/workspace'
import { useAlerts } from '../../store/alerts'
import { useQuotes } from '../../store/quotes'

export function AlertsPanel() {
  const pane = useActivePane()
  const alerts = useAlerts((s) => s.alerts)
  const quote = useQuotes((s) => s.quotes[ikey(pane.instrument)])
  const [kind, setKind] = useState<'price' | 'percent'>('price')
  const [dir, setDir] = useState<'above' | 'below' | 'any'>('above')
  const [level, setLevel] = useState('')

  const create = () => {
    const v = Number(level.replace(',', '.'))
    if (!Number.isFinite(v) || v <= 0) return
    void useAlerts.getState().add({ instrument: pane.instrument, kind, direction: kind === 'price' && dir === 'any' ? 'above' : dir, level: v, refPrice: quote?.last ?? null })
    setLevel('')
  }
  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-line p-2">
        <div className="text-xs">Новое уведомление для <b>{pane.instrument.secid}</b> <span className="text-mute">(сейчас {quote?.last ?? '—'})</span></div>
        <div className="flex gap-1">
          <select value={kind} onChange={(e) => { setKind(e.target.value as 'price' | 'percent'); setDir('above') }}>
            <option value="price">Цена достигла</option><option value="percent">Изменение, %</option>
          </select>
          <select value={dir} onChange={(e) => setDir(e.target.value as 'above' | 'below' | 'any')}>
            <option value="above">{kind === 'price' ? '≥ (выше)' : 'рост'}</option>
            <option value="below">{kind === 'price' ? '≤ (ниже)' : 'падение'}</option>
            {kind === 'percent' && <option value="any">в любую сторону</option>}
          </select>
        </div>
        <div className="flex gap-1">
          <input className="min-w-0 flex-1" placeholder={kind === 'price' ? 'Цена' : 'Процент (напр. 3)'} value={level} onChange={(e) => setLevel(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') create() }} />
          <button className="btn-primary" onClick={create}>Создать</button>
        </div>
        {kind === 'percent' && <div className="text-[11px] text-mute">Отсчёт — от текущей цены ({quote?.last ?? '—'}) в момент создания.</div>}
      </div>
      <div className="flex-1 overflow-auto">
        {alerts.map((a) => (
          <div key={a.id} className="flex items-center justify-between border-b border-line/60 px-2 py-1.5">
            <div>
              <div><b>{a.instrument.secid}</b> {a.kind === 'price' ? `${a.direction === 'above' ? '≥' : '≤'} ${a.level}` : `${a.direction === 'above' ? '+' : a.direction === 'below' ? '−' : '±'}${a.level}% от ${a.refPrice ?? '—'}`}</div>
              <div className="text-[11px] text-mute">{a.active ? 'активно' : `сработало ${new Date(a.triggeredAt!).toLocaleString('ru-RU')} (цена ${a.triggeredPrice})`}</div>
            </div>
            <button className="btn-ghost hover:!text-down" onClick={() => void useAlerts.getState().remove(a.id)}>✕</button>
          </div>
        ))}
        {!alerts.length && <div className="p-4 text-center text-mute">Нет уведомлений</div>}
      </div>
    </div>
  )
}
