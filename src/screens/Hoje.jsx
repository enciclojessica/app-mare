import { useEffect, useState } from 'react'
import { supabase, isoDay, lastDays, weekdayShort, MOODS, moodInfo } from '../supabase.js'

const LEMBRETES = [
  'O remédio funciona como prevenção: ele protege mais quando é tomado também nos dias bons.',
  'Dormir e acordar em horários parecidos ajuda a manter o humor mais estável.',
  'Registrar um dia difícil também é cuidar de você. Não precisa ser um dia bom para contar.',
  'Terapia e remédio fazem parte do mesmo tratamento: um ajuda o outro a funcionar.',
  'Se algo mudou (sono, energia, vontade de gastar ou de sumir), anote. Isso ajuda muito na consulta.',
  'Um passo pequeno ainda é um passo. Você não precisa resolver a vida hoje.',
  'Efeito colateral incomodando? Anote e leve para o psiquiatra: muitas vezes dá para ajustar.',
]

export default function Hoje({ user, notify, go }) {
  const today = isoDay()
  const [name, setName] = useState('')
  const [mood, setMood] = useState(null)
  const [sleep, setSleep] = useState(7)
  const [energy, setEnergy] = useState(1)
  const [note, setNote] = useState('')
  const [meds, setMeds] = useState([])
  const [taken, setTaken] = useState({})
  const [week, setWeek] = useState([])
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  async function load() {
    const days = lastDays(7)
    const [st, ck, md, dl] = await Promise.all([
      supabase.from('settings').select('display_name').maybeSingle(),
      supabase.from('checkins').select('day,mood,sleep_hours,energy,note').gte('day', days[0]).order('day'),
      supabase.from('medications').select('id,name,dose,time_of_day').eq('active', true).order('time_of_day'),
      supabase.from('dose_logs').select('medication_id,taken').eq('day', today),
    ])
    setName(st.data?.display_name || user.user_metadata?.display_name || '')
    const rows = ck.data || []
    setWeek(days.map((d) => rows.find((r) => r.day === d) || { day: d }))
    const t = rows.find((r) => r.day === today)
    if (t) {
      setMood(t.mood); setSleep(Number(t.sleep_hours ?? 7)); setEnergy(t.energy ?? 1); setNote(t.note || ''); setSaved(true)
    }
    setMeds(md.data || [])
    setTaken(Object.fromEntries((dl.data || []).map((l) => [l.medication_id, l.taken])))
  }
  useEffect(() => { load() }, []) // eslint-disable-line

  async function toggleMed(id) {
    const v = !taken[id]
    setTaken({ ...taken, [id]: v })
    const { error } = await supabase.from('dose_logs').upsert(
      { user_id: user.id, medication_id: id, day: today, taken: v },
      { onConflict: 'medication_id,day' }
    )
    if (error) notify('Não consegui salvar. Confira a internet.')
  }

  async function save() {
    if (mood === null) { notify('Escolha um número para o humor.'); return }
    setBusy(true)
    const { error } = await supabase.from('checkins').upsert(
      { user_id: user.id, day: today, mood, sleep_hours: sleep, energy, note: note.trim() || null },
      { onConflict: 'user_id,day' }
    )
    setBusy(false)
    if (error) { notify('Não consegui salvar. Confira a internet.'); return }
    setSaved(true)
    notify('Registrado. Obrigada por cuidar de você.')
    load()
  }

  // Sinais para conversar com a equipe de saúde (não é diagnóstico)
  const recent = week.filter((d) => d.mood !== undefined && d.mood !== null)
  const lastTwo = week.slice(-2)
  const shortSleep = lastTwo.length === 2 && lastTwo.every((d) => d.sleep_hours !== undefined && d.sleep_hours !== null && Number(d.sleep_hours) < 6)
  const highDays = recent.slice(-5).filter((d) => d.mood >= 2).length
  const lowDays = recent.slice(-5).filter((d) => d.mood <= -2).length

  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const dateLabel = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const dayIndex = Math.floor(Date.now() / 86400000) % LEMBRETES.length

  return (
    <>
      <div className="head">
        <span className="small">{dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}</span>
        <h1>{hello}{name ? `, ${name}` : ''}</h1>
        <span className="sub">{saved ? 'Você já registrou hoje. Pode ajustar se quiser.' : 'Como você está agora? Leva 30 segundos.'}</span>
      </div>

      {shortSleep && <div className="alert">Duas noites seguidas com menos de 6 h de sono. Pouco sono pode ser um sinal de alerta: tente descansar hoje e, se continuar, avise o psiquiatra.</div>}
      {highDays >= 3 && <div className="alert">Vários dias recentes com humor acelerado. Vale olhar seus sinais de alerta na aba Apoio e pensar em antecipar a consulta.</div>}
      {lowDays >= 3 && <div className="alert blue">Vários dias recentes mais pra baixo. Você não precisa passar por isso sozinha: fale com alguém de confiança ou com sua terapeuta. Na aba Apoio estão os contatos.</div>}

      <section className="card">
        <h2>Humor</h2>
        <div className="grid7">
          {MOODS.map((m) => (
            <button key={m.v} aria-label={m.label} aria-pressed={mood === m.v} className={'mood' + (mood === m.v ? ' on' : '')}
              style={{ background: m.color, color: m.ink }} onClick={() => { setMood(m.v); setSaved(false) }}>
              {m.v > 0 ? '+' + m.v : m.v}
            </button>
          ))}
        </div>
        <div className="between tiny"><span>Muito pra baixo</span><span>Estável</span><span>Muito acelerada</span></div>
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)' }}>
          {mood === null ? 'Toque no número que mais combina com hoje' : 'Hoje: ' + moodInfo(mood).label}
        </span>

        <div style={{ display: 'grid', gap: 10 }}>
          <div className="box">
            <span className="tiny">Quantas horas dormi</span>
            <div className="between">
              <button className="step" aria-label="Menos meia hora" onClick={() => setSleep(Math.max(0, sleep - 0.5))}>−</button>
              <b style={{ fontFamily: 'Nunito, Inter, sans-serif', fontSize: 22, whiteSpace: 'nowrap' }}>{String(sleep).replace('.', ',')} h</b>
              <button className="step" aria-label="Mais meia hora" onClick={() => setSleep(Math.min(16, sleep + 0.5))}>+</button>
            </div>
          </div>
          <div className="box">
            <span className="tiny">Energia</span>
            <div className="row" style={{ gap: 6 }}>
              {['Baixa', 'Média', 'Alta'].map((l, i) => (
                <button key={l} className={'pill' + (energy === i ? ' on' : '')} aria-pressed={energy === i} onClick={() => setEnergy(i)}>{l}</button>
              ))}
            </div>
          </div>
        </div>

        {meds.length === 0 ? (
          <button className="check" onClick={() => go('remedios')}>
            <span style={{ fontWeight: 600 }}>Cadastrar meus remédios</span><span className="tiny">abrir</span>
          </button>
        ) : meds.map((m) => (
          <button key={m.id} className={'check' + (taken[m.id] ? ' on' : '')} aria-pressed={!!taken[m.id]} onClick={() => toggleMed(m.id)}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontWeight: 600 }}>{m.name}</span>
              <span className="tiny">{m.time_of_day.slice(0, 5)}{m.dose ? ' · ' + m.dose : ''}</span>
            </span>
            <span style={{ fontWeight: 600, fontSize: 14 }}>{taken[m.id] ? 'Tomei' : 'Marcar'}</span>
          </button>
        ))}

        <label className="field">Quer anotar algo? (opcional, só você vê)
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: discuti no trabalho, dormi mal, dia bom" maxLength={500} />
        </label>
        <button className="btn" onClick={save} disabled={busy}>{busy ? 'Salvando…' : saved ? 'Atualizar registro' : 'Salvar registro'}</button>
      </section>

      <section className="card">
        <div className="between">
          <h2>Sua semana</h2>
          <button className="link" onClick={() => go('relatorio')}>Relatório p/ consulta</button>
        </div>
        <div className="bars" aria-hidden="true">
          {week.map((d) => {
            const m = d.mood !== undefined && d.mood !== null ? moodInfo(d.mood) : null
            return <div key={d.day} style={{ height: m ? `${30 + (d.mood + 3) * 11}%` : '8%', background: m ? m.color : '#E6E9EC' }} />
          })}
        </div>
        <div className="grid7 tiny" style={{ textAlign: 'center' }}>
          {week.map((d) => <span key={d.day}>{weekdayShort(d.day)}</span>)}
        </div>
        <span className="small">
          {recent.length === 0 ? 'Os registros dos últimos 7 dias aparecem aqui.' : `${recent.length} de 7 dias registrados. A altura e a cor mostram o humor (azul: mais pra baixo; laranja: mais acelerada).`}
        </span>
      </section>

      <section className="card soft">
        <h2>Lembrete do dia</h2>
        <span style={{ fontSize: 14, lineHeight: 1.5 }}>{LEMBRETES[dayIndex]}</span>
      </section>
    </>
  )
}
