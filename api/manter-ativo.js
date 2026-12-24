// Chamada uma vez por dia pelo agendamento da Vercel (ver vercel.json) para o
// projeto do Supabase (plano gratuito) não ser pausado por falta de uso.
// Faz uma consulta sem login: a RLS não libera nenhuma linha, então nada é lido.

export default async function handler(req, res) {
  const url = process.env.VITE_SUPABASE_URL
  const chave = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  let ok = false
  if (url && chave) {
    try {
      const r = await fetch(`${url}/rest/v1/settings?select=user_id&limit=1`, {
        headers: { apikey: chave },
      })
      ok = r.ok
    } catch {
      ok = false
    }
  }
  res.statusCode = ok ? 200 : 500
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify({ ok }))
}
