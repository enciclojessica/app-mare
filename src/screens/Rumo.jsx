import { useEffect, useState } from 'react'
import { supabase, isoDay, weekStart } from '../supabase.js'

const IDEIAS = [
  ['Atualizar o currículo', 30],
  ['Salvar 3 vagas que me interessam', 15],
  ['Enviar 1 candidatura', 20],
  ['Pesquisar 1 curso curto gratuito', 15],
  ['Conversar com alguém que trabalha na área', 20],
  ['Escrever 3 coisas que gosto de fazer', 10],
]

export default function Rumo({ user, notify }) {
  const ws = weekStart()
  const [goal, setGoal] = useState(null)
  const [steps, setSteps] = useState([])
  const [past, setPast] = useState([])
  const [lowDay, setLowDay] = useState(false)
  const [newGoal, setNewGoal] = useState('')
  const [stepText, setStepText] = useState('')
  const [stepMin, setStepMin] = useState('15')
  const [editing, setEditing] = useState(false)

  async function load() {
    const [g, ck] = await Promise.all([
      supabase.from('goals').select('id,title,week_start,goal_steps(id,title,minutes,done,position)').order('week_start', { ascending: false }).order('created_at', { ascending: false }).limit(6),
      supabase.from('checkins').select('mood').eq('day', isoDay()).maybeSingle(),
    ])
    const all = g.data || []
    const cur = all.find((x) => x.week_start === ws) || null
    setGoal(cur)
    setSteps(cur ? [...cur.goal_steps].sort((a, b) => a.position - b.position) : [])
    setPast(all.filter((x) => x.week_start !== ws).slice(0, 4))
    setLowDay(ck.data?.mood !== undefined && ck.data?.mood !== null && ck.data.mood <= -2)
  }
  useEffect(() => { load() }, []) // eslint-disable-line

  async function createGoal(e) {
    e.preventDefault()
    if (!newGoal.trim()) return
    if (goal && editing) {
      await supabase.from('goals').update({ title: newGoal.trim() }).eq('id', goal.id)
    } else {
      const { error } = await supabase.from('goals').insert({ user_id: user.id, title: newGoal.trim(), week_start: ws })
      if (error) { notify('Não consegui salvar.'); return }
    }
    setNewGoal(''); setEditing(false); load()
  }

  async function addStep(title, minutes) {
    if (!goal || !title.trim()) return
    const { error } = await supabase.from('goal_steps').insert({
      user_id: user.id, goal_id: goal.id, title: title.trim(), minutes: Number(minutes) || null, position: steps.length,
    })
    if (error) { notify('Não consegui salvar.'); return }
    setStepText(''); load()
  }

  async function toggle(s) {
    setSteps(steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))
    await supabase.from('goal_steps').update({ done: !s.done }).eq('id', s.id)
    if (!s.done) notify('Passo feito. Isso conta!')
  }

  async function removeStep(id) {
    await supabase.from('goal_steps').delete().eq('id', id)
    load()
  }

  const done = steps.filter((s) => s.done).length
  const pending = steps.filter((s) => !s.done)
  const shortest = pending.length ? pending.reduce((a, b) => ((a.minutes ?? 999) <= (b.minutes ?? 999) ? a : b)) : null
  const shown = lowDay && shortest ? [shortest] : steps

  return (
    <>
      <div className="head">
        <h1>Rumo</h1>
        <span className="sub">Trabalho e propósito, um passo pequeno de cada vez.</span>
      </div>

      {(!goal || editing) ? (
        <form className="card dark" onSubmit={createGoal}>
          <label className="field" style={{ color: '#fff' }}>{editing ? 'Editar a meta da semana' : 'Qual é a meta desta semana?'}
            <input className="input" value={newGoal} onChange={(e) => setNewGoal(e.target.value)} placeholder="Ex.: me candidatar a 2 vagas" />
          </label>
          <span style={{ fontSize: 13 }}>Algo pequeno e possível. Dá para trocar depois.</span>
          <div className="row">
            <button className="btn" style={{ background: '#fff', color: 'var(--accent-dark)', flex: 1 }}>Salvar meta</button>
            {editing && <button type="button" className="btn" style={{ background: 'transparent', border: '1px solid #fff' }} onClick={() => setEditing(false)}>Cancelar</button>}
          </div>
        </form>
      ) : (
        <section className="card dark">
          <div className="between"><span style={{ fontSize: 13 }}>Meta da semana</span>
            <button className="link" style={{ color: '#fff' }} onClick={() => { setNewGoal(goal.title); setEditing(true) }}>Editar</button>
          </div>
          <span style={{ fontFamily: 'Nunito, Inter, sans-serif', fontSize: 20, fontWeight: 800, lineHeight: 1.3 }}>{goal.title}</span>
          <div style={{ height: 8, borderRadius: 4, background: 'rgba(255,255,255,.25)' }}>
            <div style={{ width: steps.length ? `${(done / steps.length) * 100}%` : 0, height: 8, borderRadius: 4, background: '#fff' }} />
          </div>
          <span style={{ fontSize: 13 }}>{done} de {steps.length} passos feitos</span>
        </section>
      )}

      {goal && !editing && (
        <section className="card">
          <h2>Passos</h2>
          {lowDay && shortest && <span className="small">Hoje o humor está mais pra baixo, então vamos só com o passo mais curto. Se não der, tudo bem também.</span>}
          {shown.map((s) => (
            <div key={s.id} className="row">
              <button className="task" aria-pressed={s.done} onClick={() => toggle(s)}>
                <span className={'tick' + (s.done ? ' on' : '')}>{s.done ? '✓' : ''}</span>
                <span style={{ flex: 1, fontSize: 15, textDecoration: s.done ? 'line-through' : 'none' }}>{s.title}</span>
                {s.minutes && <span className="tiny">{s.minutes} min</span>}
              </button>
              <button className="link danger" aria-label={'Apagar ' + s.title} onClick={() => removeStep(s.id)}>×</button>
            </div>
          ))}
          {lowDay && shortest && steps.length > 1 && <span className="tiny">{steps.length - 1} outros passos ficam guardados para outro dia.</span>}
          <form className="row" onSubmit={(e) => { e.preventDefault(); addStep(stepText, stepMin) }}>
            <label style={{ flex: 1 }}><span className="sr">Novo passo</span>
              <input className="input" value={stepText} onChange={(e) => setStepText(e.target.value)} placeholder="Novo passo" />
            </label>
            <label><span className="sr">Minutos</span>
              <select className="input" style={{ width: 92 }} value={stepMin} onChange={(e) => setStepMin(e.target.value)}>
                {['5', '10', '15', '20', '30', '45', '60'].map((m) => <option key={m} value={m}>{m} min</option>)}
              </select>
            </label>
            <button className="btn sm" aria-label="Adicionar passo">+</button>
          </form>
          {steps.length < 3 && (
            <>
              <span className="tiny">Ideias de passos (toque para adicionar):</span>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                {IDEIAS.filter(([t]) => !steps.some((s) => s.title === t)).slice(0, 4).map(([t, m]) => (
                  <button key={t} className="chip" style={{ padding: '0 12px', fontWeight: 500 }} onClick={() => addStep(t, m)}>{t}</button>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <section className="card soft">
        <h2>Conversar sobre carreira</h2>
        <span style={{ fontSize: 14, lineHeight: 1.5 }}>Em breve: uma assistente para ajudar a descobrir o que combina com você, montar o currículo e transformar ideias em passos.</span>
        <span className="tiny">Ela vai cuidar só de metas e rotina. Sobre remédios ou crise, o caminho é o psiquiatra e a aba Apoio.</span>
      </section>

      {past.length > 0 && (
        <section className="card">
          <h2>Semanas anteriores</h2>
          {past.map((p) => {
            const d = p.goal_steps.filter((s) => s.done).length
            return (
              <div key={p.id} className="list-item">
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{p.title}</span>
                  <span className="tiny">semana de {new Date(p.week_start + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</span>
                </span>
                <span className="tiny">{d}/{p.goal_steps.length}</span>
              </div>
            )
          })}
        </section>
      )}
    </>
  )
}
