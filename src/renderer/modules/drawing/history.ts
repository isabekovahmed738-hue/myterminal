import type { Drawing } from '../../../shared/types'
import { useWs } from '../../store/workspace'

// Undo/Redo — на каждый график и инструмент отдельно; хранятся снимки списка рисунков.
const MAX = 100
const undo = new Map<string, string[]>()
const redo = new Map<string, string[]>()
const k = (paneId: string, secid: string) => `${paneId}/${secid}`
const cur = (paneId: string, secid: string): Drawing[] => useWs.getState().ws.panes.find((p) => p.id === paneId)?.drawings[secid] ?? []

/** Применить изменение с записью в историю. `before` — состояние до изменения (если отличается от текущего). */
let lastCoalesce = { key: '', at: 0 }
export function commit(paneId: string, secid: string, next: Drawing[], before?: Drawing[], coalesce?: string): void {
  const key = k(paneId, secid)
  const u = undo.get(key) ?? []
  const same = coalesce !== undefined && lastCoalesce.key === coalesce && Date.now() - lastCoalesce.at < 1000 && u.length > 0
  lastCoalesce = { key: coalesce ?? '', at: Date.now() }
  if (!same) { // быстрые правки одного объекта (ползунок, цвет) сливаются в один шаг отмены
    u.push(JSON.stringify(before ?? cur(paneId, secid)))
    if (u.length > MAX) u.shift()
  }
  undo.set(key, u); redo.set(key, [])
  useWs.getState().setDrawings(paneId, secid, next)
}
export function undoDrawing(paneId: string, secid: string): void {
  const key = k(paneId, secid), u = undo.get(key) ?? []
  const prev = u.pop()
  if (prev === undefined) return
  const r = redo.get(key) ?? []; r.push(JSON.stringify(cur(paneId, secid))); redo.set(key, r)
  useWs.getState().setDrawings(paneId, secid, JSON.parse(prev) as Drawing[])
}
export function redoDrawing(paneId: string, secid: string): void {
  const key = k(paneId, secid), r = redo.get(key) ?? []
  const nxt = r.pop()
  if (nxt === undefined) return
  const u = undo.get(key) ?? []; u.push(JSON.stringify(cur(paneId, secid))); undo.set(key, u)
  useWs.getState().setDrawings(paneId, secid, JSON.parse(nxt) as Drawing[])
}
