# CLAUDE.md

Instruções para o Claude trabalhar neste repositório.

**Se o objetivo é só adaptar o plano e publicar, leia o
[`COMECE-AQUI.md`](COMECE-AQUI.md) — este arquivo é para mexer no código.**

## O que é

App de acompanhamento de treino, peso, cardio e dieta, publicado como artifact
do Claude com banco próprio. Um `index.html` auto-contido roda no celular, e o
Claude lê os dados direto do banco para gerar análise.

Este é o **template**. O plano que está nas constantes é um exemplo.

## Regras de ouro

1. **`index.html` é a única fonte da verdade.** Markup, CSS e JavaScript, tudo
   nele. Não quebre em vários arquivos: o artifact é uma página só, e os testes
   rodam contra esse arquivo.
2. **Rode `npm test` antes de publicar.** Sempre. A suíte é rápida e cobre a
   lógica pura, a integridade do plano e a renderização de todas as telas.
3. **Nunca adicione código de teste ao `index.html`.** O harness injeta o que
   precisa em tempo de teste.
4. **Nenhuma dependência externa.** Há teste que falha se aparecer
   `<script src>`, `<link rel=stylesheet>` ou qualquer URL remota — inclusive
   um `xmlns` dentro de data-URI de SVG.

## Modelo de dados

Cinco coleções, com id de documento determinístico:

| Coleção | Id | Comportamento |
|---|---|---|
| `treinos` | `2026-11-30_A` | Salvar de novo no dia sobrescreve |
| `peso` | `2026-11-30` | Um registro por dia |
| `cardio` | `2026-11-30_Bike_m4x2` | Sufixo aleatório: várias por dia |
| `dieta` | `2026-11-30` | Um documento por dia |
| `bio` | `2026-11-30` | Bioimpedância, uma por dia |

Esquema completo em [`docs/dados.md`](docs/dados.md). Toda escrita vai para o
banco **e** para o `localStorage`; a leitura cai para o espelho local se o
banco não responder.

## Arquitetura em um minuto

```
estado → render() → view<N>() monta uma string → innerHTML → religa handlers
```

Sem virtual DOM: reconstrução total a cada interação. Em telas de até ~40
inputs isso é imperceptível no celular e elimina a classe inteira de bugs de
estado dessincronizado. Detalhes em [`docs/arquitetura.md`](docs/arquitetura.md).

**Exceção deliberada:** campos de texto livre e o autosave usam
`addEventListener` *sem* chamar `render()` — re-renderizar a cada tecla faria o
input perder o foco e o teclado fechar no celular.

## Editar com segurança

**Padrões a seguir:**

- Todo valor vindo do banco ou do usuário passa por `esc()` antes de entrar
  numa template string. Dado persistido é entrada não confiável.
- Campo novo em documento existente: **adicione, não renomeie**, e teste com
  `if (doc.campoNovo)`. Documento antigo tem que continuar válido.
- Lógica que vale a pena testar vira função pura, fora do handler de DOM. O
  handler fica um adaptador fino: lê o DOM, chama a função, escreve de volta.
- `claude.use("db")` pode devolver `null`. Renderize primeiro sem banco e
  religue quando a promise resolver. Nunca trave esperando.

**Armadilhas** — cada uma custou um bug de verdade:

- **Nada de `confirm()`, `alert()` ou `prompt()`.** O artifact roda num iframe
  com sandbox **sem `allow-modals`**: os três são bloqueados e devolvem
  `false`/`null` **sem lançar erro e sem avisar**. Isso já transformou três
  funções em no-op silencioso. Use `pergunta()` para sim/não e `pedeDados()`
  para formulário; as duas devolvem promise, então o handler precisa ser
  `async`. Há teste de arquivo que falha se algum deles reaparecer.
- **O harness tem que mentir igual ao ambiente real.** Ele devolvia `true` no
  `confirm()`, o oposto do sandbox, e por isso a suíte passava com um botão
  quebrado. Fixture otimista esconde bug.
- **Botão de view se testa clicando, não chamando a função pura.** Use
  `app.clicaNa(seletor)` e responda o diálogo com `app.responde(bool)`.
- **`font-size` menor que 16px em `input`** faz o Safari dar zoom ao focar.
- **`env(safe-area-inset-bottom)` vem `0`** em vários contextos: use
  `max(14px, env(...))`.
- **Nada de `position:fixed` na navbar.** O layout é uma coluna flex da altura
  do container, com o miolo rolando. Com `fixed` a barra escapa da tela quando
  a barra do navegador recolhe no iOS.
- **A altura do corpo é `100%` no CSS, não `dvh`.** O app roda dentro de um
  iframe, e `100%` segue a caixa que o hospedeiro deu. Quem troca para `dvh` é
  o JS, e **só quando `window.self === window.top`**.
- **O miolo precisa de `min-height:0`** e o `html` precisa de
  `overflow:hidden` junto com o `body` — sem isso a navbar sai da tela em
  algumas abas e fica em outras.
- **Todo `backdrop-filter` precisa do par `-webkit-`**, senão não desfoca no
  iPhone. E o desfoque fica só nas superfícies fixas: desfocar 40 cards a cada
  quadro de rolagem engasga no celular.
- **Token novo de cor entra nos dois temas.** `var()` sem valor derruba a
  declaração inteira. Há teste comparando os conjuntos.
- **Ícone é SVG de contorno, não emoji.** Emoji vem desenhado diferente em cada
  sistema. Ao desenhar um caminho novo, **renderize e olhe** antes de publicar.
