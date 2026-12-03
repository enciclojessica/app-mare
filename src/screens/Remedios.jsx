import { useEffect, useState } from 'react'
import { supabase, isoDay, lastDays, weekdayShort } from '../supabase.js'

const KIND = { psiquiatra: 'Psiquiatra', terapia: 'Terapia', outro: 'Consulta' }

function icsStamp(date) {
  const p = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}T${p(date.getHours())}${p(date.getMinutes())}00`
}

function buildIcs(meds, appts) {
  const now = icsStamp(new Date())
  const ev = []
  meds.forEach((m) => {
    const [h, mi] = m.time_of_day.split(':').map(Number)
    const d = new Date(); d.setHours(h, mi, 0, 0)
    ev.push([
      'BEGIN:VEVENT', `UID:mare-med-${m.id}`, `DTSTAMP:${now}`, `DTSTART:${icsStamp(d)}`, 'DURATION:PT5M',
      `SUMMARY:Remédio: ${m.name}${m.dose ? ' (' + m.dose + ')' : ''}`, 'RRULE:FREQ=DAILY',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Hora do remédio', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT',
    ].join('\r\n'))
  })
  appts.forEach((a) => {
    const d = new Date(a.starts_at)
    ev.push([
      'BEGIN:VEVENT', `UID:mare-appt-${a.id}`, `DTSTAMP:${now}`, `DTSTART:${icsStamp(d)}`, 'DURATION:PT1H',
      `SUMMARY:${KIND[a.kind]}${a.label ? ' - ' + a.label : ''}`, ...(a.weekly ? ['RRULE:FREQ=WEEKLY'] : []),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Consulta amanhã', 'TRIGGER:-P1D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Consulta em 2 horas', 'TRIGGER:-PT2H', 'END:VALARM', 'END:VEVENT',
    ].join('\r\n'))
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mare//PT-BR', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n')
}

export default function Remedios({ user, notify, go }) {
  const today = isoDay()
  const days = lastDays(7)
  const [meds, setMeds] = useState([])
  const [logs, setLogs] = useState([])
  const [appts, setAppts] = useState([])
  const [form, setForm] = useState(null)
  const [aform, setAform] = useState(null)

  async function load() {
    const [md, dl, ap] = await Promise.all([
      supabase.from('medications').select('*').eq('active', true).order('time_of_day'),
      supabase.from('dose_logs').select('medication_id,day,taken').gte('day', days[0]),
      supabase.from('appointments').select('*').order('starts_at'),
    ])
    setMeds(md.data || []); setLogs(dl.data || []); setAppts(ap.data || [])
  }
  useEffect(() => { load() }, []) // eslint-disable-line

  const takenOn = (id, d) => logs.some((l) => l.medication_id === id && l.day === d && l.taken)

  async function toggle(id) {
    const v = !takenOn(id, today)
    setLogs([...logs.filter((l) => !(l.medication_id === id && l.day === today)), { medication_id: id, day: today, taken: v }])
    const { error } = await supabase.from('dose_logs').upsert({ user_id: user.id, medication_id: id, day: today, taken: v }, { onConflict: 'medication_id,day' })
    if (error) notify('Não consegui salvar. Confira a internet.')
  }

  async function saveMed(e) {
    e.preventDefault()
    const row = { name: form.name.trim(), dose: form.dose.trim() || null, time_of_day: form.time }
    const q = form.id ? supabase.from('medications').update(row).eq('id', form.id) : supabase.from('medications').insert({ ...row, user_id: user.id })
    const { error } = await q
    if (error) { notify('Não consegui salvar.'); return }
    setForm(null); notify('Remédio salvo.'); load()
  }

  async function removeMed(id) {
    if (!confirm('Tirar este remédio da lista? O histórico continua guardado.')) return
    await supabase.from('medications').update({ active: false }).eq('id', id)
    setForm(null); load()
  }

  async function saveAppt(e) {
    e.preventDefault()
    const { error } = await supabase.from('appointments').insert({
      user_id: user.id, kind: aform.kind, label: aform.label.trim() || null,
      starts_at: new Date(aform.when).toISOString(), weekly: aform.weekly,
    })
    if (error) { notify('Não consegui salvar.'); return }
    setAform(null); notify('Consulta salva.'); load()
  }

  async function removeAppt(id) {
    if (!confirm('Apagar esta consulta?')) return
    await supabase.from('appointments').delete().eq('id', id)
    load()
  }

  function downloadIcs() {
    const blob = new Blob([buildIcs(meds, appts.filter((a) => a.weekly || new Date(a.starts_at) > new Date()))], { type: 'text/calendar' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = 'lembretes-mare.ics'; a.click()
    notify('Abra o arquivo para adicionar ao calendário do celular.')
  }

  const perDay = days.map((d) => ({ d, n: meds.filter((m) => takenOn(m.id, d)).length }))
  const fullDays = perDay.filter((x) => meds.length && x.n === meds.length).length
  const upcoming = appts.filter((a) => a.weekly || new Date(a.starts_at) > new Date(Date.now() - 3600000))

  return (
    <>
      <div className="head">
        <h1>Remédios e consultas</h1>
        <span className="sub">Tratamento é o conjunto: remédio, terapia e psiquiatra.</span>
      </div>

      <section className="card">
        <div className="between"><h2>Hoje</h2>
          <button className="link" onClick={() => setForm({ name: '', dose: '', time: '08:00' })}>+ Adicionar</button>
        </div>
        {meds.length === 0 && <span className="small">Cadastre os remédios exatamente como estão na receita (nome, dose e horário).</span>}
        {meds.map((m) => (
          <div key={m.id} className="row">
            <button className={'check' + (takenOn(m.id, today) ? ' on' : '')} aria-pressed={takenOn(m.id, today)} onClick={() => toggle(m.id)}>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontWeight: 600 }}>{m.name}</span>
                <span className="tiny">{m.time_of_day.slice(0, 5)}{m.dose ? ' · ' + m.dose : ''}</span>
              </span>
              <span style={{ fontWeight: 600, fontSize: 14 }}>{takenOn(m.id, today) ? 'Tomei' : 'Marcar'}</span>
            </button>
            <button className="link" aria-label={'Editar ' + m.name} onClick={() => setForm({ id: m.id, name: m.name, dose: m.dose || '', time: m.time_of_day.slice(0, 5) })}>Editar</button>
          </div>
        ))}
        {form && (
          <form className="box" onSubmit={saveMed}>
            <label className="field">Nome do remédio<input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <div className="grid2">
              <label className="field">Dose<input className="input" value={form.dose} placeholder="ex.: 1 comprimido" onChange={(e) => setForm({ ...form, dose: e.target.value })} /></label>
              <label className="field">Horário<input className="input" type="time" required value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></label>
            </div>
            <div className="row">
              <button className="btn sm" style={{ flex: 1 }}>Salvar</button>
              <button type="button" className="btn sm ghost" onClick={() => setForm(null)}>Cancelar</button>
            </div>
            {form.id && <button type="button" className="link danger" onClick={() => removeMed(form.id)}>Tirar da lista</button>}
          </form>
        )}
      </section>

      {meds.length > 0 && (
        <section className="card">
          <div className="between"><h2>Últimos 7 dias</h2><span className="small">{fullDays} de 7 completos</span></div>
          <div className="grid7">
            {perDay.map((x) => (
              <div key={x.d} title={x.d} style={{ height: 36, borderRadius: 10, background: x.n === meds.length ? 'var(--coral)' : x.n > 0 ? 'var(--peach-2)' : 'transparent', border: x.n === 0 ? '1.5px dashed var(--line)' : 0 }} />
            ))}
          </div>
          <div className="grid7 tiny" style={{ textAlign: 'center' }}>{days.map((d) => <span key={d}>{weekdayShort(d)}</span>)}</div>
          <span className="small">Esqueceu um dia? Tudo bem. Não dobre a dose por conta própria: em caso de dúvida, pergunte ao psiquiatra ou ao farmacêutico.</span>
        </section>
      )}

      <section className="card soft">
        <h2>Por que continuar, mesmo bem</h2>
        <span style={{ fontSize: 14, lineHeight: 1.5 }}>Os remédios para o transtorno bipolar agem principalmente prevenindo novas crises. Sentir-se bem costuma ser sinal de que estão funcionando, não de que já dá para parar.</span>
        <span style={{ fontSize: 14, lineHeight: 1.5 }}>Efeito colateral incomodando? Anote no registro do dia e leve para a consulta: muitas vezes dá para ajustar.</span>
        <span style={{ fontSize: 14, lineHeight: 1.5, fontWeight: 600 }}>Nunca pare ou mude a dose sem falar com o psiquiatra.</span>
      </section>

      <section className="card">
        <div className="between"><h2>Consultas</h2>
          <button className="link" onClick={() => setAform({ kind: 'psiquiatra', label: '', when: '', weekly: false })}>+ Adicionar</button>
        </div>
        {upcoming.length === 0 && !aform && <span className="small">Nenhuma consulta marcada aqui ainda.</span>}
        {upcoming.map((a) => (
          <div key={a.id} className="list-item">
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontWeight: 600 }}>{KIND[a.kind]}{a.label ? ' · ' + a.label : ''}</span>
              <span className="tiny">
                {a.weekly
                  ? 'Toda ' + new Date(a.starts_at).toLocaleDateString('pt-BR', { weekday: 'long' }) + ', ' + new Date(a.starts_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                  : new Date(a.starts_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
              </span>
            </span>
            <button className="link danger" aria-label="Apagar consulta" onClick={() => removeAppt(a.id)}>Apagar</button>
          </div>
        ))}
        {aform && (
          <form className="box" onSubmit={saveAppt}>
            <div className="grid4" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
              {Object.entries(KIND).map(([k, l]) => (
                <button type="button" key={k} className={'chip' + (aform.kind === k ? ' on' : '')} style={{ background: aform.kind === k ? undefined : '#fff' }} onClick={() => setAform({ ...aform, kind: k })}>{l}</button>
              ))}
            </div>
            <label className="field">Com quem / onde (opcional)<input className="input" value={aform.label} onChange={(e) => setAform({ ...aform, label: e.target.value })} /></label>
            <label className="field">Data e hora<input className="input" type="datetime-local" required value={aform.when} onChange={(e) => setAform({ ...aform, when: e.target.value })} /></label>
            <label className="row small"><input type="checkbox" checked={aform.weekly} onChange={(e) => setAform({ ...aform, weekly: e.target.checked })} style={{ width: 22, height: 22 }} /> Repete toda semana</label>
            <div className="row">
              <button className="btn sm" style={{ flex: 1 }}>Salvar</button>
              <button type="button" className="btn sm ghost" onClick={() => setAform(null)}>Cancelar</button>
            </div>
          </form>
        )}
        {(meds.length > 0 || upcoming.length > 0) && (
          <button className="btn line" onClick={downloadIcs}>Lembretes no calendário do celular</button>
        )}
        <span className="tiny">O arquivo cria alarmes diários dos remédios e avisos das consultas no calendário. Se mudar um horário, baixe de novo.</span>
        <button className="btn" onClick={() => go('relatorio')}>Relatório do mês para a consulta</button>
      </section>
    </>
  )
}
