import { useEffect, useState } from 'react'
import type { BackupInfo } from '../../../shared/types'
import { useSettings } from '../../store/settings'
import { exportWorkspace, importWorkspace } from '../storage/persist'

export function SettingsDialog({ onClose }: { onClose(): void }) {
  const { settings, hasToken, save, refreshToken } = useSettings()
  const [rss, setRss] = useState(settings.rssFeeds.join('\n'))
  const [cal, setCal] = useState(settings.calendarFeeds.join('\n'))
  const [base, setBase] = useState(settings.issBaseUrl)
  const [token, setToken] = useState('')
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [path, setPath] = useState('')
  const [version, setVersion] = useState('')
  const [msg, setMsg] = useState('')

  const reload = () => void window.api.storage.listBackups().then(setBackups)
  useEffect(() => { reload(); void window.api.storage.dataPath().then(setPath); void window.api.app.version().then(setVersion) }, [])
  const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter((x) => /^https?:\/\//.test(x))

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div className="max-h-[88vh] w-[640px] overflow-auto rounded border border-line bg-bg1 p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between"><b className="text-sm">Настройки · MY TERMINAL {version}</b><button className="btn" onClick={onClose}>✕</button></div>

        <div className="panel-title mb-1">Источник котировок MOEX</div>
        <div className="mb-3 space-y-2 text-xs">
          <div className="text-mute">Без токена бесплатный ISS отдаёт данные с задержкой ~15 минут. Реальное время доступно только по подписке MOEX — вставьте выданный токен (хранится зашифрованно средствами Windows, в интерфейс не возвращается).</div>
          <div className="flex gap-2">
            <input className="flex-1" type="password" placeholder={hasToken ? '●●●●●● токен сохранён' : 'Токен доступа (Bearer)'} value={token} onChange={(e) => setToken(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
            <button className="btn-primary" onClick={async () => { if (token.trim()) { await window.api.secrets.set('iss_token', token.trim()); setToken(''); await refreshToken(); setMsg('Токен сохранён') } }}>Сохранить</button>
            {hasToken && <button className="btn" onClick={async () => { await window.api.secrets.clear('iss_token'); await refreshToken(); setMsg('Токен удалён') }}>Удалить</button>}
          </div>
          <div className="flex items-center gap-2"><span className="w-28 text-mute">Адрес ISS</span><input className="flex-1" value={base} onChange={(e) => setBase(e.target.value)} onKeyDown={(e) => e.stopPropagation()} /></div>
        </div>

        <div className="panel-title mb-1">Новости: RSS-ленты (по одной на строку)</div>
        <textarea className="mb-3 h-20 w-full" value={rss} onChange={(e) => setRss(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        <div className="panel-title mb-1">Экономический календарь: ленты .ics (по одной на строку)</div>
        <textarea className="mb-2 h-14 w-full" value={cal} onChange={(e) => setCal(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        <button className="btn-primary mb-4" onClick={async () => { await save({ rssFeeds: lines(rss), calendarFeeds: lines(cal), issBaseUrl: /^https:\/\/[\w.-]+(:\d+)?$/.test(base.trim()) ? base.trim() : 'https://iss.moex.com' }); setMsg('Настройки сохранены') }}>Применить источники</button>

        <div className="panel-title mb-1">Данные и резервные копии</div>
        <div className="mb-2 select-text text-xs text-mute">Папка данных: {path}</div>
        <div className="mb-2 flex flex-wrap gap-2">
          <button className="btn" onClick={async () => { await window.api.storage.createBackup(); reload(); setMsg('Резервная копия создана') }}>Создать копию</button>
          <button className="btn" onClick={async () => { setMsg((await exportWorkspace()) ? 'Рабочее пространство экспортировано' : '') }}>Экспорт пространства</button>
          <button className="btn" onClick={async () => { const e = await importWorkspace(); setMsg(e ?? 'Пространство импортировано') }}>Импорт пространства</button>
        </div>
        <div className="max-h-36 overflow-auto rounded border border-line">
          {backups.map((b) => (
            <div key={b.name} className="flex items-center justify-between border-b border-line/60 px-2 py-1 text-xs">
              <span>{new Date(b.mtime).toLocaleString('ru-RU')} · {(b.size / 1024).toFixed(0)} КБ <span className="text-mute">{b.name.includes('manual') ? 'ручная' : b.name.includes('pre-restore') ? 'до восстановления' : 'авто'}</span></span>
              <button className="btn" onClick={() => { if (confirm('Восстановить данные из этой копии? Программа перезапустится.')) void window.api.storage.restoreBackup(b.name) }}>Восстановить</button>
            </div>
          ))}
          {!backups.length && <div className="p-2 text-xs text-mute">Копий пока нет</div>}
        </div>
        {msg && <div className="mt-2 text-xs text-up">{msg}</div>}
      </div>
    </div>
  )
}
