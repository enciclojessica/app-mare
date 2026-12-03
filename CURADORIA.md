# Curadoria da seção "Novidades" do Maré

O Maré é um app de apoio ao tratamento de uma pessoa com transtorno bipolar. A seção
Novidades (aba Aprender) mostra notícias, vídeos, pesquisas e resumos. Tudo o que entra
lá passa por estas regras. Na dúvida, o item fica de fora.

## Onde fica o conteúdo

- Arquivo: `public/feed.json`. O app lê esse arquivo ao abrir a aba Aprender.
- Formato:

```json
{
  "atualizado": "AAAA-MM-DD",
  "itens": [
    {
      "id": "aaaa-mm-dd-slug-curto",
      "tipo": "noticia | video | pesquisa | resumo",
      "titulo": "Título em português, até 90 caracteres",
      "resumo": "2 a 4 frases em português simples, escritas por nós (nunca copiar o texto da fonte)",
      "fonte": "Nome da fonte (ex.: NIMH, Ministério da Saúde, revista científica)",
      "url": "https://link-direto-para-a-fonte",
      "data": "AAAA-MM-DD (data de publicação na fonte; pode faltar só em tipo resumo)",
      "adicionado": "AAAA-MM-DD"
    }
  ]
}
```

- Itens novos entram no começo da lista. Manter no máximo 40 itens; os mais antigos saem.
- Nunca repetir um `url` que já está na lista.

## Fontes aceitas

- Órgãos de saúde: Ministério da Saúde, Conitec, SUS, Fiocruz, NIMH, NHS, NICE, OMS/OPAS.
- Associações e sociedades: ABRATA, Associação Brasileira de Psiquiatria (ABP), ISBD,
  Royal College of Psychiatrists, International Bipolar Foundation, DBSA.
- Pesquisa: artigos em revistas revisadas por pares (PubMed, SciELO, Cochrane), de
  preferência revisões sistemáticas, meta-análises, ensaios clínicos e diretrizes.
- Notícias: veículos jornalísticos reconhecidos, só quando a notícia fala de um estudo ou
  de uma política pública verificável (e o resumo deve citar o estudo ou a política).
- Vídeos: canais oficiais de hospitais universitários, associações, órgãos de saúde ou
  profissionais de saúde identificados (nome e registro profissional visíveis).

## O que nunca entra

- Qualquer conteúdo sobre suicídio que descreva métodos, casos específicos ou notícias de
  morte. Conteúdo sobre prevenção pode entrar, sempre com o CVV (188) no resumo.
- Promessas de cura, tratamentos "naturais" que substituem remédio, conteúdo que incentive
  parar ou trocar medicação por conta própria.
- Fofoca ou especulação sobre celebridades e diagnósticos de famosos.
- Venda de produtos, cursos, suplementos ou terapias.
- Estudos em animais ou em fase muito inicial apresentados como novidade para pacientes.
- Conteúdo que use o diagnóstico como xingamento ou piada.
- Links que exigem login ou que estão atrás de paywall.

## Como escrever o resumo

- Português do Brasil, frases curtas, tom acolhedor e sem alarme.
- Dizer o que a fonte mostrou e o tamanho da evidência (ex.: "estudo com 120 pessoas",
  "revisão de 48 estudos", "estudo inicial, ainda precisa ser confirmado").
- Nunca transformar um achado de pesquisa em orientação de dose ou de remédio. Quando
  houver relação com remédio, terminar com: "Converse com seu psiquiatra antes de mudar
  qualquer coisa no tratamento."
- Não copiar frases da fonte: o resumo é sempre escrito com palavras próprias.

## Tipos

- `noticia`: novidade recente (últimos 60 dias).
- `video`: vídeo explicativo de até ~20 minutos, em português de preferência.
- `pesquisa`: um estudo ou revisão publicado (últimos 12 meses de preferência).
- `resumo`: explicação de um tema importante a partir de uma fonte confiável, mesmo que
  não seja recente (ex.: uma diretriz oficial).

## Fluxo semanal

1. Buscar e selecionar de 3 a 5 itens que passem por todas as regras.
2. Conferir cada link (abre? é a fonte certa? a data está correta?).
3. Abrir um pull request no repositório `enciclojessica/app-mare` alterando só
   `public/feed.json`, com a lista dos itens e o motivo de cada um na descrição.
4. Avisar a Jessica. Nada vai para o app sem a aprovação dela (o merge do pull request).
