import { useRef } from 'react'

/** Перетаскиваемый разделитель панелей. dir: 'x' — меняет ширину, 'y' — высоту. */
export function Resizer({ dir, onDelta }: { dir: 'x' | 'y'; onDelta(d: number): void }) {
  const last = useRef(0)
  const down = (e: React.PointerEvent) => {
    last.current = dir === 'x' ? e.clientX : e.clientY
    const move = (ev: PointerEvent) => { const v = dir === 'x' ? ev.clientX : ev.clientY; onDelta(v - last.current); last.current = v }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  return <div onPointerDown={down} className={`${dir === 'x' ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize'} shrink-0 bg-line hover:bg-accent/60`} />
}
