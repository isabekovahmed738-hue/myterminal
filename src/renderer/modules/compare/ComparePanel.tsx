import { useEffect, useRef, useState } from 'react'
import { ColorType, LineSeries, createChart, type IChartApi, type UTCTimestamp } from 'lightweight-charts'
import type { Instrument, Timeframe } from '../../../shared/types'
import { ikey, useActivePane, useWs } from '../../store/workspace'
import { SymbolSearch } from '../../components/SymbolSearch'
import { getCandles, loadInitial } from '../marketdata/candleStore'

const NO_ITEMS: Instrument[] = []
const COLORS = ['#4f8cff', '#f0b90b', '#2ebd85', '#f6465d', '#c77dff', '#00bcd4']
const PERIODS: Record<string, number> = { '1 мес': 30, '3 мес': 91, '6 мес': 182, '1 год': 365, '3 года': 1095, 'Максимум': 36500 }

/** Сравнение инструментов: процентное изменение от начала периода, все линии на одном графике. */
export function ComparePanel({ onClose }: { onClose(): void }) {
  const active = useActivePane()
  const wl = useWs((s) => s.ws.watchlists.find((l) => l.id === s.ws.activeWatchlistId)?.items ?? NO_ITEMS)
  const [items, setItems] = useState<Instrument[]>(() => [active.instrument, ...wl.filter((i) => ikey(i) !== ikey(active.instrument)).slice(0, 2)])
  const [tf, setTf] = useState<Timeframe>('1D')
  const [period, setPeriod] = useState('1 год')
  const [err, setErr] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)

  useEffect(() => {
    const chart = createChart(box.current!, { autoSize: true, layout: { background: { type: ColorType.Solid, color: '#13161b' }, textColor: '#8a93a2' }, grid: { vertLines: { color: '#1c2028' }, horzLines: { color: '#1c2028' } }, rightPriceScale: { borderColor: '#2a303a' }, timeScale: { borderColor: '#2a303a' } })
    chartRef.current = chart
    return () => { chart.remove(); chartRef.current = null }
  }, [])

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    let cancel = false
    setErr('')
    const series = items.map((it, k) => chart.addSeries(LineSeries, { color: COLORS[k % COLORS.length], lineWidth: 2, title: it.secid, priceFormat: { type: 'custom', formatter: (v: number) => `${v.toFixed(2)}%` } }))
    void (async () => {
      const cutoff = Date.now() / 1000 - PERIODS[period] * 86400
      for (let k = 0; k < items.length; k++) {
        try {
          await loadInitial(items[k], tf)
          if (cancel) return
          const c = getCandles(items[k], tf).candles.filter((x) => x.time >= cutoff)
          if (!c.length) continue
          const base = c[0].close
          series[k].setData(c.map((x) => ({ time: x.time as UTCTimestamp, value: (x.close / base - 1) * 100 })))
        } catch (e) { setErr(`${items[k].secid}: ${e instanceof Error ? e.message : String(e)}`) }
      }
      if (!cancel) chart.timeScale().fitContent()
    })()
    return () => { cancel = true; series.forEach((s) => { try { chart.removeSeries(s) } catch { /* график уже удалён */ } }) }
  }, [items, tf, period])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div className="flex h-[78vh] w-[80vw] flex-col rounded border border-line bg-bg1 p-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <b>Сравнение инструментов, % изменения</b>
          <select value={tf} onChange={(e) => setTf(e.target.value as Timeframe)}>{(['1H', '1D', '1W', '1M'] as Timeframe[]).map((t) => <option key={t}>{t}</option>)}</select>
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>{Object.keys(PERIODS).map((p) => <option key={p}>{p}</option>)}</select>
          <SymbolSearch className="w-56" placeholder="Добавить инструмент…" onPick={(i) => { if (items.length < 6 && !items.some((x) => ikey(x) === ikey(i))) setItems([...items, i]) }} />
          <button className="btn ml-auto" onClick={onClose}>Закрыть</button>
        </div>
        <div className="mb-2 flex flex-wrap gap-2">
          {items.map((it, k) => (
            <span key={ikey(it)} className="flex items-center gap-1 rounded bg-bg2 px-2 py-0.5 text-xs"><i className="inline-block h-2 w-2 rounded-full" style={{ background: COLORS[k % COLORS.length] }} />{it.secid}
              <button className="text-mute hover:text-down" onClick={() => setItems(items.filter((x) => ikey(x) !== ikey(it)))}>✕</button></span>
          ))}
        </div>
        <div ref={box} className="min-h-0 flex-1" />
        {err && <div className="mt-1 text-xs text-down">{err}</div>}
      </div>
    </div>
  )
}
