import { useState } from 'react'
import { supabase } from './supabase.js'

export default function Login() {
  const [mode, setMode] = useState('entrar')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    if (mode === 'entrar') {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pass })
      if (error) setMsg(error.message.includes('Invalid') ? 'E-mail ou senha incorretos.' : error.message)
    } else {
      const { data, error } = await supabase.auth.signUp({
        email, password: pass,
        options: { data: { display_name: name }, emailRedirectTo: location.origin },
      })
      if (error) setMsg(error.message.includes('Password') ? 'A senha precisa ter pelo menos 6 caracteres.' : error.message)
      else if (!data.session) setMsg('Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.')
      else if (name) await supabase.from('settings').upsert({ display_name: name })
    }
    setBusy(false)
  }

  return (
    <div className="app" style={{ paddingBottom: 24 }}>
      <div className="head" style={{ paddingTop: 56 }}>
        <h1 style={{ fontSize: 40 }}>Maré</h1>
        <span className="sub">Um lugar para cuidar da rotina, do tratamento e do rumo, no seu ritmo.</span>
      </div>
      <form className="card" onSubmit={submit}>
        <div className="grid2">
          <button type="button" className={'chip' + (mode === 'entrar' ? ' on' : '')} onClick={() => setMode('entrar')}>Entrar</button>
          <button type="button" className={'chip' + (mode === 'criar' ? ' on' : '')} onClick={() => setMode('criar')}>Criar conta</button>
        </div>
        {mode === 'criar' && (
          <label className="field">Como quer ser chamada
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
          </label>
        )}
        <label className="field">E-mail
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <label className="field">Senha
          <input className="input" type="password" required minLength={6} value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'} />
        </label>
        {msg && <span className="small" role="alert">{msg}</span>}
        <button className="btn" disabled={busy}>{busy ? 'Aguarde…' : mode === 'entrar' ? 'Entrar' : 'Criar conta'}</button>
      </form>
      <p className="small" style={{ margin: '8px 20px' }}>Seus registros ficam visíveis só para você. Nada é compartilhado sem você ligar o compartilhamento na aba Apoio.</p>
    </div>
  )
}
