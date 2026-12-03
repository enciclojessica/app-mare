# Maré

App de apoio ao tratamento: registro diário de humor e sono, remédios e consultas, metas de trabalho (Rumo), tempo de tela e plano de apoio.

- Front-end: React + Vite (PWA)
- Banco e login: Supabase (script em `supabase/mare_schema.sql`)
- Variáveis de ambiente: `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`

## Assistente de carreira (tela Rumo)

- Modelo: Claude Sonnet 5.5, chamado só pelo servidor (`api/rumo.js`). A chave nunca vai para o aparelho.
- Variável na Vercel: `ANTHROPIC_API_KEY` (sem o prefixo `VITE_`).
- Banco: rodar `supabase/assistente_rumo.sql` uma vez e liberar o acesso de quem vai usar (instruções no fim do arquivo).
- Travas: só contas liberadas; 10 mensagens por dia e 150 por mês por pessoa; 200 por mês no app inteiro (gasto máximo perto de US$ 3; limite no Console de US$ 5). Mensagens sobre crise ou remédio não chegam à IA (`src/risco.js`). As conversas não são gravadas.
