import { useState } from 'react'
import type { ChartType, Timeframe } from '../../shared/types'
import { useActivePane, useWs } from '../store/workspace'
import { TIMEFRAMES } from '../modules/marketdata/timeframes'
import { SymbolSearch } from './SymbolSearch'
import { askText } from './PromptDialog'
import { IndicatorDialog } from '../modules/indicators/IndicatorDialog'
import { SettingsDialog } from '../modules/settings/SettingsDialog'
import { ComparePanel } from '../modules/compare/ComparePanel'
import { deleteWorkspace, exportWorkspace, importWorkspace, newWorkspace, renameWorkspace, saveNow, switchWorkspace } from '../modules/storage/persist'

const CHART_TYPES: [ChartType, string][] = [['candles', 'Свечи'], ['bars', 'Бары'], ['line', 'Линия'], ['area', 'Область'], ['baseline', 'Базовая линия']]

function Logo() {
  return (
    <div className="flex items-center gap-2 pr-2">
      <svg width="26" height="26" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#1a1e25" stroke="#2a303a" />
        <g strokeWidth="3" strokeLinecap="round"><path d="M18 14v36" stroke="#f6465d" /><rect x="13" y="24" width="10" height="16" rx="2" fill="#f6465d" stroke="none" />
          <path d="M32 10v40" stroke="#2ebd85" /><rect x="27" y="18" width="10" height="22" rx="2" fill="#2ebd85" stroke="none" />
          <path d="M46 20v34" stroke="#2ebd85" /><rect x="41" y="28" width="10" height="18" rx="2" fill="#2ebd85" stroke="none" /></g></svg>
      <span className="text-[13px] font-bold tracking-[0.2em]">MY TERMINAL</span>
    </div>
  )
}

export function TopBar() {
  const pane = useActivePane()
  const ws = useWs((s) => s.ws)
  const list = useWs((s) => s.list)
  const st = useWs.getState()
  const [dlg, setDlg] = useState<null | 'ind' | 'settings' | 'compare'>(null)
  const [saved, setSaved] = useState(false)

  return (
    <div className="flex h-11 items-center gap-2 border-b border-line bg-bg1 px-3">
      <Logo />
      <SymbolSearch className="w-64" onPick={(i) => st.setSymbol(pane.id, i)} />
      <div className="flex items-center rounded bg-bg2 p-0.5">
        {TIMEFRAMES.map((tf: Timeframe) => (
          <button key={tf} className={`rounded px-2 py-1 text-xs ${pane.timeframe === tf ? 'bg-accent text-white' : 'text-mute hover:text-txt'}`} onClick={() => st.setTimeframe(pane.id, tf)}>{tf}</button>
        ))}
      </div>
      <select value={pane.chartType} onChange={(e) => st.setChartType(pane.id, e.target.value as ChartType)} title="Тип графика">
        {CHART_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button className="btn" onClick={() => setDlg('ind')}>ƒ Индикаторы</button>
      <button className="btn" onClick={() => setDlg('compare')}>⇄ Сравнение</button>

      <div className="ml-2 flex items-center rounded bg-bg2 p-0.5" title="Количество графиков">
        {([1, 2, 4] as const).map((n) => <button key={n} className={`rounded px-2 py-1 text-xs ${ws.layout === n ? 'bg-accent text-white' : 'text-mute hover:text-txt'}`} onClick={() => st.setLayout(n)}>{n === 1 ? '▢' : n === 2 ? '◫' : '▦'} {n}</button>)}
      </div>
      <label className="flex items-center gap-1 text-xs text-mute" title="Синхронизировать временную шкалу между графиками"><input type="checkbox" checked={ws.syncTime} onChange={(e) => st.patch((w) => ({ ...w, syncTime: e.target.checked }))} />синхр. время</label>

      <div className="ml-auto flex items-center gap-2">
        <select className="max-w-40" value={ws.id} onChange={(e) => void switchWorkspace(e.target.value)} title="Рабочее пространство">
          {list.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <details className="relative">
          <summary className="btn cursor-pointer list-none">⋯</summary>
          <div className="absolute right-0 top-full z-50 mt-1 w-52 rounded border border-line bg-bg2 py-1 shadow-xl" onClick={(e) => (e.currentTarget.parentElement as HTMLDetailsElement).removeAttribute('open')}>
            <button className="block w-full px-3 py-1.5 text-left hover:bg-bg3" onClick={() => void askText('Название пространства', 'Новое').then((n) => { if (n) void newWorkspace(n) })}>Новое пространство</button>
            <button className="block w-full px-3 py-1.5 text-left hover:bg-bg3" onClick={() => void askText('Переименовать', ws.name).then((n) => { if (n) void renameWorkspace(n) })}>Переименовать</button>
            <button className="block w-full px-3 py-1.5 text-left hover:bg-bg3" onClick={() => void exportWorkspace()}>Экспорт в файл…</button>
            <button className="block w-full px-3 py-1.5 text-left hover:bg-bg3" onClick={() => void importWorkspace().then((e) => { if (e) alert(e) })}>Импорт из файла…</button>
            <button className="block w-full px-3 py-1.5 text-left text-down hover:bg-bg3" onClick={() => { if (list.length > 1 && confirm(`Удалить пространство «${ws.name}»?`)) void deleteWorkspace(ws.id) }}>Удалить пространство</button>
          </div>
        </details>
        <button className="btn" title="Сохранить сейчас (автосохранение работает постоянно)" onClick={async () => { await saveNow(); setSaved(true); setTimeout(() => setSaved(false), 1200) }}>{saved ? '✓ Сохранено' : '💾 Сохранить'}</button>
        <button className="btn" onClick={() => setDlg('settings')}>⚙ Настройки</button>
      </div>
      {dlg === 'ind' && <IndicatorDialog paneId={pane.id} id="new" onClose={() => setDlg(null)} />}
      {dlg === 'settings' && <SettingsDialog onClose={() => setDlg(null)} />}
      {dlg === 'compare' && <ComparePanel onClose={() => setDlg(null)} />}
    </div>
  )
}
