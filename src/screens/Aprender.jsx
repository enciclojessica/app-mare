import { useEffect, useState } from 'react'
import { LICOES } from '../content.js'

function readSet() {
  try { return new Set(JSON.parse(localStorage.getItem('mare-lidas') || '[]')) } catch { return new Set() }
}
function saveSet(s) {
  try { localStorage.setItem('mare-lidas', JSON.stringify([...s])) } catch { /* sem armazenamento */ }
}

const TIPOS = {
  noticia: { label: 'notícia', bg: '#FFE0D2', ink: '#8E3A22', acao: 'ler a notícia' },
  video: { label: 'vídeo', bg: '#E4E9FB', ink: '#253577', acao: 'assistir' },
  pesquisa: { label: 'pesquisa', bg: '#E8E0FA', ink: '#46307A', acao: 'ver o estudo' },
  resumo: { label: 'resumo', bg: '#DDEFE7', ink: '#215440', acao: 'abrir a fonte' },
}

export default function Aprender({ go }) {
  const initial = (() => {
    const m = location.hash.match(/licao=([\w-]+)/)
    return m ? m[1] : null
  })()
  const [open, setOpen] = useState(initial)
  const [lidas, setLidas] = useState(readSet)
  const [feed, setFeed] = useState(null)

  useEffect(() => {
    fetch('/feed.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setFeed(d?.itens || []))
      .catch(() => setFeed([]))
  }, [])

  function abrir(id) {
    setOpen(id)
    window.scrollTo(0, 0)
  }
  function marcarLida(id) {
    const s = new Set(lidas); s.add(id); setLidas(s); saveSet(s)
    setOpen(null)
    window.scrollTo(0, 0)
  }

  const licao = LICOES.find((l) => l.id === open)

  if (licao) {
    const idx = LICOES.indexOf(licao)
    const prox = LICOES[idx + 1]
    return (
      <>
        <div className="head">
          <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => { setOpen(null); if (location.hash.includes('licao=')) go('aprender') }}>← todas as leituras</button>
          <span className="row tiny"><span className="dot" style={{ background: licao.cor }} />leitura de {licao.tempo}</span>
          <h1>{licao.titulo}</h1>
        </div>
        <article style={{ margin: '4px 24px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {licao.texto.map((p, i) => <p key={i} style={{ margin: 0, fontSize: 17, lineHeight: 1.6 }}>{p}</p>)}
        </article>
        <section className="card soft" style={{ marginTop: 22 }}>
          <span style={{ fontSize: 13, color: 'var(--coral-ink)', fontWeight: 500 }}>Na prática</span>
          <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {licao.pratica.map((p, i) => <li key={i} style={{ fontSize: 15, lineHeight: 1.5 }}>{p}</li>)}
          </ul>
        </section>
        <section className="card" style={{ marginTop: 8 }}>
          <span className="tiny" style={{ fontWeight: 500 }}>Fontes</span>
          {licao.fontes.map((f, i) => <span key={i} className="tiny" style={{ lineHeight: 1.5 }}>{f}</span>)}
          <span className="tiny" style={{ lineHeight: 1.5 }}>Este texto é informativo e não substitui a orientação do seu psiquiatra ou da sua terapeuta.</span>
        </section>
        <div className="row" style={{ margin: '8px 24px', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => marcarLida(licao.id)}>Li, obrigada</button>
          {prox && <button className="btn ghost" onClick={() => { marcarLida(licao.id); abrir(prox.id) }}>Próxima: {prox.titulo.split(':')[0]}</button>}
        </div>
      </>
    )
  }

  const total = LICOES.length
  const feitas = LICOES.filter((l) => lidas.has(l.id)).length

  return (
    <>
      <div className="head">
        <h1>Aprender</h1>
        <span className="sub">Textos curtos sobre o transtorno e o tratamento, para ler no seu tempo.</span>
        <span className="tiny">{feitas} de {total} lidas</span>
      </div>
      <div className="list" style={{ marginTop: 8 }}>
        {LICOES.map((l) => (
          <button key={l.id} className="li" style={{ minHeight: 68 }} onClick={() => abrir(l.id)}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="dot" style={{ background: l.cor, width: 12, height: 12, borderRadius: 6 }} />
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 16 }}>{l.titulo}</span>
                <span className="tiny">{l.tempo} de leitura</span>
              </span>
            </span>
            <span className={'tag' + (lidas.has(l.id) ? ' on' : '')}>{lidas.has(l.id) ? 'lida ✓' : 'ler'}</span>
          </button>
        ))}
      </div>
      <section className="card" style={{ marginTop: 26 }}>
        <h2>Novidades</h2>
        <span className="small">Notícias, vídeos, pesquisas e resumos escolhidos toda semana, só de fontes confiáveis.</span>
        {feed === null && <span className="tiny">Carregando…</span>}
        {feed && feed.length === 0 && <span className="tiny">Nada novo por aqui ainda.</span>}
        {feed && feed.map((it) => {
          const t = TIPOS[it.tipo] || TIPOS.resumo
          return (
            <article key={it.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
              <span className="row tiny"><span className="tag" style={{ background: t.bg, color: t.ink, minHeight: 26 }}>{t.label}</span>{it.fonte}{it.data ? ' · ' + new Date(it.data + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }) : ''}</span>
              <span style={{ fontSize: 17, lineHeight: 1.35 }}>{it.titulo}</span>
              <span style={{ fontSize: 15, lineHeight: 1.55, color: 'var(--muted)' }}>{it.resumo}</span>
              <a className="link" style={{ alignSelf: 'flex-start' }} href={it.url} target="_blank" rel="noopener noreferrer">{t.acao} ↗</a>
            </article>
          )
        })}
      </section>
      <p className="small" style={{ margin: '18px 24px' }}>Os textos se baseiam em fontes de saúde e estudos científicos, indicados no fim de cada leitura. Eles ajudam a entender, mas quem orienta o seu tratamento é a sua equipe de saúde.</p>
    </>
  )
}
