import { useEffect, useRef, useState } from 'react'
import { supabase, fotoUrl } from '../supabase.js'
import { LEMBRETES_PADRAO, baixarLembretes } from '../calendario.js'

// Reduz a foto para no máximo 480 px e JPEG, para caber no limite de 1 MB.
async function reduzir(arquivo) {
  const img = await createImageBitmap(arquivo)
  const lado = Math.min(480, Math.max(img.width, img.height))
  const escala = lado / Math.max(img.width, img.height)
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85))
}

const ERROS_SENHA = {
  same_password: 'A senha nova precisa ser diferente da atual.',
  weak_password: 'Essa senha é fraca demais. Use pelo menos 8 caracteres, misturando letras e números.',
  reauthentication_needed: 'Por segurança, saia e entre de novo na conta, e tente outra vez.',
}

function Interruptor({ ligado, onChange, rotulo }) {
  return (
    <button type="button" className={'toggle' + (ligado ? ' on' : '')} role="switch" aria-checked={ligado} aria-label={rotulo} onClick={() => onChange(!ligado)}>
      <span />
    </button>
  )
}

export default function Ajustes({ user, notify, go }) {
  const [nome, setNome] = useState('')
  const [foto, setFoto] = useState(null)
  const [fotoPath, setFotoPath] = useState(null)
  const [enviandoFoto, setEnviandoFoto] = useState(false)
  const [senha, setSenha] = useState({ atual: '', nova: '', confirma: '' })
  const [trocando, setTrocando] = useState(false)
  const [lemb, setLemb] = useState(LEMBRETES_PADRAO)
  const [celularHora, setCelularHora] = useState('23:00')
  const [semColunas, setSemColunas] = useState(false)
  const arquivo = useRef(null)

  useEffect(() => {
    supabase.from('settings').select('display_name,avatar_path,lembretes,phone_off_time').maybeSingle().then(async ({ data, error }) => {
      if (error) {
        setSemColunas(true)
        const r = await supabase.from('settings').select('display_name').maybeSingle()
        setNome(r.data?.display_name || ''); return
      }
      setNome(data?.display_name || '')
      setLemb({ ...LEMBRETES_PADRAO, ...(data?.lembretes || {}) })
      setCelularHora(data?.phone_off_time?.slice(0, 5) || '23:00')
      setFotoPath(data?.avatar_path || null)
      if (data?.avatar_path) setFoto(await fotoUrl(data.avatar_path))
    })
  }, [])

  async function salvar(patch) {
    const { error } = await supabase.from('settings').upsert({ user_id: user.id, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) notify('Não consegui salvar.')
    return !error
  }

  async function salvarNome(e) {
    e.preventDefault()
    if (await salvar({ display_name: nome.trim() || null })) notify('Nome salvo.')
  }

  async function escolherFoto(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setEnviandoFoto(true)
    try {
      const blob = await reduzir(f)
      const caminho = `${user.id}/foto-${Date.now()}.jpg`
      const { error } = await supabase.storage.from('avatars').upload(caminho, blob, { contentType: 'image/jpeg' })
      if (error) { notify('Não consegui enviar a foto.'); return }
      if (await salvar({ avatar_path: caminho })) {
        if (fotoPath) await supabase.storage.from('avatars').remove([fotoPath])
        setFotoPath(caminho); setFoto(await fotoUrl(caminho)); notify('Foto atualizada.')
      }
    } catch {
      notify('Não consegui abrir essa imagem. Tente outra.')
    } finally {
      setEnviandoFoto(false)
    }
  }

  async function tirarFoto() {
    if (!fotoPath || !confirm('Tirar a sua foto?')) return
    if (await salvar({ avatar_path: null })) {
      await supabase.storage.from('avatars').remove([fotoPath])
      setFotoPath(null); setFoto(null)
    }
  }

  async function trocarSenha(e) {
    e.preventDefault()
    if (senha.nova.length < 8) { notify('A senha nova precisa ter pelo menos 8 caracteres.'); return }
    if (senha.nova !== senha.confirma) { notify('A confirmação não é igual à senha nova.'); return }
    setTrocando(true)
    const conf = await supabase.auth.signInWithPassword({ email: user.email, password: senha.atual })
    if (conf.error) { setTrocando(false); notify('A senha atual não confere.'); return }
    const { error } = await supabase.auth.updateUser({ password: senha.nova })
    setTrocando(false)
    if (error) { notify(ERROS_SENHA[error.code] || 'Não consegui trocar a senha.'); return }
    setSenha({ atual: '', nova: '', confirma: '' })
    notify('Senha trocada.')
  }

  async function mudarLembrete(patch) {
    const novo = { ...lemb, ...patch }
    setLemb(novo)
    await salvar({ lembretes: novo })
  }

  async function baixar() {
    const n = await baixarLembretes()
    notify(n ? `Arquivo com ${n} ${n === 1 ? 'lembrete' : 'lembretes'} baixado. Abra para adicionar à agenda.` : 'Nenhum lembrete ligado.')
  }

  const inicial = (nome || user.email || '?').trim().charAt(0).toUpperCase()

  return (
    <>
      <div className="head">
        <button className="link" style={{ alignSelf: 'flex-start', minHeight: 32, padding: 0 }} onClick={() => go('hoje')}>voltar para Hoje</button>
        <h1>Ajustes</h1>
        <span className="sub">{user.email}</span>
      </div>

      {semColunas && <div className="alert">Foto e lembretes ainda não estão ligados no banco. O nome e a senha já funcionam.</div>}

      <section className="card" style={{ borderTop: 0 }}>
        <h2>Foto</h2>
        <div className="row" style={{ gap: 18 }}>
          <span className="avatar grande" aria-hidden="true">{foto ? <img src={foto} alt="" /> : inicial}</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
            <button className="btn sm" disabled={enviandoFoto || semColunas} onClick={() => arquivo.current?.click()}>{enviandoFoto ? 'Enviando…' : foto ? 'Trocar foto' : 'Escolher foto'}</button>
            {foto && <button className="link danger" onClick={tirarFoto}>Tirar foto</button>}
          </div>
          <input ref={arquivo} type="file" accept="image/*" style={{ display: 'none' }} onChange={escolherFoto} aria-label="Escolher foto" />
        </div>
        <span className="tiny">A foto fica guardada só para a sua conta.</span>
      </section>

      <form className="card" onSubmit={salvarNome}>
        <h2>Como quer ser chamada</h2>
        <label className="field">Nome ou apelido
          <input className="input" value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Raquel" />
        </label>
        <button className="btn sm" style={{ alignSelf: 'flex-start' }}>Salvar nome</button>
      </form>

      <section className="card">
        <h2>Lembretes no calendário</h2>
        <span className="small">Escolha o que quer lembrar. Depois baixe o arquivo e abra no celular para os lembretes entrarem na agenda.</span>
        <div className="between"><span>Remédios, no horário de cada um</span><Interruptor rotulo="Lembrete dos remédios" ligado={lemb.remedios} onChange={(v) => mudarLembrete({ remedios: v })} /></div>
        {lemb.remedios && (
          <label className="between tiny">Avisar
            <select className="input" style={{ width: 170 }} value={lemb.remedio_antes} onChange={(e) => mudarLembrete({ remedio_antes: Number(e.target.value) })}>
              <option value={0}>na hora</option><option value={10}>10 min antes</option><option value={30}>30 min antes</option>
            </select>
          </label>
        )}
        <div className="between"><span>Consultas (1 dia e 2 horas antes)</span><Interruptor rotulo="Lembrete das consultas" ligado={lemb.consultas} onChange={(v) => mudarLembrete({ consultas: v })} /></div>
        <div className="between"><span>Registrar o dia no Maré</span><Interruptor rotulo="Lembrete de registrar o dia" ligado={lemb.registro} onChange={(v) => mudarLembrete({ registro: v })} /></div>
        {lemb.registro && (
          <label className="between tiny">Horário
            <input className="input" type="time" style={{ width: 130 }} value={lemb.registro_hora} onChange={(e) => mudarLembrete({ registro_hora: e.target.value })} />
          </label>
        )}
        <div className="between"><span>Deixar o celular longe da cama ({celularHora})</span><Interruptor rotulo="Lembrete do celular longe da cama" ligado={lemb.celular} onChange={(v) => mudarLembrete({ celular: v })} /></div>
        <span className="tiny">O horário do celular se muda em Tempo de tela, na tela Hoje.</span>
        <button className="btn" onClick={baixar} disabled={semColunas}>Baixar lembretes para a agenda</button>
        <div className="box">
          <span className="tiny" style={{ color: 'var(--ink)', fontWeight: 600 }}>No Android</span>
          <span className="tiny">Abra o arquivo baixado e escolha o app de agenda (no Samsung, o Calendário). Se o Google Agenda não abrir o arquivo, importe pelo computador em calendar.google.com, em Configurações, Importar e exportar.</span>
          <span className="tiny">Ao desligar um lembrete ou mudar um horário, apague os lembretes antigos do Maré na agenda antes de importar o arquivo novo, para não ficar repetido.</span>
        </div>
      </section>

      <form className="card" onSubmit={trocarSenha}>
        <h2>Trocar senha</h2>
        <label className="field">Senha atual
          <input className="input" type="password" autoComplete="current-password" required value={senha.atual} onChange={(e) => setSenha({ ...senha, atual: e.target.value })} />
        </label>
        <label className="field">Senha nova (pelo menos 8 caracteres)
          <input className="input" type="password" autoComplete="new-password" required minLength={8} value={senha.nova} onChange={(e) => setSenha({ ...senha, nova: e.target.value })} />
        </label>
        <label className="field">Repita a senha nova
          <input className="input" type="password" autoComplete="new-password" required value={senha.confirma} onChange={(e) => setSenha({ ...senha, confirma: e.target.value })} />
        </label>
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} disabled={trocando}>{trocando ? 'Trocando…' : 'Trocar senha'}</button>
      </form>

      <section className="card">
        <button className="btn line" onClick={() => { if (confirm('Sair da conta neste aparelho?')) { supabase.auth.signOut(); location.hash = 'hoje' } }}>Sair da conta</button>
      </section>
    </>
  )
}
