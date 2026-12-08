# Arquitetura

## Por que sem framework

Um app de 5 telas e um formulário. React com build passaria de 150 KB antes da
primeira linha de lógica; o app inteiro tem 45 KB.

Os ganhos concretos:

- **Carregamento.** Arquivo único, abre instantâneo no 4G da academia.
- **Deploy.** Publicar é enviar um arquivo. Sem pipeline, sem invalidação de
  cache, sem versão de Node travada.
- **Manutenção.** Daqui a seis meses, nenhuma dependência desatualizada nem
  breaking change de framework no caminho de um ajuste de uma linha.

O custo é escrever à mão o que um framework daria de graça: reconciliação de
DOM e religação de handlers. Em telas curtas, o custo é menor que o benefício.

## Ciclo de renderização

```
estado → render() → view<N>() → innerHTML → religa handlers
```

Estado em variáveis de módulo: `aba`, `treinoAberto`, `histFiltro`, `histDoc`,
`dietaSub`, `dietaHoje`.

`render()` é o único ponto de entrada. Ele decide a view pelo estado e chama a
função correspondente, que monta uma string e a joga em `view.innerHTML`.
Reconstrução total, sem diff.

Isso elimina toda a classe de bug em que a tela e o estado discordam, ao custo
de perder foco e posição de scroll. Nas telas curtas do app, aceitável — com
uma exceção.

### A exceção: campos de texto

Campos de texto livre (observação da refeição, observação do treino) usam
`addEventListener("input")` **sem** chamar `render()`. Se re-renderizassem a
cada tecla, o input seria destruído e recriado: o foco se perderia e o teclado
do celular fecharia a cada letra.

Eles escrevem direto no objeto de estado e disparam o auto-save com debounce.

## Classes CSS como máquina de estados

`herdado` e `auto` nos inputs de treino **não são decoração**. São o estado da
propagação:

| Classe    | Significado                                              |
|-----------|-----------------------------------------------------------|
| `herdado` | Veio da sessão anterior, o usuário ainda não conferiu     |
| `auto`    | Foi propagado da série 1 desta sessão                     |
| nenhuma   | O usuário digitou aqui                                    |

A regra: um campo segue a série 1 enquanto estiver **vazio**, **herdado** ou
**auto**. Assim que o usuário digita nele, as duas classes saem e ele para de
seguir para sempre — é isso que preserva um treino 12 / 10 / 8.

```js
function segueSerie1(d) { return !d.v || !!d.herdado || !!d.auto }
function propagar(valor, destinos) {
  return destinos.map(d => segueSerie1(d)
    ? { v: valor, herdado: false, auto: true }
    : { v: d.v, herdado: !!d.herdado, auto: !!d.auto })
}
```

### O bug que originou isso

A primeira versão só propagava para campo **vazio**:

```js
if (!o.value) { o.value = inp.value }   // errado
```

Digitar "10" na série 1 disparava dois eventos `input`. No primeiro, "1"
chegava às séries de baixo. No segundo, elas já não estavam vazias — e
travavam em "1".

A correção foi tratar como máquina de estados em vez de teste de vazio. A
lógica virou função pura, fora do handler, justamente para ser testável:
`logica.test.mjs` reproduz o cenário dígito a dígito.

O handler de DOM virou um adaptador fino — lê o DOM, chama a função pura,
escreve o resultado de volta:

```js
const novo = propagar(inp.value, alvos.map(o => ({
  v: o.value,
  herdado: o.classList.contains("herdado"),
  auto: o.classList.contains("auto"),
})));
alvos.forEach((o, k) => {
  o.value = novo[k].v;
  o.classList.toggle("herdado", novo[k].herdado);
  o.classList.toggle("auto", novo[k].auto);
});
```

## A tira da semana

As quatro abas pediam a mesma coisa: ver o que foi feito em cada dia e navegar
entre semanas. Em vez de quatro implementações, uma peça parametrizada.

```
seletorSemana(sem)          → ‹ Semana 3 · 14/12 a 20/12 · Déficit ›
tiraSemana(sem, cels)       → S T Q Q S S D com uma célula por dia
wireSemana()                → liga as setas
```

