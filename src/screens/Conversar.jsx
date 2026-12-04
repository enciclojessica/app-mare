import { useEffect, useRef, useState } from 'react'
import { supabase, isoDay, weekStart } from '../supabase.js'
import { classificarRisco, RESPOSTA_CRISE, RESPOSTA_REMEDIO } from '../risco.js'

const MOTIVOS = {
  sem_acesso: 'A conversa ainda não foi liberada para a sua conta.',
  limite_dia: 'As conversas de hoje acabaram. Amanhã tem mais.',
  limite_mes: 'As conversas deste mês acabaram. No mês que vem tem mais.',
  limite_global: 'A conversa fez uma pausa este mês. No mês que vem ela volta.',
  nao_configurado: 'A conversa ainda não está ligada.',
  ia_indisponivel: 'Não consegui responder agora. Tente de novo daqui a pouco.',
  sem_login: 'Entre de novo na sua conta para conversar.',
}

const SUGESTOES = [
  'Me ajuda a organizar o meu dia',
  'Uma ideia de algo leve para fazer hoje',
  'Uma receita simples com o que tenho em casa',
  'Quero montar uma rotina de sono',
]

// Separa as linhas "PASSO: texto | minutos" do resto da resposta.
function separarPassos(texto) {
  const passos = []
  const resto = []
  for (const linha of texto.split('\n')) {
    const m = linha.match(/^\s*PASSO:\s*(.+?)\s*(?:\|\s*(\d{1,2})\s*(?:min\w*)?)?\s*$/i)
    if (m) passos.push({ titulo: m[1].slice(0, 120), minutos: m[2] ? Number(m[2]) : 15 })
    else resto.push(linha)
  }
  return { texto: resto.join('\n').trim(), passos: passos.slice(0, 3) }
}

