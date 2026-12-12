import { useEffect, useMemo, useRef, useState } from 'react'
import type { DrawPoint, Drawing } from '../../../shared/types'
import { useSession } from '../../store/session'
import { commit, redoDrawing, undoDrawing } from './history'
import { renderShape, type RenderCtx } from './ShapeRenderer'
import { completePoints, newDrawing, toolDef } from './tools'

export interface ChartCoords extends RenderCtx {
  fromXY(x: number, y: number): DrawPoint | null
}
interface Props { paneId: string; secid: string; drawings: Drawing[]; coords: ChartCoords; active: boolean; tick: number }
type Drag = { id: string; handle: number | null; sx: number; sy: number; orig: { x: number; y: number }[]; before: Drawing[]; moved: boolean }

/** SVG-слой поверх графика: создание, выделение, перемещение, изменение, удаление, копирование объектов. */
export function DrawingLayer({ paneId, secid, drawings, coords, active }: Props) {
  const { tool, selectedId, clipboard, setTool, select, setClipboard } = useSession()
  const svgRef = useRef<SVGSVGElement>(null)
  const [placed, setPlaced] = useState<DrawPoint[]>([])
  const [hover, setHover] = useState<DrawPoint | null>(null)
  const [override, setOverride] = useState<Drawing | null>(null)
  const [textAt, setTextAt] = useState<{ x: number; y: number; pt: DrawPoint } | null>(null)
  const drag = useRef<Drag | null>(null)
  const brush = useRef(false)
  const down = useRef<{ x: number; y: number } | null>(null)

  const def = tool ? toolDef(tool) : null
  const rel = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const finish = (d: Drawing) => {
    commit(paneId, secid, [...drawings, d])
    select(d.id); setTool(null); setPlaced([]); setHover(null)
  }
  const cancelDraft = () => { setPlaced([]); setHover(null); setTextAt(null); brush.current = false }

  useEffect(cancelDraft, [tool, secid]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- рисование ----
  const onBgDown = (e: React.PointerEvent) => {
    if (!def || !tool || e.button !== 0) return
    const { x, y } = rel(e)
    if (y > coords.height || x > coords.width) return
    const pt = coords.fromXY(x, y)
    if (!pt) return
    down.current = { x, y }
    if (def.points === 'free') { brush.current = true; setPlaced([pt]); (e.target as Element).setPointerCapture(e.pointerId); return }
    if (def.points === 'path') { setPlaced((p) => [...p, pt]); return }
    if (def.points === 1) {
      if (tool === 'text' || tool === 'note') { setTextAt({ x, y, pt }); return }
      finish(newDrawing(tool, [pt])); return
    }
    const next = [...placed, pt]
    if (next.length >= def.points) finish(newDrawing(tool, completePoints(tool, next)))
    else setPlaced(next)
  }
  const onBgMove = (e: React.PointerEvent) => {
    if (!def) return
    const { x, y } = rel(e)
    const pt = coords.fromXY(x, y)
    if (!pt) return
    if (brush.current) setPlaced((p) => [...p, pt]); else setHover(pt)
  }
  const onBgUp = (e: React.PointerEvent) => {
    if (brush.current && tool) {
      brush.current = false
      if (placed.length > 1) finish(newDrawing(tool, placed)); else cancelDraft()
      return
    }
    // перетаскивание «нажал — потянул — отпустил» для двухточечных инструментов
    const { x, y } = rel(e)
    if (def && typeof def.points === 'number' && def.points === 2 && placed.length === 1 && down.current && Math.hypot(x - down.current.x, y - down.current.y) > 8) {
      const pt = coords.fromXY(x, y)
      if (pt && tool) finish(newDrawing(tool, completePoints(tool, [placed[0], pt])))
    }
  }

  // ---- выделение / перемещение ----
  const startDrag = (e: React.PointerEvent, d: Drawing, handle: number | null) => {
    if (tool) return
    e.stopPropagation()
    select(d.id)
    const orig = d.points.map((p) => coords.toPt(p.time, p.price)).filter(Boolean) as { x: number; y: number }[]
    if (orig.length !== d.points.length) return
    const { x, y } = rel(e)
    drag.current = { id: d.id, handle, sx: x, sy: y, orig, before: drawings, moved: false }
    window.addEventListener('pointermove', onDragMove)
    window.addEventListener('pointerup', onDragEnd)
  }
  const applyDrag = (ev: { clientX: number; clientY: number }): Drawing | null => {
    const g = drag.current
    const d = g && drawings.find((x) => x.id === g.id)
    if (!g || !d) return null
    const { x, y } = rel(ev)
    const dx = x - g.sx, dy = y - g.sy
    const pts = d.points.map((p, i) => {
      if (g.handle !== null && g.handle !== i) return p
      return coords.fromXY(g.orig[i].x + dx, g.orig[i].y + dy) ?? p
    })
    return { ...d, points: pts }
  }
  const dragMoveRef = useRef<(e: PointerEvent) => void>(() => {})
  const dragEndRef = useRef<(e: PointerEvent) => void>(() => {})
  dragMoveRef.current = (e) => { const g = drag.current; if (!g) return; g.moved = true; setOverride(applyDrag(e)) }
  dragEndRef.current = (e) => {
    window.removeEventListener('pointermove', onDragMove); window.removeEventListener('pointerup', onDragEnd)
    const g = drag.current; drag.current = null
    const nd = g?.moved ? applyDrag(e) : null
    setOverride(null)
    if (g && nd) commit(paneId, secid, drawings.map((x) => (x.id === nd.id ? nd : x)), g.before)
  }
  const onDragMove = useMemo(() => (e: PointerEvent) => dragMoveRef.current(e), [])
  const onDragEnd = useMemo(() => (e: PointerEvent) => dragEndRef.current(e), [])
  useEffect(() => () => { window.removeEventListener('pointermove', onDragMove); window.removeEventListener('pointerup', onDragEnd) }, [onDragMove, onDragEnd])

  // ---- клавиатура: Delete, Ctrl+C/V/Z/Y, Esc, Enter ----
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
      const ctrl = e.ctrlKey || e.metaKey
      const sel = drawings.find((d) => d.id === selectedId)
      if (e.key === 'Escape') { cancelDraft(); setTool(null); select(null) }
      else if (e.key === 'Enter' && tool === 'path' && placed.length > 1) finish(newDrawing('path', placed))
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { commit(paneId, secid, drawings.filter((d) => d.id !== sel.id)); select(null) }
      else if (ctrl && e.key.toLowerCase() === 'c' && sel) setClipboard(sel)
      else if (ctrl && e.key.toLowerCase() === 'v' && clipboard) {
        const pts = clipboard.points.map((p) => coords.toPt(p.time, p.price)).filter(Boolean) as { x: number; y: number }[]
        const moved = pts.map((p) => coords.fromXY(p.x + 24, p.y + 24)).filter(Boolean) as DrawPoint[]
        if (moved.length === clipboard.points.length) {
          const copy: Drawing = { ...JSON.parse(JSON.stringify(clipboard)) as Drawing, id: crypto.randomUUID(), points: moved }
          commit(paneId, secid, [...drawings, copy]); select(copy.id)
        }
      } else if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undoDrawing(paneId, secid) }
      else if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redoDrawing(paneId, secid) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const list = override ? drawings.map((d) => (d.id === override.id ? override : d)) : drawings
  const draft = useMemo(() => {
    if (!tool || !def || !placed.length) return null
    if (def.points === 'free') return newDrawing(tool, placed)
    if (def.points === 'path') return placed.length + (hover ? 1 : 0) < 2 ? null : newDrawing(tool, [...placed, ...(hover ? [hover] : [])])
    if (def.points === 1) return null
    const pts = [...placed, hover ?? placed[placed.length - 1]]
    while (pts.length < def.points) pts.push(pts[pts.length - 1]) // предпросмотр многоточечных фигур
    return newDrawing(tool, completePoints(tool, pts))
  }, [tool, def, placed, hover])

  const sel = list.find((d) => d.id === selectedId)
  const hit = (d: Drawing): Drawing => ({ ...d, style: { ...d.style, color: 'rgba(0,0,0,0.001)', width: 12, fill: 0 }, levels: d.levels?.map((l) => ({ ...l, color: 'rgba(0,0,0,0.001)' })), text: d.kind === 'text' || d.kind === 'note' ? d.text : undefined })

  return (
    <>
      <svg ref={svgRef} className="absolute inset-0 w-full h-full" style={{ pointerEvents: tool ? 'all' : 'none', cursor: tool ? 'crosshair' : 'default' }}
        onPointerDown={onBgDown} onPointerMove={onBgMove} onPointerUp={onBgUp}
        onDoubleClick={() => { if (tool === 'path' && placed.length > 1) finish(newDrawing('path', placed)) }}>
        <defs><clipPath id={`clip-${paneId}`}><rect x={0} y={0} width={coords.width} height={coords.height} /></clipPath></defs>
        <g clipPath={`url(#clip-${paneId})`}>
          {list.map((d) => (
            <g key={d.id} onPointerDown={(e) => startDrag(e, d, null)} style={{ pointerEvents: tool ? 'none' : 'visiblePainted', cursor: 'move' }}>
              {renderShape(hit(d), coords)}
              <g style={{ pointerEvents: 'none' }}>{renderShape(d, coords)}</g>
            </g>
          ))}
          {draft && <g style={{ pointerEvents: 'none' }} opacity={0.85}>{renderShape(draft, coords)}</g>}
        </g>
        {sel && !tool && sel.kind !== 'brush' && sel.kind !== 'path' && sel.points.map((p, i) => {
          const q = coords.toPt(p.time, p.price)
          return q ? <circle key={i} cx={q.x} cy={q.y} r={5} fill="#0d0f12" stroke="#4f8cff" strokeWidth={2} style={{ pointerEvents: 'all', cursor: 'grab' }} onPointerDown={(e) => startDrag(e, sel, i)} /> : null
        })}
      </svg>
      {textAt && tool && (
        <input autoFocus placeholder="Текст и Enter" className="absolute z-20 w-44" style={{ left: textAt.x, top: textAt.y }}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter' && e.currentTarget.value.trim()) { const t = e.currentTarget.value.trim(); const at = textAt; setTextAt(null); finish(newDrawing(tool, [at.pt], t)) }
            if (e.key === 'Escape') { setTextAt(null); setTool(null) }
          }} onBlur={() => setTextAt(null)} />
      )}
    </>
  )
}
