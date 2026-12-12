import { useCallback, useEffect, useState } from 'react'
import type { NewsItem } from '../../../shared/types'
import { useActivePane } from '../../store/workspace'
import { useSettings } from '../../store/settings'

export function NewsPanel() {
  const pane = useActivePane()
  const feeds = useSettings((s) => s.settings.rssFeeds)
  const [items, setItems] = useState<NewsItem[]>([])
  const [busy, setBusy] = useState(false)
  const [only, setOnly] = useState(false)
  const load = useCallback(() => {
    setBusy(true)
    window.api.feeds.news(feeds).then(setItems).catch(() => setItems([])).finally(() => setBusy(false))
  }, [feeds])
  useEffect(() => { load(); const id = setInterval(load, 5 * 60_000); return () => clearInterval(id) }, [load])

  // Фильтр по инструменту: тикер или значимое слово из названия (≥4 букв).
  const words = [pane.instrument.secid, ...pane.instrument.name.split(/\s+/).filter((w) => w.length >= 4)].map((w) => w.toLowerCase())
  const shown = only ? items.filter((n) => words.some((w) => n.title.toLowerCase().includes(w.length > 5 ? w.slice(0, w.length - 1) : w))) : items
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-line p-2">
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />Только по {pane.instrument.secid}</label>
        <button className="btn" onClick={load}>{busy ? '…' : 'Обновить'}</button>
      </div>
      <div className="flex-1 overflow-auto">
        {shown.map((n) => (
          <div key={n.link} className="cursor-pointer border-b border-line/60 px-2 py-2 hover:bg-bg2" onClick={() => void window.api.openExternal(n.link)}>
            <div className="leading-snug">{n.title}</div>
            <div className="mt-0.5 text-[11px] text-mute">{n.source} · {new Date(n.publishedAt * 1000).toLocaleString('ru-RU')} ↗</div>
          </div>
        ))}
        {!shown.length && <div className="p-4 text-center text-mute">{busy ? 'Загрузка…' : 'Новостей нет (проверьте источники в настройках)'}</div>}
      </div>
    </div>
  )
}