`cels` é um mapa `{data: {txt, sub, cor, click}}`. Cada aba preenche do seu
jeito e a tira não sabe de treino, dieta nem cardio:

| Aba | `txt` | `cor` | `click` |
|---|---|---|---|
| Treino | letra do treino, ou 🚴 | laranja, ou a cor do cardio | abre a sessão |
| Peso | o peso do dia | laranja | — |
| Cardio | minutos somados | cor do tipo | — |
| Dieta | `3/4` conformes | verde / âmbar / vermelho | abre o dia |

`semanaVista` é um estado só, compartilhado pelas abas. Navegar para a semana 3
em Treino e trocar para Dieta mantém a semana 3 — é "a semana que estou
olhando", não um estado por tela.

O cálculo de datas é pura aritmética sobre `INICIO`, que **precisa ser uma
segunda-feira** para a tira S-T-Q-Q-S-S-D fechar. Há teste para isso.

## Persistência

Duas camadas, sempre as duas:

```js
async function salvar(col, id, obj) {
  lsSet(col, id, obj);                        // localStorage, síncrono
  if (DB) try { await DB.doc(`${col}/${id}`).set(obj) } catch (e) {}
}
```

A leitura tenta o banco e cai para o espelho local se vier vazio. Se o Wi-Fi da
academia cair no meio do treino, o registro continua.

### Defesas

- `claude.use("db")` pode devolver `null` — deslogado, não concedido, ou falha
  de carregamento, indistinguíveis por design. O app renderiza **primeiro** sem
  banco e religa quando a promise resolve. Nunca trava esperando.
- `norm()` aceita três formatos de retorno de `.get()`: array puro, `{docs:[]}`
  e documentos com `.data()` como função. Não havia garantia do shape exato.
- Cache em memória por coleção, invalidado explicitamente após escrita.
- Todo valor vindo do banco passa por `esc()` antes de entrar no HTML.

### Auto-save com debounce

A aba Dieta não tem botão de salvar. Cada mudança agenda uma escrita 700 ms
depois, cancelando a anterior. Digitar uma observação de 30 caracteres gera uma
escrita, não trinta.

## Decisões de mobile

| Decisão                                      | Motivo                                          |
|----------------------------------------------|-------------------------------------------------|
| `font-size: 16px` nos inputs                 | Abaixo disso o iOS dá zoom ao focar             |
| `inputmode="numeric"` / `"decimal"`          | Abre o teclado certo                            |
| `viewport-fit=cover` + `env(safe-area-inset-bottom)` | Barra de gestos do iPhone               |
| `max(14px, env(safe-area-inset-bottom))`     | `env()` vem `0` em vários contextos             |
| Alvos de toque ≥ 44 px                       | Dedo suado, academia                            |
| `-webkit-tap-highlight-color: transparent`   | Tira o flash cinza do toque                     |
| `prefers-color-scheme`                       | Modo escuro nativo, sem toggle                  |
| Reconstrução total do HTML                   | Telas curtas; simplicidade vale mais que diff   |

As duas primeiras e a quarta têm teste de regressão em `render.test.mjs` —
foram descobertas na prática, não no papel.

## IDs determinísticos

`treinos/2026-11-30_A` em vez de um ID aleatório. Consequência desejada: reabrir
o Treino A do mesmo dia e salvar **corrige** em vez de duplicar.

`cardio` é o oposto — sufixo aleatório — porque bike e tênis no mesmo dia são
eventos distintos e ambos devem existir.

É também o motivo de cada pessoa precisar do próprio artifact: dois usuários no
mesmo banco colidiriam já no primeiro treino do mesmo dia.

## Evolução de esquema

Bi-sets foram adicionados depois que já havia dados gravados. A escolha foi
**campo novo opcional** em vez de mudar o formato de `sets`:

```js
{ nome: "...", sets: [...], sets2: [...] }   // sets2 só existe em bi-set
```

O código testa `if (e.sets2)`. Documentos antigos continuam válidos, sem
migração e sem versionamento de esquema. É o padrão a seguir para qualquer
campo novo.
