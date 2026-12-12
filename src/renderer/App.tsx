import { useEffect } from 'react'
import { ikey, useWs } from './store/workspace'
import { useQuotes, startQuotePolling } from './store/quotes'
import { useAlerts, useNotes } from './store/alerts'
import { useSettings } from './store/settings'
import { initPersistence } from './modules/storage/persist'
import { TopBar } from './components/TopBar'
import { LeftToolbar } from './components/LeftToolbar'
import { ChartGrid } from './components/ChartGrid'
import { RightPanel } from './components/RightPanel'
import { BottomPanel } from './components/BottomPanel'
import { Resizer } from './components/Resizer'
import { PromptHost } from './components/PromptDialog'

let boot: Promise<void> | null = null // защита от двойного запуска (StrictMode)

export function App() {
  const loaded = useWs((s) => s.loaded)
  const ws = useWs((s) => s.ws)

  useEffect(() => {
    boot ??= (async () => {
      await initPersistence()
      await Promise.all([useAlerts.getState().load(), useNotes.getState().load(), useSettings.getState().load()])
    })()
  }, [])
  useEffect(() => (loaded ? startQuotePolling() : undefined), [loaded])
  useEffect(() => useQuotes.subscribe((s) => useAlerts.getState().evaluate(ikey, s.quotes)), [])

  if (!loaded) return <div className="flex h-full items-center justify-center text-mute">MY TERMINAL: загрузка…</div>
  const u = ws.ui
  const patch = useWs.getState().ui
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        {u.leftOpen && <LeftToolbar />}
        <div className="flex min-w-0 flex-1 flex-col">
          <ChartGrid />
          {u.bottomOpen ? (
            <>
              <Resizer dir="y" onDelta={(d) => patch({ bottomHeight: Math.max(90, Math.min(500, u.bottomHeight - d)) })} />
              <div style={{ height: u.bottomHeight }} className="shrink-0"><BottomPanel /></div>
            </>
          ) : <button className="h-5 shrink-0 border-t border-line bg-bg1 text-[10px] text-mute hover:text-txt" onClick={() => patch({ bottomOpen: true })}>▴ Информация</button>}
        </div>
        {u.rightOpen ? (
          <>
            <Resizer dir="x" onDelta={(d) => patch({ rightWidth: Math.max(240, Math.min(640, u.rightWidth - d)) })} />
            <div style={{ width: u.rightWidth }} className="shrink-0"><RightPanel /></div>
          </>
        ) : <button className="w-5 shrink-0 border-l border-line bg-bg1 text-[10px] text-mute hover:text-txt" onClick={() => patch({ rightOpen: true })}>◂</button>}
      </div>
      <PromptHost />
    </div>
  )
}