- **O id do documento é a data, então data errada sobrescreve registro.** Não é
  um campo errado a mais: é gravar em cima de outro dia. Vale para qualquer
  coleção nova com id derivado de data.
- **O webview é suspenso, não desmontado.** Ele volta dias depois com o estado
  em memória de quando foi deixado. `viraDia()` compara a data ao voltar para a
  frente e, se mudou, zera a navegação e os caches. Estado novo de navegação
  entra nela **e** em `limpaNavegacao()`.
- **Texto do plano não se escreve na view.** Nome do ciclo, rótulos, metas,
  totais: tudo sai de constante ou é calculado. Há teste que conta as
  ocorrências — cada texto desses pode aparecer **uma vez** no arquivo, dentro
  da constante.
- **Campo opcional do plano precisa de guarda e de teste com ele ausente.**
  Sem guarda, quem não faz jejum vê "Janela undefined". Mutação em guarda de
  campo ausente escapa de qualquer teste que use o plano cheio: use
  `carregaApp({trocaPlano})`.

## Testes

A suíte roda contra o `index.html` real, não contra uma cópia —
`tests/harness.mjs` lê o arquivo, extrai o `<script>` e avalia num `vm.Context`
com um DOM mínimo. Não existe divergência possível entre o que é testado e o
que é publicado.

```bash
npm test
```

**Rode sempre por `npm test`, não `node --test` direto.** O script fixa
`TZ=America/Sao_Paulo` e o harness congela o relógio: os dois juntos tornam a
suíte determinística. Sem eles ela passa numa máquina e quebra na CI em UTC.
Se você mudar o fuso, mude nos dois lugares (`package.json` e
`scripts/codex/config.json`).

Recursos do harness que valem conhecer:

| Chamada | Para quê |
|---|---|
| `carregaApp({agora})` | Roda o app com outra data |
| `carregaApp({trocaPlano:[[de,para]]})` | Roda com um plano **diferente** do publicado |
| `carregaApp({dadosDb})` | Semeia o banco e o espelho local |
| `app.inputs(sel)[0].digita(v)` | Digita de verdade e dispara o evento |
| `app.clicaNa(sel)` / `app.responde(bool)` | Clica num botão e responde o diálogo |
| `app.viajaPara(iso)` / `app.retoma()` | Atravessa a meia-noite e volta ao app |
| `app.gravado("treinos")` | Confere o que foi para o banco |
| `puro(v)` | Normaliza estrutura vinda do `vm.Context` antes de comparar |

### O portão de mutação

A suíte foi validada por mutação: bugs introduzidos de propósito, para ver se
algum teste pega. É a disciplina central deste repositório.

```bash
npm run mutacao -- --scope branch --tests tests/<arquivo> --also tests/harness.mjs
```

Ele cria uma worktree descartável no commit base, copia só os arquivos de teste
que você nomear, roda ali e apaga a worktree. **Teste que passa sem a correção
é um achado.** Saída: `0` todos falharam (bom), `1` algum passou (teste fraco),
`3` inconclusivo.

Quando o teste usa o harness, **não esqueça o `--also tests/harness.mjs`**: sem
ele a worktree fica com o harness antigo e o resultado vem inconclusivo.

Os padrões que as rodadas ensinaram, e que valem para qualquer teste novo aqui:

- **Se uma mutação passa, o teste está no nível errado.**
- **Asserção negativa não prova que a coisa certa aconteceu** — conte
  elementos em vez de afirmar que um texto não aparece.
- **Asserção de ordem sem afirmar presença passa quando a coisa sumiu**:
  `indexOf` devolve `-1`, que é menor que tudo.
- **Fixture que não reproduz o estado real esconde o bug.**
- **Fixture com um elemento só não distingue "o primeiro" de "todos".**
- **Classe de markup sem regra no CSS é mudança que não acontece** — o teste
  precisa olhar o CSS também.
- **Teste que depende do relógio ou do fuso da máquina não é teste, é sorte.**

## Publicar

A capability `db` só pode ser declarada **depois** da primeira publicação:

1. Publique o `index.html` como artifact novo. O aviso de que a página usa
   `claude.use("db")` sem declarar é esperado.
2. `declare_capabilities(slug, base_version, capabilities = {"db": {}, "user": {}})`
3. Republicações seguintes só precisam de `publish_files` com o `base_version`
   da versão viva.

**Depois de republicar, explique como carregar a versão nova no celular:** o
iOS não tem recarga forçada e fechar o app do Claude não resolve, porque ele só
suspende a página. O que funciona é tocar nas setas no canto superior direito
da janela do artifact, ir ao chat e voltar — isso desmonta e recria a página. O
`localStorage` sobrevive; o estado em memória não.

**O banco pertence ao artifact.** Cada pessoa precisa do seu próprio artifact,
publicado na própria conta. Compartilhar um artifact é compartilhar o banco: os
ids são determinísticos por data e os dados de duas pessoas colidiriam.

## Limitações conhecidas

Documentadas de propósito. Para um app de uma pessoa são aceitáveis.

1. **Último a escrever vence.** Sem resolução de conflito.
2. **Reenvio é oportunista.** Escrita que falhou fica no `localStorage` e é
   reenviada na próxima leitura daquela coleção. Não há fila persistente.
3. **O reenvio pode ressuscitar um registro apagado em outro aparelho.**
4. **`INICIO` é fixo no código.** Mudar de ciclo exige editar e republicar.
5. **Single-tenant por design.** Um artifact por pessoa.
6. **Re-render perde a posição de scroll** em algumas transições.
