import { create } from 'zustand'
import type {
  ChartType, Drawing, IndicatorConfig, Instrument, PaneState, RightTab, BottomTab, Timeframe, Watchlist, Workspace
} from '../../shared/types'

export const ikey = (i: Pick<Instrument, 'board' | 'secid'>) => `${i.board}:${i.secid}`
const share = (secid: string, name: string): Instrument => ({ secid, name, engine: 'stock', market: 'shares', board: 'TQBR', group: 'stock_shares' })

export const DEFAULT_INSTRUMENTS: Instrument[] = [
  share('SBER', 'Сбербанк'), share('GAZP', 'Газпром'), share('LKOH', 'Лукойл'), share('YDEX', 'Яндекс'),
  share('GMKN', 'Норникель'), share('ROSN', 'Роснефть'), share('VTBR', 'ВТБ'), share('T', 'Т-Технологии'),
  share('NVTK', 'Новатэк'), share('PLZL', 'Полюс'), share('MGNT', 'Магнит'), share('CHMF', 'Северсталь'), share('MOEX', 'Московская биржа')
]
const uid = () => crypto.randomUUID()

function newPane(inst: Instrument): PaneState {
  return {
    id: uid(), instrument: inst, timeframe: '1D', chartType: 'candles',
    indicators: [], drawings: {}, showGrid: true, upColor: '#2ebd85', downColor: '#f6465d', logScale: false
  }
}

export function createWorkspace(name = 'Основное'): Workspace {
  const panes = ['SBER', 'GAZP', 'LKOH', 'YDEX'].map((s) => newPane(DEFAULT_INSTRUMENTS.find((i) => i.secid === s)!))
  const lists: Watchlist[] = [
    { id: uid(), name: 'Мой список наблюдения', items: DEFAULT_INSTRUMENTS },
    { id: uid(), name: 'Банковский сектор', items: DEFAULT_INSTRUMENTS.filter((i) => ['SBER', 'VTBR', 'T', 'MOEX'].includes(i.secid)) },
    { id: uid(), name: 'Нефтегазовый сектор', items: DEFAULT_INSTRUMENTS.filter((i) => ['GAZP', 'LKOH', 'ROSN', 'NVTK'].includes(i.secid)) },
    { id: uid(), name: 'Перспективные акции', items: [] }
  ]
  return {
    id: uid(), name, layout: 1, panes, activePaneId: panes[0].id, syncTime: true,
    watchlists: lists, activeWatchlistId: lists[0].id,
    ui: { leftOpen: true, rightOpen: true, bottomOpen: true, rightWidth: 320, bottomHeight: 190, rightTab: 'watchlist', bottomTab: 'info' },
    updatedAt: Date.now()
  }
}

interface WsStore {
  ws: Workspace
  loaded: boolean
  list: { id: string; name: string }[]
  set(ws: Workspace, loaded?: boolean): void
  setList(l: { id: string; name: string }[]): void
  patch(fn: (w: Workspace) => Workspace): void
  patchPane(id: string, fn: (p: PaneState) => PaneState): void
  // удобные действия
  setLayout(n: 1 | 2 | 4): void
  setActivePane(id: string): void
  setSymbol(paneId: string, inst: Instrument): void
  setTimeframe(paneId: string, tf: Timeframe): void
  setChartType(paneId: string, t: ChartType): void
  addIndicator(paneId: string, c: IndicatorConfig): void
  updateIndicator(paneId: string, c: IndicatorConfig): void
  removeIndicator(paneId: string, id: string): void
  setDrawings(paneId: string, secid: string, d: Drawing[]): void
  ui(patch: Partial<Workspace['ui']>): void
  openRight(tab: RightTab): void
  openBottom(tab: BottomTab): void
  // watchlists
  addToList(listId: string, inst: Instrument): void
  removeFromList(listId: string, key: string): void
  moveInList(listId: string, from: number, to: number): void
  createList(name: string): void
  renameList(id: string, name: string): void
  deleteList(id: string): void
  selectList(id: string): void
}

export const useWs = create<WsStore>((set, get) => ({
  ws: createWorkspace(), loaded: false, list: [],
  set: (ws, loaded = true) => set({ ws, loaded }),
  setList: (list) => set({ list }),
  patch: (fn) => set((s) => ({ ws: { ...fn(s.ws), updatedAt: Date.now() } })),
  patchPane: (id, fn) => get().patch((w) => ({ ...w, panes: w.panes.map((p) => (p.id === id ? fn(p) : p)) })),
  setLayout: (n) => get().patch((w) => ({ ...w, layout: n })),
  setActivePane: (id) => get().patch((w) => ({ ...w, activePaneId: id })),
  setSymbol: (id, inst) => get().patchPane(id, (p) => ({ ...p, instrument: inst })),
  setTimeframe: (id, tf) => get().patchPane(id, (p) => ({ ...p, timeframe: tf })),
  setChartType: (id, t) => get().patchPane(id, (p) => ({ ...p, chartType: t })),
  addIndicator: (id, c) => get().patchPane(id, (p) => ({ ...p, indicators: [...p.indicators, c] })),
  updateIndicator: (id, c) => get().patchPane(id, (p) => ({ ...p, indicators: p.indicators.map((x) => (x.id === c.id ? c : x)) })),
  removeIndicator: (id, iid) => get().patchPane(id, (p) => ({ ...p, indicators: p.indicators.filter((x) => x.id !== iid) })),
  setDrawings: (id, secid, d) => get().patchPane(id, (p) => ({ ...p, drawings: { ...p.drawings, [secid]: d } })),
  ui: (patch) => get().patch((w) => ({ ...w, ui: { ...w.ui, ...patch } })),
  openRight: (tab) => get().ui({ rightOpen: true, rightTab: tab }),
  openBottom: (tab) => get().ui({ bottomOpen: true, bottomTab: tab }),
  addToList: (lid, inst) => get().patch((w) => ({ ...w, watchlists: w.watchlists.map((l) => (l.id === lid && !l.items.some((i) => ikey(i) === ikey(inst)) ? { ...l, items: [...l.items, inst] } : l)) })),
  removeFromList: (lid, key) => get().patch((w) => ({ ...w, watchlists: w.watchlists.map((l) => (l.id === lid ? { ...l, items: l.items.filter((i) => ikey(i) !== key) } : l)) })),
  moveInList: (lid, from, to) => get().patch((w) => ({
    ...w, watchlists: w.watchlists.map((l) => {
      if (l.id !== lid || to < 0 || to >= l.items.length) return l
      const items = [...l.items]; const [x] = items.splice(from, 1); items.splice(to, 0, x)
      return { ...l, items }
    })
  })),
  createList: (name) => get().patch((w) => { const l = { id: uid(), name, items: [] }; return { ...w, watchlists: [...w.watchlists, l], activeWatchlistId: l.id } }),
  renameList: (id, name) => get().patch((w) => ({ ...w, watchlists: w.watchlists.map((l) => (l.id === id ? { ...l, name } : l)) })),
  deleteList: (id) => get().patch((w) => {
    const rest = w.watchlists.filter((l) => l.id !== id)
    if (!rest.length) return w
    return { ...w, watchlists: rest, activeWatchlistId: w.activeWatchlistId === id ? rest[0].id : w.activeWatchlistId }
  }),
  selectList: (id) => get().patch((w) => ({ ...w, activeWatchlistId: id }))
}))

export const useActivePane = () => useWs((s) => s.ws.panes.find((p) => p.id === s.ws.activePaneId) ?? s.ws.panes[0])
