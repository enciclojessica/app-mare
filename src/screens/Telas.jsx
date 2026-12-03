import { useEffect, useState } from 'react'
import { supabase, isoDay, addDays, lastDays, weekdayShort } from '../supabase.js'

const APPS = ['TikTok', 'Instagram', 'Outras redes']
const GOALS = [60, 90, 120, 180]
const fmt = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}` : `${m} min`)

export default function Telas({ user, notify, go }) {
  const yesterday = addDays(isoDay(), -1)
  const days = lastDays(8).slice(0, 7) // até ontem
  const [rows, setRows] = useState([])
  const [inputs, setInputs] = useState({})
  const [settings, setSettings] = useState({ screen_goal_minutes: 90, phone_off_time: '23:00', swaps: [] })
  const [swap, setSwap] = useState('')

  async function load() {
    const [st, sc] = await Promise.all([
      supabase.from('settings').select('screen_goal_minutes,phone_off_time,swaps').maybeSingle(),
      supabase.from('screen_time').select('day,app,minutes').gte('day', days[0]),
    ])
    if (st.data) setSettings(st.data)
    const r = sc.data || []
    setRows(r)
    const y = {}
    APPS.forEach((a) => {
      const m = r.find((x) => x.day === yesterday && x.app === a)?.minutes
      y[a] = m === undefined ? { h: '', m: '' } : { h: String(Math.floor(m / 60)), m: String(m % 60) }
    })
    setInputs(y)
  }
  useEffect(() => { load() }, []) // eslint-disable-line

  async function saveSettings(patch) {
    const next = { ...settings, ...patch }
    setSettings(next)
    const { error } = await supabase.from('settings').upsert({ user_id: user.id, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) notify('Não consegui salvar.')
  }

  async function saveYesterday(e) {
    e.preventDefault()
    const payload = APPS.filter((a) => inputs[a].h !== '' || inputs[a].m !== '').map((a) => ({
      user_id: user.id, day: yesterday, app: a,
      minutes: Math.min(1440, (Number(inputs[a].h) || 0) * 60 + (Number(inputs[a].m) || 0)),
    }))
    if (!payload.length) return
    const { error } = await supabase.from('screen_time').upsert(payload, { onConflict: 'user_id,day,app' })
    if (error) { notify('Não consegui salvar.'); return }
    notify('Anotado. Perceber já é um passo.')
    load()
  }

  const total = (d) => rows.filter((r) => r.day === d).reduce((s, r) => s + r.minutes, 0)
  const yTotal = total(yesterday)
  const hasY = rows.some((r) => r.day === yesterday)
  const max = Math.max(settings.screen_goal_minutes, ...days.map(total), 1)
  const goal = settings.screen_goal_minutes

  return (
    <>
      <div className="head">
        <button className="link" style={{ alignSelf: 'flex-start', minHeight: 32, padding: 0 }} onClick={() => go('hoje')}>voltar para Hoje</button>
        <h1>Tempo de tela</h1>
        <span className="sub">Sem culpa: só para perceber e escolher.</span>
      </div>

      <form className="card" onSubmit={saveYesterday}>
        <h2>Ontem nas redes</h2>
        {hasY && (
          <div className="row" style={{ alignItems: 'baseline' }}>
            <b style={{ fontSize: 40 }}>{fmt(yTotal)}</b>
            <span className="small">meta: {fmt(goal)}</span>
          </div>
        )}
        {APPS.map((a) => (
          <div key={a} className="between">
            <span style={{ fontSize: 15, flex: 1 }}>{a}</span>
            <label className="row tiny"><input className="input" style={{ width: 64 }} inputMode="numeric" value={inputs[a]?.h ?? ''} onChange={(e) => setInputs({ ...inputs, [a]: { ...inputs[a], h: e.target.value.replace(/\D/g, '') } })} aria-label={a + ' horas'} />h</label>
            <label className="row tiny"><input className="input" style={{ width: 64 }} inputMode="numeric" value={inputs[a]?.m ?? ''} onChange={(e) => setInputs({ ...inputs, [a]: { ...inputs[a], m: e.target.value.replace(/\D/g, '') } })} aria-label={a + ' minutos'} />min</label>
          </div>
        ))}
        <button className="btn">Salvar ontem</button>
        <span className="tiny">Veja os números no Bem-estar digital (Android) ou no Tempo de Uso (iPhone), nas configurações do celular.</span>
      </form>

      {rows.length > 0 && (
        <section className="card">
          <div className="between"><h2>Últimos 7 dias</h2><span className="small">linha = meta</span></div>
          <div style={{ position: 'relative' }}>
            <div className="bars">
              {days.map((d) => {
                const t = total(d)
                return <div key={d} title={fmt(t)} style={{ height: `${Math.max(4, (t / max) * 100)}%`, background: t > goal ? 'var(--coral)' : 'var(--lilac)' }} />
              })}
            </div>
            <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: `${(goal / max) * 90}px`, borderTop: '2px dashed var(--ink)', opacity: 0.5 }} />
          </div>
          <div className="grid7 tiny" style={{ textAlign: 'center' }}>{days.map((d) => <span key={d}>{weekdayShort(d)}</span>)}</div>
        </section>
      )}

      <section className="card">
        <h2>Minha meta diária</h2>
        <div className="grid4">
          {GOALS.map((g) => (
            <button key={g} className={'chip' + (goal === g ? ' on' : '')} aria-pressed={goal === g} onClick={() => saveSettings({ screen_goal_minutes: g })}>{fmt(g)}</button>
          ))}
        </div>
        <span className="small">O limite de verdade é ligado no próprio celular (Bem-estar digital ou Tempo de Uso), que bloqueia o app quando o tempo acaba. O Maré acompanha e lembra.</span>
      </section>

      <section className="card soft">
        <h2>Vontade de rolar a tela? Troque por 10 minutos de:</h2>
        <button className="list-item" style={{ background: '#fff', border: 0, minHeight: 48, fontSize: 15, width: '100%' }} onClick={() => go('rumo')}>
          Um passo do Rumo <span style={{ color: 'var(--accent)', fontSize: 13 }}>abrir</span>
        </button>
        {settings.swaps.filter((s) => s !== 'Um passo do Rumo').map((s) => (
          <div key={s} className="list-item" style={{ background: '#fff', minHeight: 48 }}>
            <span style={{ fontSize: 15 }}>{s}</span>
            <button className="link danger" aria-label={'Remover ' + s} onClick={() => saveSettings({ swaps: settings.swaps.filter((x) => x !== s) })}>×</button>
          </div>
        ))}
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (swap.trim()) { saveSettings({ swaps: [...settings.swaps, swap.trim()] }); setSwap('') } }}>
          <label style={{ flex: 1 }}><span className="sr">Nova troca</span>
            <input className="input" value={swap} onChange={(e) => setSwap(e.target.value)} placeholder="Outra coisa que me faz bem" />
          </label>
          <button className="btn sm" aria-label="Adicionar">+</button>
        </form>
      </section>

      <section className="card">
        <h2>Rotina de sono</h2>
        <label className="between" style={{ fontSize: 15 }}>Celular longe da cama a partir de
          <input className="input" type="time" style={{ width: 120 }} value={settings.phone_off_time?.slice(0, 5) || '23:00'} onChange={(e) => saveSettings({ phone_off_time: e.target.value })} />
        </label>
        <span className="small">Sono regular é um dos pontos que mais ajudam a manter o humor estável.</span>
      </section>
    </>
  )
}
