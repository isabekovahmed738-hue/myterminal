import type { CalendarEvent } from '../../../shared/types.ts'

function unfold(t: string): string[] {
  const raw = t.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  for (const l of raw) {
    if ((l.startsWith(' ') || l.startsWith('\t')) && out.length) out[out.length - 1] += l.slice(1)
    else out.push(l)
  }
  return out
}
const unesc = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\')

/** DTSTART → ISO. 'Z' — UTC, иначе «плавающее» локальное время. */
export function parseIcsDate(v: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v.trim())
  if (!m) return null
  const [, y, mo, d, h = '00', mi = '00', s = '00', z] = m
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${s}`
  return z ? `${iso}Z` : iso
}

export function parseICS(text: string, source: string): Omit<CalendarEvent, 'id'>[] {
  const lines = unfold(text)
  const events: Omit<CalendarEvent, 'id'>[] = []
  let cur: Record<string, string> | null = null
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = {}; continue }
    if (line === 'END:VEVENT') {
      if (cur?.SUMMARY && cur.DTSTART) {
        const start = parseIcsDate(cur.DTSTART)
        if (start) events.push({ title: unesc(cur.SUMMARY), start, source, importance: 2, note: cur.DESCRIPTION ? unesc(cur.DESCRIPTION) : undefined, url: cur.URL })
      }
      cur = null; continue
    }
    if (!cur) continue
    const i = line.indexOf(':')
    if (i < 0) continue
    const key = line.slice(0, i).split(';')[0].toUpperCase()
    cur[key] = line.slice(i + 1)
  }
  return events
}
