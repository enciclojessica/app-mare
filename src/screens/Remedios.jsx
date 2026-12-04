import { useEffect, useState } from 'react'
import { supabase, isoDay, lastDays, weekdayShort } from '../supabase.js'
import { baixarLembretes } from '../calendario.js'

const KIND = { psiquiatra: 'Psiquiatra', terapia: 'Terapia', outro: 'Consulta' }
const SUGESTOES = ['Transtorno bipolar', 'Hipertensão', 'Endometriose']

const horariosDe = (m) => (m.horarios?.length ? m.horarios : [m.time_of_day]).map((h) => h.slice(0, 5)).sort()

export default function Remedios({ user, notify, go }) {
  const today = isoDay()
  const days = lastDays(7)
  const [meds, setMeds] = useState([])
  const [logs, setLogs] = useState([])
  const [appts, setAppts] = useState([])
  const [conds, setConds] = useState([])
  const [novaCond, setNovaCond] = useState('')
  const [semColunas, setSemColunas] = useState(false)
  const [form, setForm] = useState(null)
  const [aform, setAform] = useState(null)

  async function load() {
    const [mdNovo, dl, ap, cd] = await Promise.all([
      supabase.from('medications').select('*').eq('active', true).order('time_of_day'),
      supabase.from('dose_logs').select('*').gte('day', days[0]),
      supabase.from('appointments').select('*').order('starts_at'),
      supabase.from('condicoes').select('id,nome').order('created_at'),
    ])
    setSemColunas(!!cd.error)
    setMeds(mdNovo.data || []); setLogs(dl.data || []); setAppts(ap.data || []); setConds(cd.data || [])
  }
  useEffect(() => { load() }, []) // eslint-disable-line

  const takenOn = (id, h, d) => logs.some((l) => l.medication_id === id && l.day === d && (l.horario || '').slice(0, 5) === h && l.taken)

  async function toggle(id, h) {
    const v = !takenOn(id, h, today)
    setLogs([...logs.filter((l) => !(l.medication_id === id && l.day === today && (l.horario || '').slice(0, 5) === h)), { medication_id: id, day: today, horario: h, taken: v }])
    const { error } = await supabase.from('dose_logs').upsert({ user_id: user.id, medication_id: id, day: today, horario: h, taken: v }, { onConflict: 'medication_id,day,horario' })
    if (error) notify('Não consegui salvar. Confira a internet.')
  }

  async function addCond(nome) {
    const n = nome.trim()
    if (!n) return
    if (conds.some((c) => c.nome.toLowerCase() === n.toLowerCase())) { setNovaCond(''); return }
    const { error } = await supabase.from('condicoes').insert({ user_id: user.id, nome: n })
    if (error) { notify('Não consegui salvar.'); return }
    setNovaCond(''); load()
  }

  async function removeCond(c) {
    if (!confirm(`Tirar "${c.nome}" da lista? Os remédios ligados a ela continuam, só ficam sem condição.`)) return
    const { error } = await supabase.from('condicoes').delete().eq('id', c.id)
    if (error) { notify('Não consegui apagar.'); return }
    load()
  }

  async function saveMed(e) {
    e.preventDefault()
    const hs = [...new Set(form.horarios.filter(Boolean))].sort()
    if (!hs.length) { notify('Coloque pelo menos um horário.'); return }
    const row = { name: form.name.trim(), dose: form.dose.trim() || null, time_of_day: hs[0] }
    if (!semColunas) Object.assign(row, { horarios: hs, condicao_id: form.condicao_id || null })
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

  async function downloadIcs() {
    const n = await baixarLembretes()
    notify(n ? 'Abra o arquivo para adicionar ao calendário do celular.' : 'Nenhum lembrete ligado. Escolha os lembretes em Ajustes.')
  }

  const totalDoses = meds.reduce((n, m) => n + horariosDe(m).length, 0)
  const perDay = days.map((d) => ({ d, n: meds.reduce((n, m) => n + horariosDe(m).filter((h) => takenOn(m.id, h, d)).length, 0) }))
  const fullDays = perDay.filter((x) => totalDoses && x.n >= totalDoses).length
  const upcoming = appts.filter((a) => a.weekly || new Date(a.starts_at) > new Date(Date.now() - 3600000))
  const nomeCond = (id) => conds.find((c) => c.id === id)?.nome
  const sugestoes = SUGESTOES.filter((s) => !conds.some((c) => c.nome.toLowerCase() === s.toLowerCase()))

  // Agrupa os remédios por condição, na ordem em que as condições foram cadastradas.
  const grupos = [
    ...conds.map((c) => ({ nome: c.nome, lista: meds.filter((m) => m.condicao_id === c.id) })),
    { nome: conds.length ? 'Sem condição' : null, lista: meds.filter((m) => !m.condicao_id || !nomeCond(m.condicao_id)) },
  ].filter((g) => g.lista.length)

  return (
    <>
      <div className="head">
        <h1>Remédios e consultas</h1>
        <span className="sub">Todos os seus tratamentos num lugar só.</span>
      </div>

      {!semColunas && (
        <section className="card">
          <h2>Minhas condições de saúde</h2>
          {conds.length === 0 && <span className="small">Cadastre as condições que você trata. Depois dá para ligar cada remédio a uma delas.</span>}
          {conds.length > 0 && (
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {conds.map((c) => (
                <span key={c.id} className="chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 6px 0 14px' }}>
                  {c.nome}
                  <button className="link" style={{ minHeight: 36, minWidth: 32, padding: 0 }} aria-label={'Tirar ' + c.nome} onClick={() => removeCond(c)}>×</button>
                </span>
              ))}
            </div>
          )}
          <form className="row" onSubmit={(e) => { e.preventDefault(); addCond(novaCond) }}>
            <label style={{ flex: 1 }}><span className="sr">Nova condição</span>
              <input className="input" value={novaCond} maxLength={80} onChange={(e) => setNovaCond(e.target.value)} placeholder="Ex.: hipertensão" />
            </label>
            <button className="btn sm" disabled={!novaCond.trim()}>Adicionar</button>
          </form>
          {sugestoes.length > 0 && (
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {sugestoes.map((s) => <button key={s} className="chip" style={{ padding: '0 12px', background: '#fff', fontWeight: 400 }} onClick={() => addCond(s)}>+ {s}</button>)}
            </div>
          )}
        </section>
      )}

      <section className="card">
        <div className="between"><h2>Hoje</h2>
          <button className="link" onClick={() => setForm({ name: '', dose: '', horarios: ['08:00'], condicao_id: '' })}>+ Adicionar remédio</button>
        </div>
        {meds.length === 0 && <span className="small">Cadastre os remédios exatamente como estão na receita (nome, dose e horários).</span>}
        {grupos.map((g) => (
          <div key={g.nome || 'todos'} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {g.nome && <span className="tiny" style={{ fontWeight: 600, color: 'var(--coral-ink)' }}>{g.nome}</span>}
            {g.lista.map((m) => (
              <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                <div className="between">
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontWeight: 600 }}>{m.name}</span>
                    {m.dose && <span className="tiny">{m.dose}</span>}
                  </span>
                  <button className="link" aria-label={'Editar ' + m.name} onClick={() => setForm({ id: m.id, name: m.name, dose: m.dose || '', horarios: horariosDe(m), condicao_id: m.condicao_id || '' })}>Editar</button>
                </div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                  {horariosDe(m).map((h) => {
                    const feito = takenOn(m.id, h, today)
                    return (
                      <button key={h} className={'dose' + (feito ? ' on' : '')} aria-pressed={feito} aria-label={`${m.name} das ${h}`} onClick={() => toggle(m.id, h)}>
                        <span>{h}</span>
                        <span>{feito ? 'tomei ✓' : 'marcar'}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        ))}
        {form && (
          <form className="box" onSubmit={saveMed}>
            <label className="field">Nome do remédio<input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="field">Dose<input className="input" value={form.dose} placeholder="ex.: 1 comprimido" onChange={(e) => setForm({ ...form, dose: e.target.value })} /></label>
            {!semColunas && (
              <label className="field">Para qual condição
                <select className="input" value={form.condicao_id} onChange={(e) => setForm({ ...form, condicao_id: e.target.value })}>
                  <option value="">Nenhuma</option>
                  {conds.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </label>
            )}
            <span className="tiny" style={{ color: 'var(--ink)' }}>Horários</span>
            {form.horarios.map((h, i) => (
              <div key={i} className="row">
                <label style={{ flex: 1 }}><span className="sr">{'Horário ' + (i + 1)}</span>
                  <input className="input" type="time" required value={h} onChange={(e) => setForm({ ...form, horarios: form.horarios.map((x, j) => (j === i ? e.target.value : x)) })} />
                </label>
                {form.horarios.length > 1 && <button type="button" className="link danger" aria-label={'Tirar horário ' + (i + 1)} onClick={() => setForm({ ...form, horarios: form.horarios.filter((_, j) => j !== i) })}>tirar</button>}
              </div>
            ))}
            {!semColunas && form.horarios.length < 8 && (
              <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setForm({ ...form, horarios: [...form.horarios, '20:00'] })}>+ outro horário</button>
            )}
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
              <div key={x.d} title={`${x.d}: ${x.n} de ${totalDoses}`} style={{ height: 36, borderRadius: 10, background: x.n >= totalDoses ? 'var(--coral)' : x.n > 0 ? 'var(--peach-2)' : 'transparent', border: x.n === 0 ? '1.5px dashed var(--line)' : 0 }} />
            ))}
          </div>
          <div className="grid7 tiny" style={{ textAlign: 'center' }}>{days.map((d) => <span key={d}>{weekdayShort(d)}</span>)}</div>
          <span className="small">Esqueceu uma dose? Tudo bem. Não dobre a dose por conta própria: em caso de dúvida, pergunte ao médico ou ao farmacêutico.</span>
        </section>
      )}

      <section className="card soft">
        <h2>Por que continuar, mesmo bem</h2>
        <span style={{ fontSize: 14, lineHeight: 1.5 }}>Os remédios para o transtorno bipolar agem principalmente prevenindo novas crises. Sentir-se bem costuma ser sinal de que estão funcionando, não de que já dá para parar.</span>
        <span style={{ fontSize: 14, lineHeight: 1.5 }}>Efeito colateral incomodando? Anote no registro do dia e leve para a consulta: muitas vezes dá para ajustar.</span>
        <span style={{ fontSize: 14, lineHeight: 1.5, fontWeight: 600 }}>Nunca pare ou mude a dose de nenhum remédio sem falar com o médico que receitou.</span>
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
            <label className="field">Com quem / onde (opcional)<input className="input" value={aform.label} placeholder={aform.kind === 'outro' ? 'ex.: ginecologista, cardiologista' : ''} onChange={(e) => setAform({ ...aform, label: e.target.value })} /></label>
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
        <span className="tiny">O arquivo cria os lembretes que você escolheu em <button className="link" style={{ minHeight: 0, padding: 0, fontSize: 13 }} onClick={() => go('ajustes')}>Ajustes</button>. Se mudar um horário, baixe de novo.</span>
        <button className="btn" onClick={() => go('relatorio')}>Relatório do mês para a consulta</button>
      </section>
    </>
  )
}
