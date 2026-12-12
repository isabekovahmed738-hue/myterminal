import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AreaSeries, BarSeries, BaselineSeries, CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, PriceScaleMode, createChart,
  type IChartApi, type ISeriesApi, type Logical, type SeriesType, type UTCTimestamp
} from 'lightweight-charts'
import type { Candle, Drawing, PaneState } from '../../../shared/types'
import { useWs } from '../../store/workspace'
import { useSession } from '../../store/session'
import { useQuotes, dataStatus } from '../../store/quotes'
import { getCandles, loadInitial, loadOlder, refreshTail } from '../marketdata/candleStore'
import { TF_SPECS } from '../marketdata/timeframes'
import { INDICATORS } from '../indicators/registry'
import { TimeMapper } from './timeMapper'
import { DrawingLayer, type ChartCoords } from '../drawing/DrawingLayer'
import { DrawingProps } from '../drawing/DrawingProps'
import { IndicatorDialog } from '../indicators/IndicatorDialog'
import { ikey } from '../../store/workspace'
import { fmtPrice } from '../drawing/geometry'

// Реестр графиков для синхронизации временной шкалы.
const registry = new Map<string, IChartApi>()
let syncing = false
const EMPTY: Drawing[] = []
const t = (x: number) => x as UTCTimestamp

interface Props { pane: PaneState; active: boolean }
interface Legend { o?: number; h?: number; l?: number; c?: number; v?: number; time?: number }

