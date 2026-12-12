import { useEffect, useRef, useState } from 'react'
import type { Instrument } from '../../shared/types'
import { DEFAULT_INSTRUMENTS } from '../store/workspace'

const GROUPS: Record<string, string> = { stock_shares: 'Акция', stock_bonds: 'Облигация', stock_index: 'Индекс', currency_selt: 'Валюта', futures_forts: 'Фьючерс', stock_etf: 'ETF', stock_ppif: 'Фонд' }

/** Поиск по тикеру, названию и типу инструмента: сначала локальный список, затем MOEX ISS. */
export function SymbolSearch({ onPick, placeholder = 'Поиск: тикер, название, тип…', className = '' }: { onPick(i: Instrument): void; placeholder?: string; className?: string }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState<Instrument[]>([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)

  useEffect(() => {
    const text = q.trim()
    if (!text) { setRes([]); return }
    const low = text.toLowerCase()
    const local = DEFAULT_INSTRUMENTS.filter((i) => i.secid.toLowerCase().includes(low) || i.name.toLowerCase().includes(low))
    setRes(local)
    const my = ++seq.current
    setBusy(true)
    const h = setTimeout(() => {
      window.api.moex.search(text).then((r) => {
        if (my !== seq.current) return
        const seen = new Set(local.map((i) => i.board + i.secid))
        setRes([...local, ...r.filter((i) => !seen.has(i.board + i.secid))])
      }).catch(() => {}).finally(() => { if (my === seq.current) setBusy(false) })
    }, 300)
    return () => clearTimeout(h)
  }, [q])

  return (
    <div className={`relative ${className}`}>
      <input className="w-full" value={q} placeholder={placeholder} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true) }}
        onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && res[0]) { onPick(res[0]); setQ(''); setOpen(false) } }} />
      {open && q.trim() && (
        <div className="absolute left-0 top-full z-50 mt-1 max-h-80 w-[360px] overflow-auto rounded border border-line bg-bg2 shadow-xl">
          {res.map((i) => (
            <div key={i.board + i.secid} className="flex cursor-pointer items-center justify-between px-3 py-1.5 hover:bg-bg3" onMouseDown={() => { onPick(i); setQ(''); setOpen(false) }}>
              <span><b>{i.secid}</b> <span className="text-mute">{i.name}</span></span>
              <span className="text-[10px] text-mute">{GROUPS[i.group] ?? i.group} · {i.board}</span>
            </div>
          ))}
          {!res.length && <div className="px-3 py-2 text-mute">{busy ? 'Поиск…' : 'Ничего не найдено'}</div>}
        </div>
      )}
    </div>
  )
}
