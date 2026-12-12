import type { Workspace } from '../../../shared/types'
import { createWorkspace, useWs } from '../../store/workspace'

// Автосохранение рабочих пространств в SQLite (через main). Хранится ВСЁ состояние:
// рисунки, Фибоначчи, индикаторы, настройки графиков, watchlist, таймфреймы, раскладка.
const api = () => window.api

async function refreshList(): Promise<void> {
  const rows = await api().storage.list('workspaces')
  const list = rows.map((r) => { try { const w = JSON.parse(r.json) as Workspace; return { id: w.id, name: w.name } } catch { return null } }).filter(Boolean) as { id: string; name: string }[]
  useWs.getState().setList(list)
}

function sanitize(raw: unknown): Workspace | null {
  const w = raw as Workspace
  if (!w || typeof w.id !== 'string' || !Array.isArray(w.panes) || w.panes.length < 4 || !Array.isArray(w.watchlists)) return null
  return w
}

export async function saveNow(): Promise<void> {
  const { ws, loaded } = useWs.getState()
  if (!loaded) return
  await api().storage.put('workspaces', ws.id, JSON.stringify(ws))
}

export async function loadWorkspace(id: string): Promise<boolean> {
  const json = await api().storage.get('workspaces', id)
  if (!json) return false
  try {
    const w = sanitize(JSON.parse(json))
    if (!w) return false
    useWs.getState().set(w)
    await api().storage.put('meta', 'app', JSON.stringify({ activeWorkspaceId: w.id }))
    return true
  } catch { return false }
}

export async function initPersistence(): Promise<void> {
  const meta = await api().storage.get('meta', 'app')
  const activeId = meta ? (JSON.parse(meta) as { activeWorkspaceId?: string }).activeWorkspaceId : undefined
  let ok = activeId ? await loadWorkspace(activeId) : false
  if (!ok) {
    const any = (await api().storage.list('workspaces'))[0]
    if (any) ok = await loadWorkspace(any.id)
  }
  if (!ok) {
    useWs.getState().set(createWorkspace(), true)
    await saveNow()
    await api().storage.put('meta', 'app', JSON.stringify({ activeWorkspaceId: useWs.getState().ws.id }))
  }
  await refreshList()

  let timer: ReturnType<typeof setTimeout> | null = null
  useWs.subscribe((s, prev) => {
    if (s.ws === prev.ws) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { void saveNow() }, 600) // автосохранение с дебаунсом
  })
  window.api.app.onFlush(() => { void saveNow().finally(() => window.api.app.flushDone()) })
}

export async function switchWorkspace(id: string): Promise<void> { await saveNow(); await loadWorkspace(id) }
export async function newWorkspace(name: string): Promise<void> {
  await saveNow()
  useWs.getState().set(createWorkspace(name))
  await saveNow()
  await api().storage.put('meta', 'app', JSON.stringify({ activeWorkspaceId: useWs.getState().ws.id }))
  await refreshList()
}
export async function renameWorkspace(name: string): Promise<void> { useWs.getState().patch((w) => ({ ...w, name })); await saveNow(); await refreshList() }
export async function deleteWorkspace(id: string): Promise<void> {
  const { list, ws } = useWs.getState()
  if (list.length <= 1) return
  await api().storage.remove('workspaces', id)
  if (id === ws.id) { const next = list.find((l) => l.id !== id)!; await loadWorkspace(next.id) }
  await refreshList()
}
export async function exportWorkspace(): Promise<boolean> {
  await saveNow()
  const { ws } = useWs.getState()
  return api().storage.exportFile(`${ws.name.replace(/[^\w\-а-яё ]/gi, '_')}.myterminal.json`, JSON.stringify({ format: 'myterminal-workspace', version: 1, workspace: ws }, null, 2))
}
export async function importWorkspace(): Promise<string | null> {
  const text = await api().storage.importFile()
  if (!text) return null
  try {
    const j = JSON.parse(text) as { format?: string; workspace?: unknown }
    const w = j.format === 'myterminal-workspace' ? sanitize(j.workspace) : null
    if (!w) return 'Файл не является рабочим пространством MY TERMINAL'
    await saveNow()
    const imported: Workspace = { ...w, id: crypto.randomUUID(), name: `${w.name} (импорт)` }
    useWs.getState().set(imported)
    await saveNow()
    await api().storage.put('meta', 'app', JSON.stringify({ activeWorkspaceId: imported.id }))
    await refreshList()
    return null
  } catch { return 'Не удалось прочитать файл' }
}
