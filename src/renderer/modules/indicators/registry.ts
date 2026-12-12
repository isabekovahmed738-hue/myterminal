import type { Candle, IndicatorConfig, IndicatorType } from '../../../shared/types.ts'
import * as C from './calc.ts'
import type { Num } from './calc.ts'

export interface ParamDef { key: string; label: string; default: number | string; min?: number; max?: number; step?: number; options?: string[] }
export interface OutSeries {
  name: string
  kind: 'line' | 'hist' | 'dots'
  data: Num[]
  colorIdx: number
  offset?: number // сдвиг в барах (+ вперёд, − назад)
  histColors?: (string | null)[] // индивидуальные цвета столбцов
}
export interface IndicatorOutput { series: OutSeries[]; levels?: number[]; fixed?: { min: number; max: number } }
export interface IndicatorDef {
  type: IndicatorType
  name: string
  placement: 'overlay' | 'pane'
  params: ParamDef[]
  colors: string[]
  compute(c: Candle[], p: Record<string, number | string>): IndicatorOutput
}

const num = (p: Record<string, number | string>, k: string) => Number(p[k])
const isIntraday = (c: Candle[]) => c.length > 1 && c[1].time - c[0].time < 86400

export const INDICATORS: Record<IndicatorType, IndicatorDef> = {
  sma: { type: 'sma', name: 'SMA', placement: 'overlay', colors: ['#f0b90b'], params: [{ key: 'period', label: 'Период', default: 20, min: 1, max: 500 }],
    compute: (c, p) => ({ series: [{ name: 'SMA', kind: 'line', data: C.sma(C.closes(c), num(p, 'period')), colorIdx: 0 }] }) },
  ema: { type: 'ema', name: 'EMA', placement: 'overlay', colors: ['#4f8cff'], params: [{ key: 'period', label: 'Период', default: 20, min: 1, max: 500 }],
    compute: (c, p) => ({ series: [{ name: 'EMA', kind: 'line', data: C.ema(C.closes(c), num(p, 'period')), colorIdx: 0 }] }) },
  ma: { type: 'ma', name: 'Moving Average', placement: 'overlay', colors: ['#c77dff'],
    params: [{ key: 'period', label: 'Период', default: 50, min: 1, max: 500 }, { key: 'method', label: 'Тип', default: 'SMA', options: ['SMA', 'EMA', 'WMA'] }],
    compute: (c, p) => {
      const cl = C.closes(c), n = num(p, 'period')
      const d = p.method === 'EMA' ? C.ema(cl, n) : p.method === 'WMA' ? C.wma(cl, n) : C.sma(cl, n)
      return { series: [{ name: `MA ${p.method}`, kind: 'line', data: d, colorIdx: 0 }] }
    } },
  bb: { type: 'bb', name: 'Bollinger Bands', placement: 'overlay', colors: ['#4f8cff', '#8a93a2', '#4f8cff'],
    params: [{ key: 'period', label: 'Период', default: 20, min: 2, max: 500 }, { key: 'mult', label: 'Множитель σ', default: 2, min: 0.1, max: 10, step: 0.1 }],
    compute: (c, p) => {
      const b = C.bollinger(C.closes(c), num(p, 'period'), num(p, 'mult'))
      return { series: [{ name: 'Upper', kind: 'line', data: b.up, colorIdx: 0 }, { name: 'Basis', kind: 'line', data: b.mid, colorIdx: 1 }, { name: 'Lower', kind: 'line', data: b.lo, colorIdx: 2 }] }
    } },
  vwap: { type: 'vwap', name: 'VWAP', placement: 'overlay', colors: ['#ff9800'], params: [],
    compute: (c) => ({ series: [{ name: 'VWAP', kind: 'line', data: C.vwap(c, isIntraday(c)), colorIdx: 0 }] }) },
  ichimoku: { type: 'ichimoku', name: 'Ichimoku Cloud', placement: 'overlay', colors: ['#2962ff', '#b71c1c', '#2ebd85', '#f6465d', '#8a93a2'],
    params: [{ key: 'tenkan', label: 'Tenkan', default: 9, min: 1 }, { key: 'kijun', label: 'Kijun', default: 26, min: 1 }, { key: 'senkouB', label: 'Senkou B', default: 52, min: 1 }, { key: 'shift', label: 'Сдвиг', default: 26, min: 1 }],
    compute: (c, p) => {
      const r = C.ichimoku(c, num(p, 'tenkan'), num(p, 'kijun'), num(p, 'senkouB')), sh = num(p, 'shift')
      return { series: [
        { name: 'Tenkan', kind: 'line', data: r.tenkan, colorIdx: 0 }, { name: 'Kijun', kind: 'line', data: r.kijun, colorIdx: 1 },
        { name: 'Senkou A', kind: 'line', data: r.senkouA, colorIdx: 2, offset: sh }, { name: 'Senkou B', kind: 'line', data: r.senkouB, colorIdx: 3, offset: sh },
        { name: 'Chikou', kind: 'line', data: r.chikou, colorIdx: 4, offset: -sh }] }
    } },
  psar: { type: 'psar', name: 'Parabolic SAR', placement: 'overlay', colors: ['#e0e0e0'],
    params: [{ key: 'step', label: 'Шаг', default: 0.02, min: 0.001, max: 1, step: 0.001 }, { key: 'max', label: 'Максимум', default: 0.2, min: 0.01, max: 1, step: 0.01 }],
    compute: (c, p) => ({ series: [{ name: 'SAR', kind: 'dots', data: C.psar(c, num(p, 'step'), num(p, 'max')), colorIdx: 0 }] }) },
  volume: { type: 'volume', name: 'Volume', placement: 'overlay', colors: ['#2ebd85', '#f6465d'], params: [],
    compute: (c) => ({ series: [{ name: 'Volume', kind: 'hist', data: c.map((x) => x.volume), colorIdx: 0,
      histColors: c.map((x) => (x.close >= x.open ? 'rgba(46,189,133,0.45)' : 'rgba(246,70,93,0.45)')) }] }) },
  rsi: { type: 'rsi', name: 'RSI', placement: 'pane', colors: ['#c77dff'], params: [{ key: 'period', label: 'Период', default: 14, min: 2, max: 200 }],
    compute: (c, p) => ({ series: [{ name: 'RSI', kind: 'line', data: C.rsi(C.closes(c), num(p, 'period')), colorIdx: 0 }], levels: [30, 70], fixed: { min: 0, max: 100 } }) },
  macd: { type: 'macd', name: 'MACD', placement: 'pane', colors: ['#4f8cff', '#ff9800', '#2ebd85'],
    params: [{ key: 'fast', label: 'Быстрая', default: 12, min: 1 }, { key: 'slow', label: 'Медленная', default: 26, min: 2 }, { key: 'signal', label: 'Сигнал', default: 9, min: 1 }],
    compute: (c, p) => {
      const m = C.macd(C.closes(c), num(p, 'fast'), num(p, 'slow'), num(p, 'signal'))
      return { series: [
        { name: 'Hist', kind: 'hist', data: m.hist, colorIdx: 2, histColors: m.hist.map((h) => (h === null ? null : h >= 0 ? 'rgba(46,189,133,0.6)' : 'rgba(246,70,93,0.6)')) },
        { name: 'MACD', kind: 'line', data: m.line, colorIdx: 0 }, { name: 'Signal', kind: 'line', data: m.signal, colorIdx: 1 }] }
    } },
  atr: { type: 'atr', name: 'ATR', placement: 'pane', colors: ['#ff9800'], params: [{ key: 'period', label: 'Период', default: 14, min: 1, max: 200 }],
    compute: (c, p) => ({ series: [{ name: 'ATR', kind: 'line', data: C.atr(c, num(p, 'period')), colorIdx: 0 }] }) },
  stoch: { type: 'stoch', name: 'Stochastic', placement: 'pane', colors: ['#4f8cff', '#ff9800'],
    params: [{ key: 'k', label: '%K', default: 14, min: 1 }, { key: 'd', label: '%D', default: 3, min: 1 }, { key: 'smooth', label: 'Сглаживание', default: 3, min: 1 }],
    compute: (c, p) => {
      const s = C.stochastic(c, num(p, 'k'), num(p, 'd'), num(p, 'smooth'))
      return { series: [{ name: '%K', kind: 'line', data: s.k, colorIdx: 0 }, { name: '%D', kind: 'line', data: s.d, colorIdx: 1 }], levels: [20, 80], fixed: { min: 0, max: 100 } }
    } },
  adx: { type: 'adx', name: 'ADX', placement: 'pane', colors: ['#e0e0e0', '#2ebd85', '#f6465d'], params: [{ key: 'period', label: 'Период', default: 14, min: 2, max: 200 }],
    compute: (c, p) => {
      const a = C.adx(c, num(p, 'period'))
      return { series: [{ name: 'ADX', kind: 'line', data: a.adx, colorIdx: 0 }, { name: '+DI', kind: 'line', data: a.pdi, colorIdx: 1 }, { name: '−DI', kind: 'line', data: a.mdi, colorIdx: 2 }], levels: [20, 40] }
    } },
  obv: { type: 'obv', name: 'OBV', placement: 'pane', colors: ['#00bcd4'], params: [],
    compute: (c) => ({ series: [{ name: 'OBV', kind: 'line', data: C.obv(c), colorIdx: 0 }] }) }
}

export const INDICATOR_LIST = Object.values(INDICATORS)

export function createIndicator(type: IndicatorType): IndicatorConfig {
  const def = INDICATORS[type]
  const params: Record<string, number | string> = {}
  for (const p of def.params) params[p.key] = p.default
  return { id: crypto.randomUUID(), type, params, colors: [...def.colors], width: 1, visible: true }
}
