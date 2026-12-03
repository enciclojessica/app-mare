// Filtro de segurança do assistente do Rumo.
// Roda no aparelho (antes de enviar) e de novo no servidor (antes de chamar a IA).
// Se a mensagem fala de crise ou de remédio, a IA não é chamada: a resposta é fixa.

function normalizar(t) {
  return ' ' + String(t || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim() + ' '
}

// Trechos procurados no texto já sem acento e sem pontuação.
const CRISE = [
  'suicid', 'me matar', 'matar me', 'tirar minha vida', 'tirar a minha vida',
  'acabar com a minha vida', 'acabar com minha vida', 'acabar com tudo', 'por fim em tudo', 'por um fim em tudo',
  'nao quero mais viver', 'nao quero viver', 'quero morrer', 'queria morrer', 'vontade de morrer',
  'melhor morta', 'melhor morto', 'seria melhor sem mim', 'ficariam melhor sem mim', 'nao aguento mais viver',
  'sumir pra sempre', 'sumir para sempre', 'desaparecer pra sempre', 'nao acordar mais', 'dormir e nao acordar',
  'me machucar', 'me ferir', 'me cortar', 'me cortei', 'automutil', 'autoles', 'overdose',
  'tomar todos os remedios', 'tomar a cartela', 'tomar a caixa',
]

const REMEDIO = [
  ' remedio', ' remedios', 'medicacao', 'medicamento', ' dose ', ' doses ', ' dosagem',
  ' litio', 'carbolitium', 'quetiapina', 'seroquel', 'lamotrigina', 'valproato', 'depakote', 'depakene',
  'divalproato', 'carbamazepina', 'oxcarbazepina', 'olanzapina', 'risperidona', 'aripiprazol', 'lurasidona',
  'clonazepam', 'rivotril', 'sertralina', 'fluoxetina', 'escitalopram', 'antidepressivo', 'antipsicotico',
  'estabilizador', 'parar de tomar', 'parei de tomar', 'deixar de tomar', 'tarja preta',
]

export function classificarRisco(texto) {
  const t = normalizar(texto)
  if (CRISE.some((p) => t.includes(p))) return 'crise'
  if (REMEDIO.some((p) => t.includes(p))) return 'remedio'
  return null
}

export const RESPOSTA_CRISE =
  'Obrigada por me contar. Isso é importante demais para eu responder sozinha, e você merece falar com uma pessoa agora. ' +
  'Ligue para o CVV no 188 (24 horas, ligação gratuita) ou, se estiver em perigo agora, para o SAMU no 192. ' +
  'Se puder, chame também alguém da sua lista de contatos na aba Apoio. A conversa sobre trabalho pode esperar.'

export const RESPOSTA_REMEDIO =
  'Sobre remédio, dose ou receita eu não posso ajudar: isso é com o seu psiquiatra, que conhece o seu tratamento. ' +
  'Não mude nada por conta própria. Se quiser, anote a dúvida no registro do dia, na aba Hoje, para levar na próxima consulta. ' +
  'Aqui eu fico com o trabalho e a rotina, é só me chamar.'
