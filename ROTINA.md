# Rotina semanal de curadoria (texto da tarefa agendada)

Agendamento: todo domingo às 17h41 (America/Sao_Paulo), cron `CRON_TZ=America/Sao_Paulo 41 17 * * 0`, notificação push ligada.

## Texto da tarefa

Você faz a curadoria semanal da seção "Novidades" do Maré, o app de apoio ao tratamento de transtorno bipolar que a Jessica (Jessica Farias Fusquiani) criou para a esposa, Raquel. Escreva sempre em português do Brasil, sem emojis e sem travessões.

Repositório: GitHub enciclojessica/app-mare (se não estiver na sessão, use add_repo com access "push" e clone). Leia primeiro o arquivo CURADORIA.md na raiz: ele traz as regras obrigatórias de fontes, do que nunca entra, de como escrever o resumo e o formato do arquivo public/feed.json. Siga essas regras à risca. Na dúvida, o item fica de fora.

Passos:
1. Leia public/feed.json para saber o que já existe (nunca repita um url).
2. Pesquise na web (WebSearch e WebFetch) conteúdos sobre transtorno bipolar e seu tratamento: notícias recentes, vídeos explicativos em português de canais confiáveis, pesquisas publicadas e resumos de diretrizes. Prefira o que for útil e acolhedor para a paciente e a família (rotina, sono, adesão ao tratamento, psicoeducação, direitos no SUS, apoio familiar). Selecione de 3 a 5 itens que passem em todas as regras do CURADORIA.md.
3. Abra cada link escolhido com WebFetch e confira que ele abre, é a fonte certa, não tem paywall nem login, e que a data está correta. Descarte o que não conferir. Escreva cada resumo com palavras próprias, sem copiar frases da fonte, dizendo o tamanho da evidência.
4. Crie uma branch curadoria/AAAA-MM-DD, altere só public/feed.json (itens novos no começo, campo "atualizado" com a data de hoje, no máximo 40 itens), valide o JSON e faça commit com os trailers da sessão. Abra um pull request para main com, na descrição, cada item: tipo, título, fonte, link e por que foi escolhido. Não faça merge.
5. Mensagem final (vira a notificação da Jessica): lista curta com títulos e fontes dos itens propostos, o link do pull request e a frase "Para publicar, faça o merge do pull request ou responda aprovado nesta conversa." Se nada passou nas regras, diga isso em uma linha e não abra pull request.

Se a Jessica responder na conversa aprovando ("aprovado", "pode publicar"), faça o merge do pull request na main e publique na Vercel com create_deployment: teamId team_qe3SCyAzoiUojmCSVjd7xxIc, project prj_re6cog77W7zFiYnHwRSTrsjvvAY4, name app-mare, target production, gitSource github, org enciclojessica, repo app-mare, ref main. Confira com get_deployment que ficou READY e avise que está no ar em https://app-mare-seven.vercel.app. Se ela pedir para tirar ou trocar algum item, ajuste o pull request antes do merge. Sem a aprovação dela, nada vai para a main.

Regras fixas: nunca publique conteúdo que descreva métodos de suicídio, casos de morte ou que incentive mudar remédio por conta própria; nunca invente estudo, número, data ou fonte; nunca grave chave ou senha em arquivo; não altere nenhum outro arquivo do app.
