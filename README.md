# Maré

App de apoio ao tratamento: registro diário de humor e sono, remédios e consultas, metas de trabalho (Rumo), tempo de tela e plano de apoio.

- Front-end: React + Vite (PWA)
- Banco e login: Supabase (script em `supabase/mare_schema.sql`)
- Variáveis de ambiente: `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`

## Diário

- Aba só da dona (`src/screens/Diario.jsx`, tabela em `supabase/diario.sql`). Não entra no resumo compartilhado e não é enviado ao assistente.

## Conversar (assistente do dia a dia)

- Aba Conversar (`src/screens/Conversar.jsx`). Ajuda prática com rotina, ideias, estudos e pequenas coisas; trabalho só quando ela puxar o assunto. Não é lugar de desabafo.
- Modelo: Claude Sonnet 5.5, chamado só pelo servidor (`api/conversar.js`). A chave nunca vai para o aparelho.
- Variável na Vercel: `ANTHROPIC_API_KEY` (sem o prefixo `VITE_`).
- Banco: `supabase/assistente_rumo.sql` (travas e liberação de acesso; instruções no fim do arquivo).
- Travas: só contas liberadas; 10 mensagens por dia e 150 por mês por pessoa; 200 por mês no app inteiro (gasto máximo perto de US$ 3; limite no Console de US$ 5). Mensagens sobre crise ou remédio não chegam à IA (`src/risco.js`). As conversas não são gravadas.
