import { ikey, useActivePane, useWs } from '../store/workspace'
import { dataStatus, useQuotes } from '../store/quotes'
import { useAlerts } from '../store/alerts'
import { fmtPrice } from '../modules/drawing/geometry'

const n = (v: number | null | undefined, d = 2) => (v == null ? '—' : v.toLocaleString('ru-RU', { maximumFractionDigits: d }))

function Info() {
  const pane = useActivePane()
  const q = useQuotes((s) => s.quotes[ikey(pane.instrument)])
  const mode = useQuotes((s) => s.mode)
  const err = useQuotes((s) => s.error)
  const st = dataStatus(q, mode)
  const cls = (q?.change ?? 0) >= 0 ? 'up' : 'down'
  const cell = (l: string, v: string, c = '') => <div><div className="text-[11px] text-mute">{l}</div><div className={`font-mono text-sm ${c}`}>{v}</div></div>
  return (
    <div className="p-3">
      <div className="mb-2 flex items-baseline gap-3">
        <span className="text-lg font-semibold">{pane.instrument.secid}</span><span className="text-mute">{pane.instrument.name}</span>
        <span className={`text-xl font-mono ${cls}`}>{q?.last != null ? fmtPrice(q.last) : '—'}</span>
        <span className={`font-mono ${cls}`}>{q?.change != null ? `${q.change > 0 ? '+' : ''}${fmtPrice(q.change)} (${n(q.changePct)}%)` : ''}</span>
      </div>
      <div className="grid grid-cols-4 gap-x-6 gap-y-2 md:grid-cols-8">
        {cell('Открытие', n(q?.open, 4))}{cell('Макс. дня', n(q?.high, 4))}{cell('Мин. дня', n(q?.low, 4))}{cell('Закрытие вчера', n(q?.prevClose, 4))}
        {cell('Объём, шт.', n(q?.volume, 0))}{cell('Оборот, ₽', n(q?.value, 0))}{cell('Обновлено (МСК)', q?.updatedAt ?? '—')}
        {cell('Статус данных', st.label, st.tone === 'ok' ? 'up' : st.tone === 'warn' ? 'text-amber-400' : '')}
      </div>
      <div className="mt-2 text-[11px] text-mute">Площадка {pane.instrument.board} · торговый статус: {q?.tradingStatus ?? '—'}{err ? <span className="ml-3 text-down">Ошибка получения котировок: {err}</span> : null}</div>
    </div>
  )
}

function Events() {
  const alerts = useAlerts((s) => s.alerts).filter((a) => a.triggeredAt).sort((a, b) => b.triggeredAt! - a.triggeredAt!)
  const err = useQuotes((s) => s.error)
  return (
    <div className="p-2 text-xs">
      {err && <div className="mb-1 text-down">⚠ Источник данных: {err}</div>}
      {alerts.map((a) => <div key={a.id} className="border-b border-line/50 py-1"><span className="text-mute">{new Date(a.triggeredAt!).toLocaleString('ru-RU')}</span> — <b>{a.instrument.secid}</b> сработало уведомление ({a.kind === 'price' ? `цена ${a.direction === 'above' ? '≥' : '≤'} ${a.level}` : `${a.level}%`}), цена {a.triggeredPrice}</div>)}
      {!alerts.length && !err && <div className="p-3 text-center text-mute">Событий пока нет</div>}
    </div>
  )
}

export function BottomPanel() {
  const tab = useWs((s) => s.ws.ui.bottomTab)
  const set = useWs.getState().openBottom
  return (
    <div className="flex h-full flex-col bg-bg1">
      <div className="flex border-b border-line">
        <button className={`tab ${tab === 'info' ? 'tab-active' : ''}`} onClick={() => set('info')}>Инструмент</button>
        <button className={`tab ${tab === 'events' ? 'tab-active' : ''}`} onClick={() => set('events')}>История событий</button>
        <button className="btn-ghost ml-auto mr-2 my-1" onClick={() => useWs.getState().ui({ bottomOpen: false })}>▾</button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">{tab === 'info' ? <Info /> : <Events />}</div>
    </div>
  )
}
