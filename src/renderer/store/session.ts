import { create } from 'zustand'
import type { Drawing, DrawingKind } from '../../shared/types'

// Непостоянное (не сохраняемое) состояние интерфейса: инструмент рисования, выделение, буфер.
interface SessionStore {
  tool: DrawingKind | null
  selectedId: string | null
  clipboard: Drawing | null
  fullscreenPane: string | null
  setTool(t: DrawingKind | null): void
  select(id: string | null): void
  setClipboard(d: Drawing | null): void
  setFullscreen(id: string | null): void
}
export const useSession = create<SessionStore>((set) => ({
  tool: null, selectedId: null, clipboard: null, fullscreenPane: null,
  setTool: (tool) => set({ tool, selectedId: null }),
  select: (selectedId) => set({ selectedId }),
  setClipboard: (clipboard) => set({ clipboard }),
  setFullscreen: (fullscreenPane) => set({ fullscreenPane })
}))
