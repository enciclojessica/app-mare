import { useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase.js'
import Login from './Login.jsx'
import Hoje from './screens/Hoje.jsx'
import Remedios from './screens/Remedios.jsx'
import Rumo from './screens/Rumo.jsx'
import Telas from './screens/Telas.jsx'
import Apoio from './screens/Apoio.jsx'
import Relatorio from './screens/Relatorio.jsx'
import Aprender from './screens/Aprender.jsx'
import Diario from './screens/Diario.jsx'
import Conversar from './screens/Conversar.jsx'
import Ajustes from './screens/Ajustes.jsx'

const TABS = [
  ['hoje', 'Hoje'],
  ['diario', 'Diário'],
  ['remedios', 'Remédios'],
  ['rumo', 'Rumo'],
  ['conversar', 'Conversar'],
  ['apoio', 'Apoio'],
  ['aprender', 'Aprender'],
]

export default function App() {
  const [session, setSession] = useState(undefined)
  const [hash, setHash] = useState(() => location.hash)
  const tab = hash.replace('#', '').split('?')[0] || 'hoje'
  const [toast, setToast] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const onHash = () => setHash(location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const notify = useCallback((msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2600)
  }, [])

  const go = (t) => {
    location.hash = t
    window.scrollTo(0, 0)
  }

  if (session === undefined) return <div className="app"><div className="head"><span className="sub">Carregando…</span></div></div>
  if (!session) return <Login />

  const user = session.user
  const props = { user, notify, go }

  if (tab === 'relatorio') return <Relatorio {...props} />

  return (
    <div className="app">
      {tab === 'hoje' && <Hoje {...props} />}
      {tab === 'remedios' && <Remedios {...props} />}
      {tab === 'rumo' && <Rumo {...props} />}
      {tab === 'diario' && <Diario {...props} />}
      {tab === 'telas' && <Telas {...props} />}
      {tab === 'conversar' && <Conversar {...props} />}
      {tab === 'ajustes' && <Ajustes {...props} />}
      {tab === 'apoio' && <Apoio {...props} />}
      {tab === 'aprender' && <Aprender key={hash} {...props} />}
      <nav className="nav" aria-label="Seções">
        <div>
          {TABS.map(([id, label]) => (
            <button key={id} className={tab === id || (id === 'hoje' && (tab === 'telas' || tab === 'ajustes')) ? 'on' : ''} onClick={() => go(id)} aria-current={tab === id ? 'page' : undefined}>
              <i />{label}
            </button>
          ))}
        </div>
      </nav>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
