import { useState } from 'react'
import { useActivePane } from '../../store/workspace'
import { useNotes } from '../../store/alerts'

export function NotesPanel() {
  const pane = useActivePane()
  const notes = useNotes((s) => s.notes)
  const [text, setText] = useState('')
  const [all, setAll] = useState(false)
  const secid = pane.instrument.secid
  const shown = all ? notes : notes.filter((n) => n.secid === secid)
  const add = () => { if (text.trim()) { void useNotes.getState().add(secid, text.trim()); setText('') } }
  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-line p-2">
        <div className="text-xs">Заметка по <b>{secid}</b></div>
        <textarea className="h-20 w-full resize-none" value={text} placeholder="Ваши мысли, сценарии, уровни…" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && e.ctrlKey) add() }} />
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-1 text-xs text-mute"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Все инструменты</label>
          <button className="btn-primary" onClick={add}>Сохранить (Ctrl+Enter)</button>
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        {shown.map((n) => (
          <div key={n.id} className="border-b border-line/60 px-2 py-2">
            <div className="flex justify-between text-[11px] text-mute"><span>{all && <b className="mr-2 text-txt">{n.secid}</b>}{new Date(n.createdAt).toLocaleString('ru-RU')}</span>
              <button className="hover:text-down" onClick={() => void useNotes.getState().remove(n.id)}>✕</button></div>
            <div className="select-text whitespace-pre-wrap">{n.text}</div>
          </div>
        ))}
        {!shown.length && <div className="p-4 text-center text-mute">Заметок пока нет</div>}
      </div>
    </div>
  )
}
