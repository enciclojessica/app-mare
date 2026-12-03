import { useEffect, useState } from 'react'
import { supabase, lastDays, moodInfo } from '../supabase.js'

export default function Relatorio({ go }) {
  const days = lastDays(30)
  const [data, setData] = useState(null)

  useEffect(() => {
    (async () => {
      const [st, ck, md, dl] = await Promise.all([
        supabase.from('settings').select('display_name').maybeSingle(),
        supabase.from('checkins').select('day,mood,sleep_hours,energy,note').gte('day', days[0]).order('day'),
        supabase.from('medications').select('id,name,dose,time_of_day').eq('active', true),
        supabase.from('dose_logs').select('medication_id,day,taken').gte('day', days[0]),
      ])
      setData({ name: st.data?.display_name || '', ck: ck.data || [], meds: md.data || [], logs: dl.data || [] })
    })()
  }, []) // eslint-disable-line

  if (!data) return <div className="report">Carregando…</div>

  const { ck, meds, logs } = data
  const fmtD = (d) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  const moods = ck.filter((c) => c.mood !== null)
  const sleeps = ck.filter((c) => c.sleep_hours !== null).map((c) => Number(c.sleep_hours))
  const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1).replace('.', ',') : '–')
  const takenOn = (d) => logs.filter((l) => l.day === d && l.taken).length
  const daysAllTaken = meds.length ? days.filter((d) => takenOn(d) >= meds.length).length : 0
  const energy = ['baixa', 'média', 'alta']

  return (
    <div className="report">
      <div className="noprint row" style={{ marginBottom: 16 }}>
        <button className="btn ghost" onClick={() => go('remedios')}>Voltar</button>
        <button className="btn" onClick={() => window.print()}>Salvar em PDF / imprimir</button>
      </div>
      <h1 style={{ margin: '0 0 4px', fontSize: 24 }}>Relatório de acompanhamento{data.name ? ': ' + data.name : ''}</h1>
      <p className="small" style={{ marginTop: 0 }}>Período: {fmtD(days[0])} a {fmtD(days[days.length - 1])} · registros feitos pela própria paciente no app Maré</p>

      <h2 style={{ fontSize: 17 }}>Resumo</h2>
      <ul style={{ fontSize: 14, lineHeight: 1.6 }}>
        <li>Dias com registro: {ck.length} de 30</li>
        <li>Humor médio (escala −3 a +3): {avg(moods.map((c) => c.mood))}; dias com humor ≤ −2: {moods.filter((c) => c.mood <= -2).length}; dias com humor ≥ +2: {moods.filter((c) => c.mood >= 2).length}</li>
        <li>Sono médio: {avg(sleeps)} h; noites com menos de 6 h: {sleeps.filter((h) => h < 6).length}</li>
        <li>Remédios: todas as doses marcadas em {daysAllTaken} de 30 dias {meds.length ? `(${meds.map((m) => m.name + (m.dose ? ' ' + m.dose : '') + ' às ' + m.time_of_day.slice(0, 5)).join('; ')})` : '(nenhum remédio cadastrado)'}</li>
      </ul>

      <h2 style={{ fontSize: 17 }}>Dia a dia</h2>
      <table>
        <thead><tr><th>Data</th><th>Humor</th><th>Sono</th><th>Energia</th><th>Remédios</th><th>Anotação</th></tr></thead>
        <tbody>
          {days.map((d) => {
            const c = ck.find((x) => x.day === d)
            return (
              <tr key={d}>
                <td>{fmtD(d)}</td>
                <td>{c && c.mood !== null ? `${c.mood > 0 ? '+' : ''}${c.mood} (${moodInfo(c.mood).label.toLowerCase()})` : '–'}</td>
                <td>{c && c.sleep_hours !== null ? String(Number(c.sleep_hours)).replace('.', ',') + ' h' : '–'}</td>
                <td>{c && c.energy !== null ? energy[c.energy] : '–'}</td>
                <td>{meds.length ? `${takenOn(d)}/${meds.length}` : '–'}</td>
                <td>{c?.note || ''}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="tiny" style={{ marginTop: 16 }}>Dados autorrelatados, sem valor diagnóstico. Servem para apoiar a conversa com a equipe de saúde.</p>
    </div>
  )
}