export default function Conversar({ user, notify, go }) {
  const [msgs, setMsgs] = useState([])
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [status, setStatus] = useState(null)
  const [adicionados, setAdicionados] = useState([])
  const [meta, setMeta] = useState(null)
  const [diaDificil, setDiaDificil] = useState(false)
  const fim = useRef(null)

  useEffect(() => {
    supabase.rpc('assistente_status').then(({ data, error }) => setStatus(error ? { ok: false, motivo: 'nao_configurado' } : data))
    Promise.all([
      supabase.from('goals').select('id,goal_steps(id)').eq('week_start', weekStart()).order('created_at', { ascending: false }).limit(1),
      supabase.from('checkins').select('*').eq('day', isoDay()).maybeSingle(),
    ]).then(([g, ck]) => {
      setMeta(g.data?.[0] || null)
      setDiaDificil(ck.data?.mood !== undefined && ck.data?.mood !== null && (ck.data.mood_min ?? ck.data.mood) <= -2)
    })
  }, [])
  useEffect(() => { if (msgs.length) fim.current?.scrollIntoView({ block: 'nearest' }) }, [msgs, enviando])

  async function enviar(e) {
    e.preventDefault()
    const t = texto.trim()
    if (!t || enviando) return
    setTexto('')

    // Filtro no próprio aparelho: crise e remédio nem saem do celular.
    const risco = classificarRisco(t)
    if (risco) {
      setMsgs([...msgs, { role: 'user', content: t, tipo: risco }, { role: 'assistant', content: risco === 'crise' ? RESPOSTA_CRISE : RESPOSTA_REMEDIO, tipo: risco }])
      return
    }
    const nova = [...msgs, { role: 'user', content: t }]
    setMsgs(nova)

    setEnviando(true)
    try {
      const { data: s } = await supabase.auth.getSession()
      const r = await fetch('/api/conversar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token || ''}` },
        body: JSON.stringify({
          mensagens: nova.filter((m) => !m.tipo || m.tipo === 'ok').map(({ role, content }) => ({ role, content })),
          diaDificil,
        }),
      })
      const d = await r.json().catch(() => ({}))
      if (d.uso) setStatus(d.uso)
      if (d.resposta && (d.tipo === 'crise' || d.tipo === 'remedio')) {
        // Tira do histórico a mensagem que disparou o filtro, para ela não seguir para a IA.
        setMsgs([...msgs, { role: 'user', content: t, tipo: d.tipo }, { role: 'assistant', content: d.resposta, tipo: d.tipo }])
      } else if (d.resposta) {
        setMsgs([...nova, { role: 'assistant', content: d.resposta, tipo: d.tipo }])
      } else {
        setMsgs([...nova, { role: 'assistant', content: MOTIVOS[d.erro] || MOTIVOS.ia_indisponivel, tipo: 'erro' }])
      }
    } catch {
      setMsgs([...nova, { role: 'assistant', content: MOTIVOS.ia_indisponivel, tipo: 'erro' }])
    } finally {
      setEnviando(false)
    }
  }

  async function adicionarPasso(p, chave) {
    if (!meta) return
    const { error } = await supabase.from('goal_steps').insert({
      user_id: user.id, goal_id: meta.id, title: p.titulo, minutes: p.minutos, position: meta.goal_steps.length + adicionados.length,
    })
    if (error) { notify('Não consegui salvar.'); return }
    setAdicionados([...adicionados, chave])
    notify('Passo guardado no Rumo.')
  }

  const bloqueado = status && !status.ok
  const semAcesso = status?.motivo === 'sem_acesso' || status?.motivo === 'nao_configurado'

  return (
    <>
      <div className="head">
        <div className="between">
          <h1>Conversar</h1>
          {status?.ok && <span className="tiny">{status.restam_dia} {status.restam_dia === 1 ? 'mensagem' : 'mensagens'} hoje</span>}
        </div>
        <span className="sub">Ajuda prática para o dia a dia: organizar a rotina, ter ideias, estudar, resolver pequenas coisas.</span>
      </div>

      <section className="card" style={{ borderTop: 0, paddingTop: 0 }}>
        <span className="tiny">
          Para desabafar, o lugar é a terapia ou o <button className="link" style={{ minHeight: 0, padding: 0, fontSize: 13 }} onClick={() => go('diario')}>Diário</button>.
          Sobre remédios, só com o psiquiatra. Em crise, a aba <button className="link" style={{ minHeight: 0, padding: 0, fontSize: 13 }} onClick={() => go('apoio')}>Apoio</button>.
          As conversas não ficam salvas.
        </span>

        {semAcesso && <span className="small">{MOTIVOS[status.motivo]}</span>}

        {!semAcesso && msgs.length === 0 && (
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {SUGESTOES.map((s) => (
              <button key={s} className="chip" style={{ padding: '0 12px', fontWeight: 400 }} onClick={() => setTexto(s)}>{s}</button>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-live="polite">
          {msgs.map((m, i) => {
            if (m.role === 'user') return <div key={i} className="bolha eu">{m.content}</div>
            const { texto: corpo, passos } = separarPassos(m.content)
            return (
              <div key={i} className={'bolha ela' + (m.tipo === 'crise' ? ' crise' : '')}>
                <span style={{ whiteSpace: 'pre-wrap' }}>{corpo}</span>
                {m.tipo === 'crise' && (
                  <div className="row" style={{ flexWrap: 'wrap' }}>
                    <a className="btn sm" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href="tel:188">Ligar 188 (CVV)</a>
                    <button className="btn sm ghost" onClick={() => go('apoio')}>Abrir Apoio</button>
                  </div>
                )}
                {passos.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {!meta && <span className="tiny">Defina a meta da semana na aba Rumo para guardar estes passos.</span>}
                    {passos.map((p, j) => {
                      const chave = i + '-' + j
                      const feito = adicionados.includes(chave)
                      return (
                        <button key={chave} className="chip" style={{ padding: '6px 12px', textAlign: 'left', background: feito ? 'var(--lilac)' : 'var(--peach)' }}
                          disabled={!meta || feito} onClick={() => adicionarPasso(p, chave)}>
                          {feito ? 'No Rumo: ' : '+ Rumo: '}{p.titulo} ({p.minutos} min)
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
          {enviando && <div className="bolha ela"><span className="tiny">Pensando…</span></div>}
          <div ref={fim} />
        </div>

        {!semAcesso && (bloqueado
          ? <span className="small">{MOTIVOS[status.motivo] || MOTIVOS.limite_dia}</span>
          : (
            <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label><span className="sr">Sua mensagem</span>
                <textarea className="input" maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva aqui" />
              </label>
              <button className="btn" disabled={enviando || !texto.trim() || !status}>Enviar</button>
            </form>
          ))}
      </section>
    </>
  )
}