export function ChartPane({ pane, active }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null)
  const indSeries = useRef<ISeriesApi<SeriesType>[]>([])
  const fitNeeded = useRef(true)
  const prevFirst = useRef<number | null>(null)
  const olderBusy = useRef(false)
  const [ver, setVer] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [legend, setLegend] = useState<Legend | null>(null)
  const [indEdit, setIndEdit] = useState<string | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  const { setActivePane, patchPane } = useWs.getState()
  const syncTime = useWs((s) => s.ws.syncTime)
  const quote = useQuotes((s) => s.quotes[ikey(pane.instrument)])
  const mode = useQuotes((s) => s.mode)
  const selectedId = useSession((s) => s.selectedId)
  const fullscreen = useSession((s) => s.fullscreenPane)
  const inst = pane.instrument, tf = pane.timeframe
  const secid = inst.secid
  const drawings = pane.drawings[secid] ?? EMPTY

  // ---------- создание графика ----------
  useEffect(() => {
    const el = box.current!
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: '#13161b' }, textColor: '#8a93a2', fontFamily: 'Segoe UI, sans-serif', panes: { separatorColor: '#2a303a' } },
      grid: { vertLines: { color: '#1c2028' }, horzLines: { color: '#1c2028' } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: '#2a303a' },
      timeScale: { borderColor: '#2a303a', rightOffset: 6, timeVisible: true, secondsVisible: false },
      localization: { locale: 'ru-RU' }
    })
    chartRef.current = chart
    registry.set(pane.id, chart)

    chart.subscribeCrosshairMove((p) => {
      const s = mainRef.current
      const d = s ? (p.seriesData.get(s) as { open?: number; high?: number; low?: number; close?: number; value?: number } | undefined) : undefined
      if (!d || p.time === undefined) { setLegend(null); return }
      setLegend({ o: d.open, h: d.high, l: d.low, c: d.close ?? d.value, time: p.time as number })
    })
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      setTick((x) => x + 1)
      if (!range) return
      // подгрузка истории при прокрутке влево
      if (range.from < 15 && !olderBusy.current && !fitNeeded.current) {
        olderBusy.current = true
        const st = useWs.getState().ws.panes.find((p) => p.id === pane.id)!
        void loadOlder(st.instrument, st.timeframe).then((added) => { if (added) setVer((v) => v + 1) }).catch(() => {}).finally(() => { olderBusy.current = false })
      }
      // синхронизация временной шкалы между графиками
      if (syncing || !useWs.getState().ws.syncTime) return
      const vr = chart.timeScale().getVisibleRange()
      if (!vr) return
      syncing = true
      try { registry.forEach((c, id) => { if (id !== pane.id) { try { c.timeScale().setVisibleRange(vr) } catch { /* нет данных в диапазоне */ } } }) } finally { syncing = false }
    })
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    // След за изменениями шкал, которые не порождают событий (ручное масштабирование цены)
    let raf = 0, sig = ''
    const loop = () => {
      const s = mainRef.current
      if (s) {
        const ts = chart.timeScale()
        const k = `${ts.logicalToCoordinate(0 as Logical)}|${ts.logicalToCoordinate(100 as Logical)}|${s.priceToCoordinate(1)}|${s.priceToCoordinate(1000)}|${chart.panes()[0]?.getHeight()}`
        if (k !== sig) { sig = k; setTick((x) => x + 1) }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); registry.delete(pane.id); chart.remove(); chartRef.current = null; mainRef.current = null; indSeries.current = [] }
  }, [pane.id])

  // ---------- загрузка данных ----------
  useEffect(() => {
    let cancel = false
    setLoading(true); setError(null); fitNeeded.current = true; prevFirst.current = null
    loadInitial(inst, tf).then(() => { if (!cancel) { setVer((v) => v + 1); setLoading(false) } })
      .catch((e: unknown) => { if (!cancel) { setError(e instanceof Error ? e.message : String(e)); setLoading(false) } })
    return () => { cancel = true }
  }, [ikey(inst), tf]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = setInterval(() => { void refreshTail(inst, tf).then((ch) => { if (ch) setVer((v) => v + 1) }).catch(() => {}) }, TF_SPECS[tf].intraday ? 10_000 : 30_000)
    return () => clearInterval(id)
  }, [ikey(inst), tf]) // eslint-disable-line react-hooks/exhaustive-deps

  const candles: Candle[] = useMemo(() => getCandles(inst, tf).candles, [ver, ikey(inst), tf]) // eslint-disable-line react-hooks/exhaustive-deps
  const mapper = useMemo(() => new TimeMapper(candles.map((c) => c.time)), [candles])

  // ---------- основная серия ----------
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    if (mainRef.current) { chart.removeSeries(mainRef.current); mainRef.current = null }
    const up = pane.upColor, down = pane.downColor
    let s: ISeriesApi<SeriesType>
    switch (pane.chartType) {
      case 'bars': s = chart.addSeries(BarSeries, { upColor: up, downColor: down }); break
      case 'line': s = chart.addSeries(LineSeries, { color: '#4f8cff', lineWidth: 2 }); break
      case 'area': s = chart.addSeries(AreaSeries, { lineColor: '#4f8cff', topColor: 'rgba(79,140,255,0.35)', bottomColor: 'rgba(79,140,255,0.02)' }); break
      case 'baseline': s = chart.addSeries(BaselineSeries, { topLineColor: up, bottomLineColor: down, topFillColor1: 'rgba(46,189,133,0.3)', topFillColor2: 'rgba(46,189,133,0.02)', bottomFillColor1: 'rgba(246,70,93,0.02)', bottomFillColor2: 'rgba(246,70,93,0.3)' }); break
      default: s = chart.addSeries(CandlestickSeries, { upColor: up, downColor: down, borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down })
    }
    mainRef.current = s
    setVer((v) => v + 1) // перезаливка данных в новую серию
  }, [pane.chartType, pane.upColor, pane.downColor, pane.id])

  useEffect(() => {
    const chart = chartRef.current, s = mainRef.current
    if (!chart || !s) return
    const ts = chart.timeScale()
    const saved = ts.getVisibleLogicalRange()
    const ohlc = pane.chartType === 'candles' || pane.chartType === 'bars'
    s.setData(candles.map((c) => (ohlc ? { time: t(c.time), open: c.open, high: c.high, low: c.low, close: c.close } : { time: t(c.time), value: c.close })) as never)
    if (pane.chartType === 'baseline' && candles.length) s.applyOptions({ baseValue: { type: 'price', price: candles[Math.floor(candles.length / 2)].close } } as never)
    if (candles.length) {
      if (fitNeeded.current) {
        fitNeeded.current = false
        ts.setVisibleLogicalRange({ from: Math.max(0, candles.length - 140), to: candles.length + 6 })
      } else if (saved && prevFirst.current !== null && candles[0].time < prevFirst.current) {
        const shift = candles.findIndex((c) => c.time >= (prevFirst.current as number))
        if (shift > 0) ts.setVisibleLogicalRange({ from: saved.from + shift, to: saved.to + shift })
      }
      prevFirst.current = candles[0].time
    }
  }, [candles, pane.chartType, ver]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- вид: сетка, лог-шкала ----------
  useEffect(() => {
    chartRef.current?.applyOptions({
      grid: { vertLines: { visible: pane.showGrid, color: '#1c2028' }, horzLines: { visible: pane.showGrid, color: '#1c2028' } },
      rightPriceScale: { mode: pane.logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal },
      timeScale: { timeVisible: TF_SPECS[tf].intraday }
    })
  }, [pane.showGrid, pane.logScale, tf])

  // ---------- индикаторы ----------
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    for (const s of indSeries.current) { try { chart.removeSeries(s) } catch { /* уже удалена */ } }
    indSeries.current = []
    if (!candles.length) return
    let paneIdx = 0
    for (const cfg of pane.indicators) {
      if (!cfg.visible) continue
      const def = INDICATORS[cfg.type]
      const out = def.compute(candles, cfg.params)
      const idx = def.placement === 'pane' ? ++paneIdx : 0
      out.series.forEach((os, si) => {
        const color = cfg.colors[os.colorIdx] ?? '#8a93a2'
        const base = { priceLineVisible: false, lastValueVisible: false }
        let s: ISeriesApi<SeriesType>
        if (os.kind === 'hist') {
          s = chart.addSeries(HistogramSeries, { ...base, color, priceFormat: { type: 'volume' }, ...(cfg.type === 'volume' ? { priceScaleId: 'vol' } : {}) }, idx)
          if (cfg.type === 'volume') chart.priceScale('vol', 0).applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } })
        } else {
          s = chart.addSeries(LineSeries, {
            ...base, color, lineWidth: Math.max(1, Math.round(cfg.width)) as 1, crosshairMarkerVisible: false,
            ...(os.kind === 'dots' ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 2 } : {}),
            ...(out.fixed && si === 0 ? { autoscaleInfoProvider: () => ({ priceRange: { minValue: out.fixed!.min, maxValue: out.fixed!.max } }) } : {})
          }, idx)
        }
        const off = os.offset ?? 0
        const data: { time: UTCTimestamp; value: number; color?: string }[] = []
        os.data.forEach((v, i) => {
          const j = i + off
          if (v === null || j < 0) return
          const pt: { time: UTCTimestamp; value: number; color?: string } = { time: t(off === 0 ? candles[i].time : mapper.timeAt(j)), value: v }
          const hc = os.histColors?.[i]
          if (hc) pt.color = hc
          data.push(pt)
        })
        s.setData(data as never)
        if (si === 0 && out.levels) for (const lv of out.levels) s.createPriceLine({ price: lv, color: '#3a4150', lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '' })
        indSeries.current.push(s)
      })
    }
    // высота подпанелей: основная ~65%
    try {
      const panes = chart.panes()
      if (panes.length > 1 && box.current) {
        const total = box.current.clientHeight - 30, sub = Math.min(140, (total * 0.35) / (panes.length - 1))
        panes.slice(1).forEach((p) => p.setHeight(sub))
      }
    } catch { /* версия без setHeight — останутся стандартные пропорции */ }
  }, [candles, pane.indicators, mapper, ver])

  // ---------- координаты для слоя рисования ----------
  const coords: ChartCoords = useMemo(() => {
    const chart = chartRef.current, s = mainRef.current
    const ts = chart?.timeScale()
    const w = ts ? ts.width() : size.w
    const h = chart?.panes()[0]?.getHeight() ?? size.h
    return {
      width: w, height: h,
      toPt: (time, price) => {
        if (!ts || !s) return null
        const x = ts.logicalToCoordinate(mapper.indexOf(time) as Logical), y = s.priceToCoordinate(price)
        return x === null || y === null ? null : { x, y }
      },
      fromXY: (x, y) => {
        if (!ts || !s) return null
        const li = ts.coordinateToLogical(x), price = s.coordinateToPrice(y)
        return li === null || price === null ? null : { time: mapper.timeAt(li), price }
      },
      idxOf: (time) => mapper.indexOf(time),
      xOfIdx: (i) => ts?.logicalToCoordinate(i as Logical) ?? null,
      timeOfIdx: (i) => mapper.timeAt(i),
      priceAtY: (y) => s?.coordinateToPrice(y) ?? null,
      closeAtIdx: (i) => candles[i]?.close ?? null
    }
    // tick заставляет пересчитать геометрию при любой прокрутке/масштабировании
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapper, candles, tick, size.w, size.h, pane.chartType])

  const selected = drawings.find((d) => d.id === selectedId)
  const last = candles[candles.length - 1]
  const shown = legend ?? (last ? { o: last.open, h: last.high, l: last.low, c: last.close, time: last.time } : null)
  const st = dataStatus(quote, mode)
  const toggleFs = useCallback(() => useSession.getState().setFullscreen(fullscreen === pane.id ? null : pane.id), [fullscreen, pane.id])

  return (
    <div className={`relative h-full w-full bg-bg1 border ${active ? 'border-accent/60' : 'border-line'}`} onPointerDownCapture={() => { if (!active) setActivePane(pane.id) }}>
      <div ref={box} className="absolute inset-0" />
      {/* слой рисования — только над основной панелью */}
      <div className="absolute inset-0 pointer-events-none"><div className="relative w-full h-full" style={{ pointerEvents: 'none' }}>
        <DrawingLayer paneId={pane.id} secid={secid} drawings={drawings} coords={coords} active={active} tick={tick} />
      </div></div>

      <div className="absolute left-2 top-1 z-10 pointer-events-none text-xs leading-5">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm">{secid}</span><span className="text-mute">{inst.name} · {tf}</span>
          <span className={st.tone === 'ok' ? 'text-up' : st.tone === 'warn' ? 'text-amber-400' : 'text-mute'}>● {st.label}</span>
        </div>
        {shown && (
          <div className="font-mono text-mute">
            {shown.o !== undefined && <>О <span className="text-txt">{fmtPrice(shown.o)}</span> В <span className="text-txt">{fmtPrice(shown.h!)}</span> Н <span className="text-txt">{fmtPrice(shown.l!)}</span> </>}
            З <span className={(shown.c ?? 0) >= (shown.o ?? shown.c ?? 0) ? 'up' : 'down'}>{shown.c !== undefined ? fmtPrice(shown.c) : '—'}</span>
          </div>
        )}
        <div className="pointer-events-auto flex flex-wrap gap-1 mt-0.5">
          {pane.indicators.map((c) => (
            <span key={c.id} className={`px-1.5 rounded bg-bg2/90 border border-line cursor-pointer ${c.visible ? '' : 'opacity-50'}`} onClick={() => setIndEdit(c.id)}>
              {INDICATORS[c.type].name} {Object.values(c.params).join(',')}
              <button className="ml-1 text-mute hover:text-txt" title="Скрыть/показать" onClick={(e) => { e.stopPropagation(); useWs.getState().updateIndicator(pane.id, { ...c, visible: !c.visible }) }}>👁</button>
              <button className="ml-1 text-mute hover:text-down" title="Удалить" onClick={(e) => { e.stopPropagation(); useWs.getState().removeIndicator(pane.id, c.id) }}>✕</button>
            </span>
          ))}
        </div>
      </div>

      <div className="absolute right-16 top-1 z-10 flex gap-1">
        <button className="btn-ghost" title="Сетка" onClick={() => patchPane(pane.id, (p) => ({ ...p, showGrid: !p.showGrid }))}>▦</button>
        <button className="btn-ghost" title="Логарифмическая шкала" onClick={() => patchPane(pane.id, (p) => ({ ...p, logScale: !p.logScale }))}>log</button>
        <button className="btn-ghost" title="Свечи: цвета" onClick={() => patchPane(pane.id, (p) => (p.upColor === '#2ebd85' ? { ...p, upColor: '#4f8cff', downColor: '#ff9800' } : { ...p, upColor: '#2ebd85', downColor: '#f6465d' }))}>◐</button>
        <button className="btn-ghost" title="Полный экран графика" onClick={toggleFs}>{fullscreen === pane.id ? '🗗' : '⛶'}</button>
      </div>
      {selected && <DrawingProps paneId={pane.id} secid={secid} drawings={drawings} drawing={selected} />}
      {loading && <div className="absolute inset-0 z-10 flex items-center justify-center bg-bg1/60 text-mute">Загрузка данных MOEX…</div>}
      {error && <div className="absolute inset-x-0 bottom-8 z-10 mx-auto w-fit max-w-[80%] rounded bg-bg2 border border-down/60 px-3 py-2 text-down">Ошибка данных: {error}</div>}
      {indEdit && <IndicatorDialog paneId={pane.id} id={indEdit} onClose={() => setIndEdit(null)} />}
    </div>
  )
}
