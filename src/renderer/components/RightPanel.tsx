import type { RightTab } from '../../shared/types'
import { useWs } from '../store/workspace'
import { WatchlistPanel } from '../modules/watchlist/WatchlistPanel'
import { AlertsPanel } from '../modules/alerts/AlertsPanel'
import { NewsPanel } from '../modules/news/NewsPanel'
import { CalendarPanel } from '../modules/calendar/CalendarPanel'
import { NotesPanel } from '../modules/notes/NotesPanel'

const TABS: [RightTab, string][] = [['watchlist', 'Списки'], ['alerts', 'Уведомл.'], ['news', 'Новости'], ['calendar', 'Календарь'], ['notes', 'Заметки']]

export function RightPanel() {
  const tab = useWs((s) => s.ws.ui.rightTab)
  return (
    <div className="flex h-full flex-col bg-bg1">
      <div className="flex border-b border-line">
        {TABS.map(([id, label]) => <button key={id} className={`tab ${tab === id ? 'tab-active' : ''}`} onClick={() => useWs.getState().openRight(id)}>{label}</button>)}
        <button className="btn-ghost ml-auto mr-1 my-1" title="Скрыть панель" onClick={() => useWs.getState().ui({ rightOpen: false })}>▸</button>
      </div>
      <div className="min-h-0 flex-1">
        {tab === 'watchlist' && <WatchlistPanel />}{tab === 'alerts' && <AlertsPanel />}{tab === 'news' && <NewsPanel />}
        {tab === 'calendar' && <CalendarPanel />}{tab === 'notes' && <NotesPanel />}
      </div>
    </div>
  )
}
