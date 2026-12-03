import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { classificarRisco } from '../risco.js'

const PAGINA = 30
const COMECOS = ['Hoje eu senti…', 'Uma coisa boa de hoje foi…', 'O que está me pesando é…', 'Amanhã eu quero…']

function quando(iso) {
  const d = new Date(iso)
  return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ' · ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export default function Diario({ user, notify, go }) {
  const [texto, setTexto] = useState('')
  const [lista, setLista] = useState([])
  const [temMais, setTemMais] = useState(false)
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState(null)
  const [editando, setEditando] = useState(null)
  const [rascunho, setRascunho] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [cuidado, setCuidado] = useState(false)

  async function carregar(maisAntigas = false) {
    const ultima = maisAntigas && lista.length ? lista[lista.length - 1].created_at : null
    let q = supabase.from('diario').select('id,texto,created_at,updated_at').order('created_at', { ascending: false }).limit(PAGINA)
    if (ultima) q = q.lt('created_at', ultima)
    const { data, error } = await q
    if (error) { notify('Não consegui abrir o diário.'); return }
    setLista(maisAntigas ? [...lista, ...data] : data)
    setTemMais(data.length === PAGINA)
  }
  useEffect(() => { carregar() }, []) // eslint-disable-line

  async function guardar(e) {
    e.preventDefault()
    const t = texto.trim()
    if (!t || salvando) return
    setSalvando(true)
    const { error } = await supabase.from('diario').insert({ user_id: user.id, texto: t })
    setSalvando(false)
    if (error) { notify('Não consegui guardar. Seu texto continua aqui.'); return }
    setCuidado(classificarRisco(t) === 'crise')
    setTexto('')
    notify('Guardado no seu diário.')
    carregar()
  }

  async function salvarEdicao(item) {
    const t = rascunho.trim()
    if (!t) return
    const { error } = await supabase.from('diario').update({ texto: t, updated_at: new Date().toISOString() }).eq('id', item.id)
    if (error) { notify('Não consegui salvar.'); return }
    setLista(lista.map((x) => (x.id === item.id ? { ...x, texto: t } : x)))
    setEditando(null)
  }

  async function apagar(item) {
    if (!confirm('Apagar este texto do diário? Não dá para desfazer.')) return
    const { error } = await supabase.from('diario').delete().eq('id', item.id)
    if (error) { notify('Não consegui apagar.'); return }
    setLista(lista.filter((x) => x.id !== item.id))
  }

  const termo = busca.trim().toLowerCase()
  const mostradas = termo ? lista.filter((x) => x.texto.toLowerCase().includes(termo)) : lista

  return (
    <>
      <div className="head">
        <h1>Diário</h1>
        <span className="sub">Um lugar só seu para escrever o que quiser, do jeito que sair.</span>
      </div>

      <form className="card" onSubmit={guardar} style={{ borderTop: 0 }}>
        <label><span className="sr">Escrever no diário</span>
          <textarea className="input" style={{ minHeight: 160 }} maxLength={20000} value={texto}
            onChange={(e) => setTexto(e.target.value)} placeholder="Escreva aqui…" />
        </label>
        {!texto && (
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {COMECOS.map((c) => (
              <button type="button" key={c} className="chip" style={{ padding: '0 12px', fontWeight: 400 }} onClick={() => setTexto(c.replace('…', ' '))}>{c}</button>
            ))}
          </div>
        )}
        <button className="btn" disabled={salvando || !texto.trim()}>{salvando ? 'Guardando…' : 'Guardar'}</button>
        <span className="tiny">Só você vê. O diário não entra no resumo compartilhado e não é enviado ao assistente.</span>
      </form>

      {cuidado && (
        <div className="alert" role="status">
          Obrigada por escrever isso. Se estiver pesado demais agora, você não precisa passar por isso sozinha: o CVV atende 24 horas no <a href="tel:188">188</a>, e na aba <button className="link" style={{ minHeight: 0, padding: 0 }} onClick={() => go('apoio')}>Apoio</button> estão os seus contatos.
          <div><button className="link" onClick={() => setCuidado(false)}>Fechar</button></div>
        </div>
      )}

      <section className="card">
        <div className="between">
          <h2>O que já escrevi</h2>
          <span className="tiny">{lista.length}{temMais ? '+' : ''}</span>
        </div>
        {lista.length > 0 && (
          <label><span className="sr">Buscar no diário</span>
            <input className="input" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar uma palavra" />
          </label>
        )}
        {lista.length === 0 && <span className="small">Seus textos aparecem aqui, do mais novo para o mais antigo.</span>}
        {termo && mostradas.length === 0 && <span className="small">Nada encontrado nos textos carregados.</span>}

        {mostradas.map((item) => {
          const expandido = aberto === item.id
          return (
            <div key={item.id} style={{ borderTop: '1px solid var(--line)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="tiny">{quando(item.created_at)}</span>
              {editando === item.id ? (
                <>
                  <textarea className="input" style={{ minHeight: 140 }} maxLength={20000} value={rascunho} onChange={(e) => setRascunho(e.target.value)} aria-label="Editar texto" />
                  <div className="row">
                    <button className="btn sm" onClick={() => salvarEdicao(item)}>Salvar</button>
                    <button className="btn sm line" onClick={() => setEditando(null)}>Cancelar</button>
                  </div>
                </>
              ) : (
                <>
                  <button className="bare" style={{ textAlign: 'left', whiteSpace: 'pre-wrap', lineHeight: 1.55, cursor: 'pointer' }}
                    aria-expanded={expandido} onClick={() => setAberto(expandido ? null : item.id)}>
                    {expandido || item.texto.length <= 180 ? item.texto : item.texto.slice(0, 180).trimEnd() + '…'}
                  </button>
                  {expandido && (
                    <div className="row" style={{ gap: 18 }}>
                      <button className="link" onClick={() => { setEditando(item.id); setRascunho(item.texto) }}>Editar</button>
                      <button className="link danger" onClick={() => apagar(item)}>Apagar</button>
                    </div>
                  )}
                </>
              )}
            </div>
          )
        })}
        {temMais && !termo && <button className="btn line" onClick={() => carregar(true)}>Ver textos mais antigos</button>}
        {temMais && termo && <span className="tiny">A busca procura nos textos já carregados. Toque em "Ver textos mais antigos" sem busca para carregar mais.</span>}
      </section>
    </>
  )
}
