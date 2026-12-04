// Lembretes no calendário do celular (arquivo .ics), conforme as escolhas da tela Ajustes.
import { supabase } from './supabase.js'

export const LEMBRETES_PADRAO = { remedios: true, remedio_antes: 0, consultas: true, registro: true, registro_hora: '21:00', celular: false }
const KIND = { psiquiatra: 'Psiquiatra', terapia: 'Terapia', outro: 'Consulta' }

function stamp(date) {
  const p = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}T${p(date.getHours())}${p(date.getMinutes())}00`
}
function hoje(hhmm) {
  const [h, m] = String(hhmm).slice(0, 5).split(':').map(Number)
  const d = new Date(); d.setHours(h || 0, m || 0, 0, 0); return d
}
function evento(uid, inicio, duracao, titulo, extra, alarmes) {
  return ['BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(inicio)}`, `DURATION:${duracao}`,
    `SUMMARY:${titulo}`, ...extra,
    ...alarmes.flatMap(([gatilho, texto]) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${texto}`, `TRIGGER:${gatilho}`, 'END:VALARM']),
    'END:VEVENT'].join('\r\n')
}

export function montarIcs({ meds, appts, prefs, celularHora }) {
  const p = { ...LEMBRETES_PADRAO, ...(prefs || {}) }
  const ev = []
  if (p.remedios) meds.forEach((m) => (m.horarios?.length ? m.horarios : [m.time_of_day]).forEach((h) => ev.push(evento(
    `mare-med-${m.id}-${h.slice(0, 5).replace(':', '')}`, hoje(h), 'PT5M',
    `Remédio: ${m.name}${m.dose ? ' (' + m.dose + ')' : ''}`, ['RRULE:FREQ=DAILY'],
    [[p.remedio_antes ? `-PT${p.remedio_antes}M` : 'PT0M', 'Hora do remédio']]))))
  if (p.consultas) appts.forEach((a) => ev.push(evento(`mare-appt-${a.id}`, new Date(a.starts_at), 'PT1H',
    `${KIND[a.kind]}${a.label ? ' - ' + a.label : ''}`, a.weekly ? ['RRULE:FREQ=WEEKLY'] : [],
    [['-P1D', 'Consulta amanhã'], ['-PT2H', 'Consulta em 2 horas']])))
  if (p.registro) ev.push(evento('mare-registro', hoje(p.registro_hora), 'PT5M', 'Maré: como foi o seu dia?', ['RRULE:FREQ=DAILY'], [['PT0M', 'Registrar o dia no Maré']]))
  if (p.celular && celularHora) ev.push(evento('mare-celular', hoje(celularHora), 'PT5M', 'Hora de deixar o celular longe da cama', ['RRULE:FREQ=DAILY'], [['PT0M', 'Celular longe da cama']]))
  return { texto: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mare//PT-BR', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n'), total: ev.length }
}

// Busca os dados, monta o arquivo e baixa. Devolve quantos lembretes entraram.
export async function baixarLembretes() {
  const [md, ap, st] = await Promise.all([
    supabase.from('medications').select('*').eq('active', true),
    supabase.from('appointments').select('id,kind,label,starts_at,weekly'),
    supabase.from('settings').select('lembretes,phone_off_time').maybeSingle(),
  ])
  const appts = (ap.data || []).filter((a) => a.weekly || new Date(a.starts_at) > new Date())
  const { texto, total } = montarIcs({ meds: md.data || [], appts, prefs: st.data?.lembretes, celularHora: st.data?.phone_off_time || '23:00' })
  if (!total) return 0
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([texto], { type: 'text/calendar' }))
  a.download = 'lembretes-mare.ics'; a.click()
  return total
}
