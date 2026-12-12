import { useCallback, useEffect, useState } from 'react'
import type { CalendarEvent } from '../../../shared/types'
import { useSettings } from '../../store/settings'
import { parseICS } from './ics'

const IMP = ['', '●', '●●', '●●●']

export function CalendarPanel() {
  const feeds = useSettings((s) => s.settings.calendarFeeds)
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [msg, setMsg] = useState('')
  const [form, setForm] = useState({ title: '', start: '', source: 'вручную', importance: 2 })

  const load = useCallback(async () => {
    const rows = await window.api.storage.list('calendar')
    setEvents(rows.map((r) => JSON.parse(r.json) as CalendarEvent).sort((a, b) => a.start.localeCompare(b.start)))
  }, [])
  useEffect(() => { void load() }, [load])

  const save = async (e: Omit<CalendarEvent, 'id'>) => {
    // детерминированный id — повторный импорт той же ленты не плодит дубликаты
    const id = `${e.source}|${e.start}|${e.title}`.slice(0, 120).replace(/[^A-Za-z0-9_.:\-]/g, (c) => c.charCodeAt(0).toString(16))
    await window.api.storage.put('calendar', id.slice(0, 128), JSON.stringify({ ...e, id }))
  }
  const add = async () => {
    if (!form.title.trim() || !form.start) return
    await save({ title: form.title.trim(), start: form.start, source: form.source || 'вручную', importance: form.importance as 1 | 2 | 3 })
    setForm({ ...form, title: '' }); await load()
  }
  const importFile = async () => {
    const text = await window.api.storage.importFile()
    if (!text) return
    const ev = parseICS(text, 'файл .ics')
    for (const e of ev) await save(e)
    setMsg(`Импортировано событий: ${ev.length}`); await load()
  }
  const refreshFeeds = async () => {
    let n = 0
    for (const url of feeds) {
      try { const ev = parseICS(await window.api.feeds.text(url), new URL(url).hostname); for (const e of ev) await save(e); n += ev.length } catch { /* источник недоступен */ }
    }
    setMsg(feeds.length ? `Из лент загружено: ${n}` : 'Ленты календаря не заданы (Настройки)'); await load()
  }
  const now = new Date().toISOString().slice(0, 16)
  return (
    <div className="flex h-full flex-col">
      <div className="space-y-1.5 border-b border-line p-2">
        <input className="w-full" placeholder="Событие (напр. Заседание Банка России)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
        <div className="flex gap-1">
          <input type="datetime-local" className="min-w-0 flex-1" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
          <select value={form.importance} onChange={(e) => setForm({ ...form, importance: Number(e.target.value) })}><option value={1}>●</option><option value={2}>●●</option><option value={3}>●●●</option></select>
        </div>
        <input className="w-full" placeholder="Источник" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
        <div className="flex gap-1"><button className="btn-primary" onClick={() => void add()}>Добавить</button><button className="btn" onClick={() => void importFile()}>Импорт .ics</button><button className="btn" onClick={() => void refreshFeeds()}>Из лент</button></div>
        {msg && <div className="text-[11px] text-mute">{msg}</div>}
      </div>
      <div className="flex-1 overflow-auto">
        {events.map((e) => (
          <div key={e.id} className={`border-b border-line/60 px-2 py-1.5 ${e.start < now ? 'opacity-50' : ''}`}>
            <div className="flex justify-between"><span><span className="text-amber-400">{IMP[e.importance]}</span> {e.title}</span>
              <button className="text-mute hover:text-down" onClick={async () => { await window.api.storage.remove('calendar', e.id); await load() }}>✕</button></div>
            <div className="text-[11px] text-mute">{new Date(e.start).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })} · {e.source}</div>
          </div>
        ))}
        {!events.length && <div className="p-4 text-center text-mute">Нет событий. У MOEX нет открытого API экономического календаря — добавьте события вручную, импортом .ics или лентой в Настройках.</div>}
      </div>
    </div>
  )
}
