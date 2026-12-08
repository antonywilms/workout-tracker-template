# workout-tracker · template

App de acompanhamento de treino de musculação, peso, cardio e dieta. Roda no
celular, publicado como **artifact do Claude**, com banco de dados próprio.

> **Quer usar?** Mande o link deste repositório para o seu Claude e diga
> "quero esse app para mim". Ele lê o [`COMECE-AQUI.md`](COMECE-AQUI.md),
> pergunta sobre o seu treino e a sua dieta, adapta e publica. Você não
> precisa clonar nada nem saber programar.

## O que é

Um único `index.html` auto-contido: sem framework, sem dependências, sem
build. Desenhado para registrar um ciclo de treino com o **mínimo de fricção**
no celular — e para o Claude **ler esses dados direto do banco**, sem
exportação manual, e devolver análise.

Cinco abas: Treino, Peso, Cardio, Dieta e Dados.

- **Treino** — a sessão do dia, série por série, salvando sozinho enquanto
  você digita. Os valores da última sessão aparecem em cinza como referência,
  com um botão **usar** para repetir.
- **Peso** — pesagem diária contra a meta da semana, e uma aba Balança que lê
  o relatório de bioimpedância **por foto**.
- **Cardio** — sessões por modalidade, anel de progresso da semana e histórico
  do ciclo.
- **Dieta** — refeição por refeição, com janela de jejum opcional e duas
  versões de almoço, se você precisar.

## Por que artifact e não app de loja

Porque o Claude lê o banco. Você pergunta "como foi a semana?" e ele responde
com os seus números, sem você exportar nada. O preço é que **cada pessoa
precisa do próprio artifact**: o banco pertence ao artifact, e compartilhar um
significa compartilhar os dados.

## Adaptar

Tudo que é de uma pessoa está nas constantes do topo do `<script>`: o plano de
treino, as metas de peso, a dieta, as metas de cardio e os campos da balança.
Nada disso está escrito nas telas — há teste que cobra isso.

O passo a passo está no [`COMECE-AQUI.md`](COMECE-AQUI.md). Os campos
opcionais (jejum, segunda opção de almoço, semanas de manutenção) se tiram
apagando o campo: o app trata a ausência.

## Rodar e testar

```bash
npm test              # suíte completa
npm run test:watch    # re-roda ao salvar
```

Node 18 ou mais novo, usando `node:test` e `node:vm`, ambos nativos. Não há
`node_modules` e não deve haver.

A suíte roda contra o `index.html` de verdade — o mesmo arquivo que é
publicado. Ela cobre as funções puras, a integridade do plano que você
escreveu e a renderização de todas as telas, e **falha quando o plano e a tela
discordam**. É ela que torna seguro adaptar o app sem ler o código inteiro.

Para abrir localmente, basta abrir o `index.html` no navegador: sem o runtime
do Claude, o app cai no `localStorage` e tudo funciona, só não sincroniza.

## Documentação

| Arquivo | O quê |
|---|---|
| [`COMECE-AQUI.md`](COMECE-AQUI.md) | O roteiro de adaptação e publicação |
| [`CLAUDE.md`](CLAUDE.md) | Regras de ouro e armadilhas, para mexer no código |
| [`docs/arquitetura.md`](docs/arquitetura.md) | Como o app é por dentro |
| [`docs/dados.md`](docs/dados.md) | Esquema das coleções do banco |

## Origem

Template gerado a partir de um repositório privado, onde o app é usado de
verdade. O plano que vem aqui é um **exemplo** completo, não o de ninguém:
troque por inteiro.
