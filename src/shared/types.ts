// Общие типы для main / preload / renderer. Только типы — без рантайм-кода,
// чтобы модуль безопасно импортировался везде (import type).

export type Timeframe = '1m' | '3m' | '5m' | '15m' | '30m' | '1H' | '2H' | '4H' | '1D' | '1W' | '1M'
export type ChartType = 'candles' | 'line' | 'bars' | 'area' | 'baseline'

export interface Instrument {
  secid: string
  name: string
  engine: string // stock | currency | futures
  market: string // shares | bonds | index | selt | forts
  board: string // TQBR, SNDX, CETS, RFUD ...
  group: string // stock_shares, stock_bonds, stock_index, currency_selt, futures_forts
}

export interface Candle {
  time: number // unix-секунды; МСК-время, записанное как UTC (чтобы ось показывала время биржи)
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface Quote {
  secid: string
  last: number | null
  open: number | null
  high: number | null
  low: number | null
  prevClose: number | null
  change: number | null
  changePct: number | null
  volume: number | null
  value: number | null
  updatedAt: string | null // 'YYYY-MM-DD HH:MM:SS' по МСК
  tradingStatus: string | null
}

export type DataMode = 'delayed' | 'realtime'
export interface QuotesResult { quotes: Quote[]; mode: DataMode }

export type IssInterval = 1 | 10 | 60 | 24 | 7 | 31
export interface CandlesRequest {
  engine: string; market: string; board: string; secid: string
  interval: IssInterval
  from: string // YYYY-MM-DD
  till: string
}
export interface QuotesRequest { engine: string; market: string; board: string; secids: string[] }

// ---------- Рисование ----------
export type DrawingKind =
  | 'trend' | 'hline' | 'vline' | 'ray' | 'extended' | 'channel' | 'regression' | 'pricechannel'
  | 'rect' | 'circle' | 'triangle' | 'arrow' | 'text' | 'brush' | 'path'
  | 'fibRetr' | 'fibExt' | 'fibProj' | 'fibChannel' | 'fibFan' | 'fibArcs' | 'fibTime'
  | 'long' | 'short' | 'priceRange' | 'dateRange' | 'measure' | 'note'

export interface DrawPoint { time: number; price: number }
export interface FibLevel { value: number; color: string; visible: boolean }
export interface DrawingStyle {
  color: string
  width: number
  dash: 'solid' | 'dashed' | 'dotted'
  fill: number // прозрачность заливки 0..1
  fontSize: number
}
export interface Drawing {
  id: string
  kind: DrawingKind
  points: DrawPoint[]
  style: DrawingStyle
  text?: string
  levels?: FibLevel[]
  extendRight?: boolean
  showPrices?: boolean
}

// ---------- Индикаторы ----------
export type IndicatorType =
  | 'sma' | 'ema' | 'ma' | 'rsi' | 'macd' | 'bb' | 'vwap' | 'atr' | 'stoch'
  | 'ichimoku' | 'adx' | 'obv' | 'psar' | 'volume'
export interface IndicatorConfig {
  id: string
  type: IndicatorType
  params: Record<string, number | string>
  colors: string[]
  width: number
  visible: boolean
}

// ---------- Рабочее пространство ----------
export interface PaneState {
  id: string
  instrument: Instrument
  timeframe: Timeframe
  chartType: ChartType
  indicators: IndicatorConfig[]
  drawings: Record<string, Drawing[]> // ключ — secid
  showGrid: boolean
  upColor: string
  downColor: string
  logScale: boolean
}
export interface Watchlist { id: string; name: string; items: Instrument[] }
export type RightTab = 'watchlist' | 'alerts' | 'news' | 'calendar' | 'notes'
export type BottomTab = 'info' | 'events'
export interface UiState {
  leftOpen: boolean; rightOpen: boolean; bottomOpen: boolean
  rightWidth: number; bottomHeight: number
  rightTab: RightTab; bottomTab: BottomTab
}
export interface Workspace {
  id: string
  name: string
  layout: 1 | 2 | 4
  panes: PaneState[] // всегда 4, отображаются первые `layout`
  activePaneId: string
  syncTime: boolean
  watchlists: Watchlist[]
  activeWatchlistId: string
  ui: UiState
  updatedAt: number
}

// ---------- Прочее ----------
export interface NewsItem { title: string; link: string; source: string; publishedAt: number }
export interface CalendarEvent {
  id: string; title: string; start: string // ISO
  source: string; importance: 1 | 2 | 3; note?: string; url?: string
}
export interface Note { id: string; secid: string; text: string; createdAt: number }
export interface AlertRule {
  id: string; instrument: Instrument
  kind: 'price' | 'percent'
  direction: 'above' | 'below' | 'any'
  level: number // цена или процент
  refPrice: number | null // база для процентного алерта
  active: boolean
  createdAt: number
  triggeredAt?: number
  triggeredPrice?: number
}
export interface AppSettings {
  rssFeeds: string[]
  calendarFeeds: string[]
  issBaseUrl: string
}
export interface BackupInfo { name: string; size: number; mtime: number }
