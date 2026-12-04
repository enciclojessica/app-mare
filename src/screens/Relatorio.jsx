import { useEffect, useState } from 'react'
import { supabase, lastDays, moodInfo } from '../supabase.js'

export default function Relatorio({ go }) {
  const days = lastDays(30)
  const [data, setData] = useState(null)

  useEffect(() => {
    (async () => {
      const [st, ckNovo, md, dl, on, cd] = await Promise.all([
        supabase.from('settings').select('display_name').maybeSingle(),
        supabase.from('checkins').select('day,mood,mood_min,mood_max,sleep_hours,energy,note').gte('day', days[0]).order('day'),
        supabase.from('medications').select('*').eq('active', true),
        supabase.from('dose_logs').select('medication_id,day,taken').gte('day', days[0]),
        supabase.from('ondas').select('*').gte('day', days[0]).order('at'),
        supabase.from('condicoes').select('id,nome').order('created_at'),
      ])
      const ck = ckNovo.error ? await supabase.from('checkins').select('day,mood,sleep_hours,energy,note').gte('day', days[0]).order('day') : ckNovo
      setData({ name: st.data?.display_name || '', ck: ck.data || [], meds: md.data || [], logs: dl.data || [], ondas: on.data || [], conds: cd.data || [] })
    })()
  }, []) // eslint-disable-line

  if (!data) return <div className="report">Carregando…</div>

  const { ck, meds, logs, ondas, conds } = data
  const horas = (m) => (m.horarios?.length ? m.horarios : [m.time_of_day]).map((h) => h.slice(0, 5)).sort()
  const totalDoses = meds.reduce((n, m) => n + horas(m).length, 0)
  const lo = (c) => c.mood_min ?? c.mood
  const hi = (c) => c.mood_max ?? c.mood
  const nOndas = (d) => ondas.filter((o) => o.day === d).length
  const sinal = (v) => (v > 0 ? '+' : '') + v
  const nomeCond = (id) => conds.find((c) => c.id === id)?.nome
  const notasOndas = (d) => ondas.filter((o) => o.day === d && o.nota).map((o) => new Date(o.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + ': ' + o.nota)
  const fmtD = (d) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  const moods = ck.filter((c) => c.mood !== null)
  const sleeps = ck.filter((c) => c.sleep_hours !== null).map((c) => Number(c.sleep_hours))
  const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1).replace('.', ',') : '–')
  const takenOn = (d) => logs.filter((l) => l.day === d && l.taken).length
  const daysAllTaken = totalDoses ? days.filter((d) => takenOn(d) >= totalDoses).length : 0
  const energy = ['baixa', 'média', 'alta']

  return (
    <div className="report">
      <div className="noprint row" style={{ marginBottom: 16 }}>
        <button className="btn ghost" onClick={() => go('remedios')}>Voltar</button>
        <button className="btn" onClick={() => window.print()}>Salvar em PDF / imprimir</button>
      </div>
      <h1 style={{ margin: '0 0 4px', fontSize: 24 }}>Relatório de acompanhamento{data.name ? ': ' + data.name : ''}</h1>
      <p className="small" style={{ marginTop: 0 }}>Período: {fmtD(days[0])} a {fmtD(days[days.length - 1])} · registros feitos pela própria paciente no app Maré</p>
      {conds.length > 0 && <p className="small" style={{ marginTop: 0 }}>Condições informadas pela paciente: {conds.map((c) => c.nome).join(', ')}</p>}

      <h2 style={{ fontSize: 17 }}>Resumo</h2>
      <ul style={{ fontSize: 14, lineHeight: 1.6 }}>
        <li>Dias com registro: {ck.length} de 30</li>
        <li>Humor (escala −3 a +3), registrado {ondas.length || moods.length} {(ondas.length || moods.length) === 1 ? 'vez' : 'vezes'} no período: dias com algum registro ≤ −2: {moods.filter((c) => lo(c) <= -2).length}; dias com algum registro ≥ +2: {moods.filter((c) => hi(c) >= 2).length}; dias com variação de 3 pontos ou mais: {moods.filter((c) => hi(c) - lo(c) >= 3).length}</li>
        <li>Sono médio: {avg(sleeps)} h; noites com menos de 6 h: {sleeps.filter((h) => h < 6).length}</li>
        <li>Remédios: todas as doses marcadas em {daysAllTaken} de 30 dias {meds.length ? `(${meds.map((m) => m.name + (m.dose ? ' ' + m.dose : '') + ' às ' + horas(m).join(', ') + (nomeCond(m.condicao_id) ? ' · ' + nomeCond(m.condicao_id) : '')).join('; ')})` : '(nenhum remédio cadastrado)'}</li>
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
                <td>{c && c.mood !== null ? (lo(c) === hi(c) ? `${sinal(c.mood)} (${moodInfo(c.mood).label.toLowerCase()})` : `de ${sinal(lo(c))} a ${sinal(hi(c))}`) + (nOndas(d) > 1 ? ` · ${nOndas(d)} registros` : '') : '–'}</td>
                <td>{c && c.sleep_hours !== null ? String(Number(c.sleep_hours)).replace('.', ',') + ' h' : '–'}</td>
                <td>{c && c.energy !== null ? energy[c.energy] : '–'}</td>
                <td>{totalDoses ? `${takenOn(d)}/${totalDoses}` : '–'}</td>
                <td style={{ whiteSpace: 'pre-wrap' }}>{[c?.note, ...notasOndas(d)].filter(Boolean).join('\n')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="tiny" style={{ marginTop: 16 }}>Dados autorrelatados, sem valor diagnóstico. Servem para apoiar a conversa com a equipe de saúde.</p>
    </div>
  )
}
