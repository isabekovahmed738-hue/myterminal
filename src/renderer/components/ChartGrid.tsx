import { useWs } from '../store/workspace'
import { useSession } from '../store/session'
import { ChartPane } from '../modules/charts/ChartPane'

/** Многографический режим: 1, 2 или 4 графика; у каждого свои таймфрейм, индикаторы, рисунки, настройки. */
export function ChartGrid() {
  const ws = useWs((s) => s.ws)
  const fs = useSession((s) => s.fullscreenPane)
  const shown = fs ? ws.panes.filter((p) => p.id === fs) : ws.panes.slice(0, ws.layout)
  const cols = fs || shown.length === 1 ? 1 : 2
  const rows = Math.ceil(shown.length / cols)
  return (
    <div className="grid min-h-0 flex-1 gap-px bg-line" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
      {shown.map((p) => <ChartPane key={p.id} pane={p} active={p.id === ws.activePaneId} />)}
    </div>
  )
}
