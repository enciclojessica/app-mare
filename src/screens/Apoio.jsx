import { useEffect, useState } from 'react'
import { supabase, weekdayShort, moodInfo } from '../supabase.js'

function ListEditor({ label, color, title, items, onChange, placeholder }) {
  const [v, setV] = useState('')
  return (
    <div className="box" style={{ background: color }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: title }}>{label}</span>
      {items.map((s) => (
        <div key={s} className="between" style={{ fontSize: 14 }}>
          <span>{s}</span>
          <button className="link danger" aria-label={'Remover ' + s} onClick={() => onChange(items.filter((x) => x !== s))}>×</button>
        </div>
      ))}
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onChange([...items, v.trim()]); setV('') } }}>
        <label style={{ flex: 1 }}><span className="sr">{label}</span>
          <input className="input" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} />
        </label>
        <button className="btn sm" aria-label="Adicionar">+</button>
      </form>
    </div>
  )
}

export default function Apoio({ user, notify }) {
  const [s, setS] = useState({ signs_down: [], signs_up: [], helps: '', how_to_help: '', contacts: [], display_name: '' })
  const [contact, setContact] = useState({ name: '', phone: '' })
  const [shares, setShares] = useState([])
  const [email, setEmail] = useState('')
  const [incoming, setIncoming] = useState([])
  const [summaries, setSummaries] = useState({})

  async function load() {
    const [st, sh, inc] = await Promise.all([
      supabase.from('settings').select('signs_down,signs_up,helps,how_to_help,contacts,display_name').maybeSingle(),
      supabase.from('shares').select('viewer_id,enabled').eq('owner_id', user.id),
      supabase.rpc('shared_with_me'),
    ])
    if (st.data) setS({ ...st.data, helps: st.data.helps || '', how_to_help: st.data.how_to_help || '' })
    setShares(sh.data || [])
    const list = inc.data || []
    setIncoming(list)
    const sums = {}
    for (const o of list) {
      const { data } = await supabase.rpc('weekly_summary', { owner: o.owner_id })
      sums[o.owner_id] = data || []
    }
    setSummaries(sums)
  }
  useEffect(() => { load() }, []) // eslint-disable-line

  async function save(patch) {
    setS({ ...s, ...patch })
    const { error } = await supabase.from('settings').upsert({ user_id: user.id, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) notify('Não consegui salvar.')
  }

  async function setShare(on) {
    if (!email.trim() && on) { notify('Digite o e-mail de quem vai receber o resumo.'); return }
    const { data, error } = await supabase.rpc('share_with', { viewer_email: email.trim(), turn_on: on })
    if (error) { notify('Não consegui alterar.'); return }
    if (data === 'sem_conta') notify('Essa pessoa ainda não tem conta no Maré.')
    else if (data === 'mesma_pessoa') notify('Esse é o seu próprio e-mail.')
    else notify(on ? 'Compartilhamento ligado.' : 'Compartilhamento desligado.')
    load()
  }

  async function stopAll() {
    await supabase.from('shares').update({ enabled: false }).eq('owner_id', user.id)
    notify('Compartilhamento desligado.')
    load()
  }

  const sharing = shares.some((x) => x.enabled)

  return (
    <>
      <div className="head">
        <h1>Apoio</h1>
        <span className="sub">Meu plano, escrito por mim num dia bom.</span>
      </div>

      <section className="card">
        <h2>Ajuda agora</h2>
        <a className="call main" href="tel:188"><span>CVV, apoio emocional (24 h)</span><b>188</b></a>
        <a className="call" href="tel:192"><span>SAMU, emergência</span><b>192</b></a>
        {s.contacts.map((c) => (
          <div key={c.name + c.phone} className="row">
            <a className="call" style={{ flex: 1 }} href={'tel:' + c.phone.replace(/[^\d+]/g, '')}><span>{c.name}</span><span className="tiny">{c.phone}</span></a>
            <button className="link danger" aria-label={'Remover ' + c.name} onClick={() => save({ contacts: s.contacts.filter((x) => x !== c) })}>×</button>
          </div>
        ))}
        <form className="box" onSubmit={(e) => { e.preventDefault(); if (contact.name && contact.phone) { save({ contacts: [...s.contacts, contact] }); setContact({ name: '', phone: '' }) } }}>
          <span className="tiny">Adicionar contato de confiança (psiquiatra, terapeuta, família)</span>
          <div className="grid2">
            <label><span className="sr">Nome</span><input className="input" placeholder="Nome" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} /></label>
            <label><span className="sr">Telefone</span><input className="input" type="tel" placeholder="Telefone" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} /></label>
          </div>
          <button className="btn sm">Adicionar contato</button>
        </form>
      </section>

      <section className="card">
        <h2>Meus sinais de alerta</h2>
        <span className="small">Escreva o que costuma aparecer antes de uma fase difícil. Se notar esses sinais por alguns dias, vale avisar o psiquiatra.</span>
        <ListEditor label="Indo pra baixo" color="#EAF1F7" title="#2B5C8A" items={s.signs_down} onChange={(v) => save({ signs_down: v })} placeholder="ex.: dormir demais" />
        <ListEditor label="Acelerando" color="#FBEEE4" title="#8A4116" items={s.signs_up} onChange={(v) => save({ signs_up: v })} placeholder="ex.: dormir pouco sem cansaço" />
      </section>

      <section className="card">
        <label className="field"><span style={{ fontFamily: 'Nunito, Inter, sans-serif', fontSize: 17, fontWeight: 700, color: 'var(--ink)' }}>O que me ajuda</span>
          <textarea className="input" value={s.helps} onChange={(e) => setS({ ...s, helps: e.target.value })} onBlur={() => save({ helps: s.helps })} placeholder="ex.: tomar banho de mar, ouvir música, conversar com alguém" />
        </label>
        <label className="field"><span style={{ fontFamily: 'Nunito, Inter, sans-serif', fontSize: 17, fontWeight: 700, color: 'var(--ink)' }}>Como quero ser ajudada</span>
          <textarea className="input" value={s.how_to_help} onChange={(e) => setS({ ...s, how_to_help: e.target.value })} onBlur={() => save({ how_to_help: s.how_to_help })} placeholder="ex.: me lembrar do remédio com calma, sem brigar" />
        </label>
        <span className="tiny">Salva sozinho quando você sai do campo.</span>
      </section>

      <section className="card">
        <div className="between">
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontFamily: 'Nunito, Inter, sans-serif', fontSize: 16, fontWeight: 700 }}>Compartilhar resumo semanal</span>
            <span className="tiny">Humor, sono e remédios dos últimos 7 dias</span>
          </span>
          <span className={'toggle' + (sharing ? ' on' : '')} aria-hidden="true"><span /></span>
        </div>
        {sharing ? (
          <>
            <span className="small">Ligado. A pessoa vê só o resumo da semana, nunca as anotações nem o plano de apoio.</span>
            <button className="btn line" onClick={stopAll}>Desligar compartilhamento</button>
          </>
        ) : (
          <>
            <span className="small">Desligado. Nada do que você registra aparece para outra pessoa.</span>
            <label className="field">E-mail de quem vai receber (precisa ter conta no Maré)
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <button className="btn" onClick={() => setShare(true)}>Ligar compartilhamento</button>
          </>
        )}
      </section>

      {incoming.map((o) => (
        <section key={o.owner_id} className="card soft">
          <h2>Resumo de {o.display_name}</h2>
          <span className="small">Compartilhado com você. Use para apoiar, não para cobrar.</span>
          <div className="grid7 tiny" style={{ textAlign: 'center' }}>
            {(summaries[o.owner_id] || []).map((d) => {
              const m = d.mood !== null ? moodInfo(d.mood) : null
              return (
                <div key={d.day} style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
                  <div style={{ width: '100%', height: 36, borderRadius: 8, background: m ? m.color : '#fff', color: m ? m.ink : 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>
                    {m ? (d.mood > 0 ? '+' + d.mood : d.mood) : '·'}
                  </div>
                  <span>{weekdayShort(d.day)}</span>
                  <span>{d.sleep_hours !== null ? String(Number(d.sleep_hours)).replace('.', ',') + 'h' : ''}</span>
                  <span>{d.meds_total ? `${d.meds_taken}/${d.meds_total}` : ''}</span>
                </div>
              )
            })}
          </div>
          <span className="tiny">Linhas: humor, dia, horas de sono, remédios tomados.</span>
        </section>
      ))}

      <section className="card">
        <button className="btn line" onClick={() => supabase.auth.signOut()}>Sair da conta</button>
      </section>
    </>
  )
}
