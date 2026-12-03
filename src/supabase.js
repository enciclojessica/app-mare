import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
)

// Data local no formato AAAA-MM-DD (fuso do aparelho, não UTC)
export function isoDay(d = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}

export function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return isoDay(d)
}

export function lastDays(n) {
  const today = isoDay()
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)))
}

export function weekStart(iso = isoDay()) {
  const d = new Date(iso + 'T12:00:00')
  const dow = (d.getDay() + 6) % 7 // segunda = 0
  d.setDate(d.getDate() - dow)
  return isoDay(d)
}

export const WEEKDAY = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
export function weekdayShort(iso) {
  return WEEKDAY[new Date(iso + 'T12:00:00').getDay()]
}

export const MOODS = [
  { v: -3, label: 'Muito pra baixo', color: '#2B5C8A', ink: '#FFFFFF' },
  { v: -2, label: 'Pra baixo', color: '#5A86B0', ink: '#FFFFFF' },
  { v: -1, label: 'Um pouco pra baixo', color: '#9DB9D3', ink: '#1E2A33' },
  { v: 0, label: 'Estável', color: '#D9DEE3', ink: '#1E2A33' },
  { v: 1, label: 'Um pouco acelerada', color: '#F2C29B', ink: '#1E2A33' },
  { v: 2, label: 'Acelerada', color: '#E8955A', ink: '#1E2A33' },
  { v: 3, label: 'Muito acelerada', color: '#C9642B', ink: '#FFFFFF' },
]
export const moodInfo = (v) => MOODS.find((m) => m.v === v)
