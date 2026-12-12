import { useState } from 'react'
import { ikey, useWs } from '../../store/workspace'
import { useQuotes } from '../../store/quotes'
import { SymbolSearch } from '../../components/SymbolSearch'
import { fmtPrice } from '../drawing/geometry'
import { askText } from '../../components/PromptDialog'

export function WatchlistPanel() {
  const ws = useWs((s) => s.ws)
  const quotes = useQuotes((s) => s.quotes)
  const st = useWs.getState()
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const list = ws.watchlists.find((l) => l.id === ws.activeWatchlistId) ?? ws.watchlists[0]

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-line p-2">
        <select className="min-w-0 flex-1" value={list.id} onChange={(e) => st.selectList(e.target.value)}>
          {ws.watchlists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <button className="btn" title="Новый список" onClick={() => { void askText('Название списка', 'Новый список').then((n) => { if (n) st.createList(n) }) }}>＋</button>
        <button className="btn" title="Переименовать" onClick={() => { void askText('Новое название', list.name).then((n) => { if (n) st.renameList(list.id, n) }) }}>✎</button>
        <button className="btn !text-down" title="Удалить список" onClick={() => { if (ws.watchlists.length > 1 && confirm(`Удалить список «${list.name}»?`)) st.deleteList(list.id) }}>🗑</button>
      </div>
      <div className="border-b border-line p-2"><SymbolSearch placeholder="Добавить инструмент…" onPick={(i) => st.addToList(list.id, i)} /></div>
      <div className="grid grid-cols-[1fr_74px_64px_58px] px-2 py-1 text-[11px] uppercase text-mute"><span>Тикер</span><span className="text-right">Цена</span><span className="text-right">Изм.</span><span className="text-right">%</span></div>
      <div className="flex-1 overflow-auto">
        {list.items.map((i, idx) => {
          const q = quotes[ikey(i)]
          const cls = (q?.change ?? 0) > 0 ? 'up' : (q?.change ?? 0) < 0 ? 'down' : ''
          const active = ikey(ws.panes.find((p) => p.id === ws.activePaneId)!.instrument) === ikey(i)
          return (
            <div key={ikey(i)} draggable onDragStart={() => setDragFrom(idx)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (dragFrom !== null) st.moveInList(list.id, dragFrom, idx); setDragFrom(null) }}
              className={`group grid cursor-pointer grid-cols-[1fr_74px_64px_58px] items-center px-2 py-1.5 hover:bg-bg2 ${active ? 'bg-bg3' : ''}`}
              onClick={() => st.setSymbol(ws.activePaneId, i)} title={i.name}>
              <span className="truncate"><b>{i.secid}</b> <span className="text-[11px] text-mute">{i.name}</span></span>
              <span className="text-right font-mono">{q?.last != null ? fmtPrice(q.last) : '—'}</span>
              <span className={`text-right font-mono ${cls}`}>{q?.change != null ? (q.change > 0 ? '+' : '') + fmtPrice(q.change) : ''}</span>
              <span className={`relative text-right font-mono ${cls}`}>
                {q?.changePct != null ? `${q.changePct > 0 ? '+' : ''}${q.changePct.toFixed(2)}%` : ''}
                <span className="absolute right-0 top-0 hidden gap-0.5 rounded bg-bg2 group-hover:flex" onClick={(e) => e.stopPropagation()}>
                  <button className="px-1 text-mute hover:text-txt" onClick={() => st.moveInList(list.id, idx, idx - 1)}>▲</button>
                  <button className="px-1 text-mute hover:text-txt" onClick={() => st.moveInList(list.id, idx, idx + 1)}>▼</button>
                  <button className="px-1 text-mute hover:text-down" onClick={() => st.removeFromList(list.id, ikey(i))}>✕</button>
                </span>
              </span>
            </div>
          )
        })}
        {!list.items.length && <div className="p-4 text-center text-mute">Список пуст. Найдите инструмент выше.</div>}
      </div>
    </div>
  )
}
