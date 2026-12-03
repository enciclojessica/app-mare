import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase.js'
import { classificarRisco, RESPOSTA_CRISE, RESPOSTA_REMEDIO } from '../risco.js'

const MOTIVOS = {
  sem_acesso: 'O assistente ainda não foi liberado para a sua conta.',
  limite_dia: 'As conversas de hoje acabaram. Amanhã tem mais.',
  limite_mes: 'As conversas deste mês acabaram. No mês que vem tem mais.',
  limite_global: 'O assistente fez uma pausa este mês. No mês que vem ele volta.',
  nao_configurado: 'O assistente ainda não está ligado.',
  ia_indisponivel: 'Não consegui responder agora. Tente de novo daqui a pouco.',
  sem_login: 'Entre de novo na sua conta para conversar.',
}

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

export default function Assistente({ goal, lowDay, onAddStep, go }) {
  const [msgs, setMsgs] = useState([])
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [status, setStatus] = useState(null)
  const [aberto, setAberto] = useState(false)
  const [adicionados, setAdicionados] = useState([])
  const fim = useRef(null)

  useEffect(() => {
    supabase.rpc('assistente_status').then(({ data, error }) => setStatus(error ? { ok: false, motivo: 'nao_configurado' } : data))
  }, [])
  useEffect(() => { fim.current?.scrollIntoView({ block: 'nearest' }) }, [msgs, enviando])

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
      const r = await fetch('/api/rumo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token || ''}` },
        body: JSON.stringify({
          mensagens: nova.filter((m) => m.tipo !== 'crise' && m.tipo !== 'remedio' && m.tipo !== 'erro').map(({ role, content }) => ({ role, content })),
          diaDificil: lowDay,
        }),
      })
      const d = await r.json().catch(() => ({}))
      if (d.uso) setStatus(d.uso)
      if (d.resposta && (d.tipo === 'crise' || d.tipo === 'remedio')) {
        // Tira do histórico a mensagem que disparou o filtro, para ela não seguir para a IA.
        setMsgs([...msgs, { role: 'user', content: t, tipo: d.tipo }, { role: 'assistant', content: d.resposta, tipo: d.tipo }])
      } else if (d.resposta) setMsgs([...nova, { role: 'assistant', content: d.resposta, tipo: d.tipo }])
      else setMsgs([...nova, { role: 'assistant', content: MOTIVOS[d.erro] || MOTIVOS.ia_indisponivel, tipo: 'erro' }])
    } catch {
      setMsgs([...nova, { role: 'assistant', content: MOTIVOS.ia_indisponivel, tipo: 'erro' }])
    } finally {
      setEnviando(false)
    }
  }

  async function adicionar(p, chave) {
    await onAddStep(p.titulo, p.minutos)
    setAdicionados([...adicionados, chave])
  }

  const bloqueado = status && !status.ok
  const semAcesso = status?.motivo === 'sem_acesso' || status?.motivo === 'nao_configurado'

  return (
    <section className="card soft">
      <div className="between">
        <h2>Conversar sobre carreira</h2>
        {status?.ok && <span className="tiny">{status.restam_dia} hoje</span>}
      </div>

      {!aberto ? (
        <>
          <span style={{ fontSize: 14, lineHeight: 1.5 }}>Uma assistente para pensar no que combina com você, ajeitar o currículo e transformar ideias em passos pequenos.</span>
          <span className="tiny">Ela cuida só de trabalho e rotina. Sobre remédios ou crise, o caminho é o psiquiatra e a aba Apoio. As conversas não ficam salvas.</span>
          {semAcesso
            ? <span className="tiny">{MOTIVOS[status.motivo]}</span>
            : <button className="btn" onClick={() => setAberto(true)} disabled={!status}>Começar conversa</button>}
        </>
      ) : (
        <>
          <span className="tiny">Ela cuida só de trabalho e rotina. Sobre remédios ou crise, o caminho é o psiquiatra e a aba <button className="link" style={{ minHeight: 0, padding: 0, fontSize: 13 }} onClick={() => go('apoio')}>Apoio</button>. As conversas não ficam salvas.</span>

          {msgs.length === 0 && (
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {['Não sei que trabalho combina comigo', 'Me ajuda a começar o currículo', 'Quais vagas de RH eu poderia procurar?'].map((s) => (
                <button key={s} className="chip" style={{ padding: '0 12px', background: '#fff' }} onClick={() => setTexto(s)}>{s}</button>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-live="polite">
            {msgs.map((m, i) => {
              if (m.role === 'user') {
                return <div key={i} className="bolha eu">{m.content}</div>
              }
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
                      {!goal && <span className="tiny">Defina a meta da semana acima para guardar estes passos.</span>}
                      {passos.map((p, j) => {
                        const chave = i + '-' + j
                        const feito = adicionados.includes(chave)
                        return (
                          <button key={chave} className="chip" style={{ padding: '6px 12px', textAlign: 'left', background: feito ? 'var(--lilac)' : '#fff' }}
                            disabled={!goal || feito} onClick={() => adicionar(p, chave)}>
                            {feito ? 'Adicionado: ' : '+ '}{p.titulo} ({p.minutos} min)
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

          {bloqueado
            ? <span className="tiny">{MOTIVOS[status.motivo] || MOTIVOS.limite_dia}</span>
            : (
              <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label><span className="sr">Sua mensagem</span>
                  <textarea className="input" maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva aqui" />
                </label>
                <div className="between">
                  <span className="tiny">{status?.ok ? `Restam ${status.restam_dia} mensagens hoje` : ''}</span>
                  <button className="btn sm" disabled={enviando || !texto.trim()}>Enviar</button>
                </div>
              </form>
            )}
        </>
      )}
    </section>
  )
}
