import { useEffect, useState } from 'react'
import { supabase, fotoUrl, isoDay, lastDays, weekdayShort, MOODS, moodInfo } from '../supabase.js'
import { LEMBRETES } from '../content.js'


export default function Hoje({ user, notify, go }) {
  const today = isoDay()
  const [name, setName] = useState('')
  const [foto, setFoto] = useState(null)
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
    supabase.from('settings').select('avatar_path').maybeSingle().then(async ({ data }) => { if (data?.avatar_path) setFoto(await fotoUrl(data.avatar_path)) })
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

  const level = mood ?? 0
  const shift = -level * 18 // maré alta sobe a água
  const setMoodSafe = (v) => { setMood(Math.max(-3, Math.min(3, v))); setSaved(false) }
  const moodText = mood === null ? 'como você está?' : moodInfo(mood).label.toLowerCase()
  const moodSub = mood === null ? 'use as setas ou os pontinhos' : mood === 0 ? 'no meio da escala' : mood < 0 ? 'maré mais baixa' : 'maré mais alta'

  return (
    <>
      <div className="head center" style={{ position: 'relative' }}>
        <button className="btn-ajustes" onClick={() => go('ajustes')}>
          <span>Ajustes</span>
          <span className="avatar" aria-hidden="true">{foto ? <img src={foto} alt="" /> : (name || user.email || '?').charAt(0).toUpperCase()}</span>
        </button>
        <span className="tiny">{dateLabel}</span>
        <h1>{hello}{name ? `, ${name}` : ''}.<br />Como está a maré?</h1>
      </div>

      {shortSleep && <div className="alert">Duas noites seguidas com menos de 6 h de sono. Pouco sono pode ser um sinal de alerta: tente descansar hoje e, se continuar, avise o psiquiatra.</div>}
      {highDays >= 3 && <div className="alert">Vários dias recentes com a maré alta. Vale olhar seus sinais de alerta na aba Apoio e pensar em antecipar a consulta.</div>}
      {lowDays >= 3 && <div className="alert blue">Vários dias recentes com a maré baixa. Você não precisa passar por isso sozinha: fale com alguém de confiança ou com sua terapeuta. Na aba Apoio estão os contatos.</div>}

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 18 }}>
        <div className="tide" aria-hidden="true">
          <svg width="224" height="224" viewBox="0 0 224 224">
            <circle cx="150" cy={62 + Math.max(0, level) * -6} r="26" fill="#FF8A6B" />
            <path style={{ transform: `translateY(${shift}px)` }} d="M0 116 C 32 104, 64 128, 112 116 S 186 104, 224 116 L 224 300 L 0 300 Z" fill="#C9B8F2" />
            <path style={{ transform: `translateY(${shift}px)` }} d="M0 132 C 38 120, 74 144, 112 132 S 190 120, 224 132 L 224 300 L 0 300 Z" fill="#9FB5F0" />
            <path style={{ transform: `translateY(${shift}px)` }} d="M0 160 C 40 150, 76 172, 116 160 S 192 150, 224 160 L 224 300 L 0 300 Z" fill="#566EBD" />
          </svg>
        </div>
        <span style={{ marginTop: 14, fontSize: 32, fontWeight: 300, letterSpacing: '-0.02em' }} aria-live="polite">{moodText}</span>
        <span className="tiny">{moodSub}</span>
        <div className="row" style={{ gap: 14, marginTop: 8 }}>
          <button className="arrow" style={{ background: 'var(--blue-soft)' }} aria-label="Maré mais baixa" onClick={() => setMoodSafe(level - 1)}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="M3 6l5 5 5-5" fill="none" stroke="#3D4FA8" strokeWidth="1.8" /></svg>
          </button>
          <div className="dots">
            {MOODS.map((m) => (
              <button key={m.v} aria-label={m.label} aria-pressed={mood === m.v} onClick={() => setMoodSafe(m.v)}>
                <i className={mood === m.v ? 'on' : ''} style={{ background: m.v === 0 ? '#D9C9D6' : m.color }} />
              </button>
            ))}
          </div>
          <button className="arrow" style={{ background: 'var(--peach-2)' }} aria-label="Maré mais alta" onClick={() => setMoodSafe(level + 1)}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="M3 10l5-5 5 5" fill="none" stroke="#B4522A" strokeWidth="1.8" /></svg>
          </button>
        </div>
      </div>

      <div className="list" style={{ marginTop: 24 }}>
        <div className="li">
          <span className="li-label"><span className="dot" style={{ background: 'var(--lilac)' }} />Dormi</span>
          <div className="row" style={{ gap: 2 }}>
            <button className="step" aria-label="Menos meia hora" onClick={() => setSleep(Math.max(0, sleep - 0.5))}>−</button>
            <span style={{ fontSize: 17, minWidth: 52, textAlign: 'center', whiteSpace: 'nowrap' }}>{String(sleep).replace('.', ',')} h</span>
            <button className="step" aria-label="Mais meia hora" onClick={() => setSleep(Math.min(16, sleep + 0.5))}>+</button>
          </div>
        </div>
        <div className="li">
          <span className="li-label"><span className="dot" style={{ background: 'var(--amber)' }} />Energia</span>
          <div className="row" style={{ gap: 2 }}>
            {['baixa', 'média', 'alta'].map((l, i) => (
              <button key={l} className={'opt' + (energy === i ? ' on' : '')} aria-pressed={energy === i} onClick={() => setEnergy(i)}>{l}</button>
            ))}
          </div>
        </div>
        {meds.length === 0 ? (
          <button className="li" onClick={() => go('remedios')}>
            <span className="li-label"><span className="dot" style={{ background: 'var(--coral)' }} />Cadastrar meus remédios</span>
            <span className="tag">abrir</span>
          </button>
        ) : meds.map((m) => (
          <button key={m.id} className="li" aria-pressed={!!taken[m.id]} onClick={() => toggleMed(m.id)}>
            <span className="li-label"><span className="dot" style={{ background: 'var(--coral)' }} />{m.name} · {m.time_of_day.slice(0, 5)}</span>
            <span className={'tag' + (taken[m.id] ? ' on' : '')}>{taken[m.id] ? 'tomado ✓' : 'marcar'}</span>
          </button>
        ))}
        <label className="li">
          <span className="dot" style={{ background: 'var(--mint)' }} aria-hidden="true" />
          <span className="sr">Anotação do dia (só você vê)</span>
          <input className="bare" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Algo que queira lembrar de hoje…" maxLength={500} />
        </label>
      </div>

      <button className="btn center" style={{ marginTop: 26 }} onClick={save} disabled={busy}>{busy ? 'Guardando…' : saved ? 'Atualizar' : 'Guardar'}</button>

      <section className="card" style={{ marginTop: 34 }}>
        <div className="between">
          <h2>Sua semana</h2>
          <button className="link" onClick={() => go('relatorio')}>relatório p/ consulta</button>
        </div>
        <div className="bars" aria-hidden="true">
          {week.map((d) => {
            const m = d.mood !== undefined && d.mood !== null ? moodInfo(d.mood) : null
            return <div key={d.day} style={{ height: m ? `${30 + (d.mood + 3) * 11}%` : '10%', background: m ? (d.mood === 0 ? '#D9C9D6' : m.color) : 'var(--line)' }} />
          })}
        </div>
        <div className="grid7 tiny" style={{ textAlign: 'center' }}>
          {week.map((d) => <span key={d.day}>{weekdayShort(d.day)}</span>)}
        </div>
        <span className="small">
          {recent.length === 0 ? 'Seus registros dos últimos 7 dias aparecem aqui.' : `${recent.length} de 7 dias registrados. Azul: maré mais baixa; coral: maré mais alta.`}
        </span>
      </section>

      <section className="card">
        <button className="li" style={{ borderTop: 0 }} onClick={() => go('telas')}>
          <span className="li-label"><span className="dot" style={{ background: 'var(--lilac)' }} />Tempo de tela e rotina de sono</span>
          <span className="tag">abrir</span>
        </button>
      </section>

      <section className="card soft">
        <span style={{ fontSize: 13, color: 'var(--coral-ink)', fontWeight: 500 }}>Lembrete do dia</span>
        <span style={{ fontSize: 16, lineHeight: 1.5 }}>{LEMBRETES[dayIndex].texto}</span>
        {LEMBRETES[dayIndex].licao && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => go('aprender?licao=' + LEMBRETES[dayIndex].licao)}>ler mais sobre isso</button>}
      </section>
    </>
  )
}
