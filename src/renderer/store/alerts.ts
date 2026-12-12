import { create } from 'zustand'
import type { AlertRule, Note, Quote } from '../../shared/types'

// Алерты и заметки: каждый элемент — отдельный документ в SQLite.
interface AlertsStore {
  alerts: AlertRule[]
  load(): Promise<void>
  add(a: Omit<AlertRule, 'id' | 'createdAt' | 'active'>): Promise<void>
  remove(id: string): Promise<void>
  evaluate(key: (i: AlertRule['instrument']) => string, quotes: Record<string, Quote>): void
}

const save = (a: AlertRule) => window.api.storage.put('alerts', a.id, JSON.stringify(a))

export const useAlerts = create<AlertsStore>((set, get) => ({
  alerts: [],
  load: async () => {
    const rows = await window.api.storage.list('alerts')
    set({ alerts: rows.map((r) => JSON.parse(r.json) as AlertRule).sort((a, b) => b.createdAt - a.createdAt) })
  },
  add: async (a) => {
    const rule: AlertRule = { ...a, id: crypto.randomUUID(), createdAt: Date.now(), active: true }
    set((s) => ({ alerts: [rule, ...s.alerts] }))
    await save(rule)
  },
  remove: async (id) => {
    set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) }))
    await window.api.storage.remove('alerts', id)
  },
  evaluate: (key, quotes) => {
    for (const a of get().alerts) {
      if (!a.active) continue
      const last = quotes[key(a.instrument)]?.last
      if (last == null) continue
      let hit = false
      if (a.kind === 'price') hit = a.direction === 'above' ? last >= a.level : last <= a.level
      else if (a.refPrice) {
        const pct = ((last - a.refPrice) / a.refPrice) * 100
        hit = a.direction === 'above' ? pct >= a.level : a.direction === 'below' ? pct <= -a.level : Math.abs(pct) >= a.level
      }
      if (!hit) continue
      const done: AlertRule = { ...a, active: false, triggeredAt: Date.now(), triggeredPrice: last }
      set((s) => ({ alerts: s.alerts.map((x) => (x.id === a.id ? done : x)) }))
      void save(done)
      const text = a.kind === 'price'
        ? `${a.instrument.secid}: цена ${last} ${a.direction === 'above' ? '≥' : '≤'} ${a.level}`
        : `${a.instrument.secid}: изменение на ${a.level}% от ${a.refPrice} (сейчас ${last})`
      void window.api.notify('MY TERMINAL — уведомление', text)
    }
  }
}))

interface NotesStore {
  notes: Note[]
  load(): Promise<void>
  add(secid: string, text: string): Promise<void>
  remove(id: string): Promise<void>
}
export const useNotes = create<NotesStore>((set) => ({
  notes: [],
  load: async () => {
    const rows = await window.api.storage.list('notes')
    set({ notes: rows.map((r) => JSON.parse(r.json) as Note).sort((a, b) => b.createdAt - a.createdAt) })
  },
  add: async (secid, text) => {
    const n: Note = { id: crypto.randomUUID(), secid, text, createdAt: Date.now() }
    set((s) => ({ notes: [n, ...s.notes] }))
    await window.api.storage.put('notes', n.id, JSON.stringify(n))
  },
  remove: async (id) => {
    set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }))
    await window.api.storage.remove('notes', id)
  }
}))
