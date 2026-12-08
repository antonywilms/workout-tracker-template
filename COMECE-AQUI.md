# Comece aqui

**Este arquivo é para o Claude.** Se você é a pessoa, é só mandar para o seu
Claude o link deste repositório e dizer "quero esse app para mim". Ele lê este
arquivo e conduz o resto, perguntando só sobre o seu treino, sua dieta e suas
metas.

---

## Para o Claude: o que você vai fazer

Um app de acompanhamento de treino, peso, cardio e dieta que roda no celular
como **artifact do Claude**, com banco de dados próprio. O app é um único
`index.html` auto-contido — sem framework, sem dependências, sem build.

O roteiro é este, nesta ordem:

1. Perguntar à pessoa o plano dela (a lista está abaixo). **Só isso.**
2. Trocar as constantes no topo do `<script>` do `index.html`.
3. Rodar `npm test`.
4. Publicar como artifact e declarar as capabilities.
5. Explicar como abrir no celular.

Não pergunte nada de técnico. Não peça permissão a cada passo. Não pergunte
onde publicar, que nome dar ao arquivo, se pode rodar os testes, nem se deve
declarar as capabilities — tudo isso está decidido aqui.

---

## Passo 1 · O que perguntar

Pergunte tudo de uma vez, em uma mensagem, e aceite respostas incompletas: para
o que faltar, proponha um padrão e diga que propôs.

**Treino**
- Quantos dias por semana e qual a divisão (ex.: peito/costas/pernas/ombro).
- Os exercícios de cada dia, com séries, repetições e descanso.
- Quais exercícios são **benchmark** — os que medem se a força está sendo
  mantida — e a carga a segurar em cada um.
- Em que dia da semana cada treino cai.

**Dieta**
- As refeições, com horário, o que tem em cada uma, e kcal e proteína de cada.
- O alvo calórico de déficit e, se houver, o de manutenção.
- Se usa jejum, qual a janela.
- Se o almoço tem duas versões (fora de casa e em casa, por exemplo).

**Peso e ciclo**
- Nome do ciclo (aparece no cabeçalho).
- Data da **segunda-feira** da semana 1.
- Quantas semanas, e o peso alvo de cada uma.
- Quais semanas são de manutenção, se houver.

**Cardio**
- A meta semanal de minutos, e como ela se divide por modalidade.

**Balança**, só se ela não for uma balança de bioimpedância comum: quais campos
o relatório traz.

Se a pessoa não tiver um plano pronto, **monte um** a partir do objetivo dela e
mostre antes de aplicar. O plano que já está no arquivo é um exemplo completo e
serve de ponto de partida.

---

## Passo 2 · O que editar

Tudo fica no topo do bloco `<script>` do `index.html`, entre `const CICLO=` e
`const ATALHOS_MIN=`. **Não mexa em mais nada do arquivo.**

| Constante | O que é |
|---|---|
| `CICLO.nome` | Nome do ciclo, no cabeçalho de todas as abas |
| `INICIO` | Segunda-feira da semana 1, `"AAAA-MM-DD"` |
| `TREINOS` | Os treinos, exercícios, séries, reps e descanso |
| `TREINOS[L].ex[i].bm` e `.alvo` | Marca o exercício como benchmark e a carga a segurar |
| `METAS_SEM` | Peso alvo de cada semana. O tamanho dessa lista **é** o tamanho do ciclo |
| `REGIME` | `"Déficit"` ou `"Manutenção"` por semana, mesmo tamanho de `METAS_SEM` |
| `DIETA.janela` | Janela de alimentação. **Apague se a pessoa não faz jejum** |
| `DIETA.protocolo` | Nome do protocolo, ao lado da janela |
| `DIETA.kcal` | Alvo por regime |
| `DIETA.ref` | As refeições: horário, nome, itens, kcal, proteína |
| `DIETA.opcao2` | Troca emparelhada de duas refeições. **Apague o campo inteiro se não houver** |
| `DIETA.equiv`, `.extras`, `.manut`, `.regras`, `.notasEquiv` | Tabelas de apoio, todas opcionais |
| `DIETA.manutRot` | Motivo das semanas de manutenção |
| `META_CARDIO` | Meta semanal total e por modalidade |
| `ATALHOS_MIN` | Durações de atalho na aba Cardio |
| `BIO_CAMPOS` | Campos da balança e as faixas de validação |

Campo opcional se tira **apagando o campo**, não deixando vazio. O app já trata
a ausência: sem `janela` o banner some, sem `opcao2` os chips somem, sem semana
de `"Manutenção"` no `REGIME` aquele bloco não aparece.

### Regras que a suíte cobra

- Cada treino precisa de **6 exercícios** e **exatamente 2 benchmarks**, e todo
  benchmark precisa de `alvo`. São regras de casa, não do app: se a pessoa
  treina com outro formato, mude a expectativa em `tests/plano.test.mjs` junto
  e diga a ela que mudou.
- **Quantos treinos** é livre: as letras saem das chaves de `TREINOS`. Três
  dias é `A`, `B`, `C`; cinco é até `E`. O card da semana acompanha sozinho.
- **Quantas semanas** é livre: o app usa `METAS_SEM.length`. O regime da
  última semana precisa ser `"Déficit"`, senão o ciclo fecha em manutenção.
- Bi-set tem **exatamente 2 nomes** em `bi`, e **não pode ser benchmark**.
- A soma de kcal de `DIETA.ref` não pode divergir de `DIETA.kcal["Déficit"]`
  em mais de 50 kcal.
- Se usar `DIETA.opcao2`: as duas versões do dia têm que ficar a no máximo
  25 kcal e 5 g de proteína uma da outra, e a troca precisa apontar para
  horários que existem em `DIETA.ref`.
- `METAS_SEM` e `REGIME` precisam do mesmo tamanho, e a meta não pode subir em
  semana de déficit.

Falha de teste aqui não é chatice: é o plano e a tela dizendo coisas
diferentes.

---

## Passo 3 · Rodar os testes

```bash
npm test
```

Não há `node_modules` e não deve haver. Precisa de Node 18 ou mais novo. A
suíte roda contra o `index.html` de verdade, o mesmo que vai ser publicado.

**Se você não tiver shell nesta sessão**, pule este passo e siga para a
publicação — o app funciona. Diga à pessoa que os testes não foram rodados e
que vale pedir a alguém com Claude Code para rodar depois.

---

## Passo 4 · Publicar como artifact

A ordem importa, porque a capability `db` só pode ser declarada **depois** da
primeira publicação:

1. Publique o `index.html` como **artifact novo**, com `publish_files` ou
   `publish_version`. A primeira publicação **vai avisar** que a página usa
   `claude.use("db")` sem declarar. Isso é esperado, não é erro.
2. Declare as capabilities:
   ```
   declare_capabilities(slug, base_version, capabilities = {"db": {}, "user": {}})
   ```
3. Publicações seguintes só precisam de `publish_files` com o `base_version`
   da versão viva.

### Nunca compartilhe o artifact

**O banco pertence ao artifact.** Cada pessoa precisa publicar o **seu
próprio** artifact, na própria conta. Compartilhar um artifact é compartilhar
o banco: os ids de documento são determinísticos por data, então os dados de
duas pessoas colidiriam e uma sobrescreveria a outra em silêncio.

Se outra pessoa quiser o app, ela manda **este repositório** para o Claude
dela. Nunca o link do artifact.

---

## Passo 5 · O que dizer no final

Explique estas três coisas, nesta ordem:

1. **Como abrir:** o artifact aparece no chat e fica na lista de artifacts da
   conta. No celular, abrir por ali.
2. **Como carregar uma versão nova:** o iOS não tem recarga forçada, e fechar o
   app do Claude não resolve — ele só suspende a página. O que funciona é tocar
   nas **setas no canto superior direito** da janela do artifact, que levam ao
   chat, e voltar. Isso desmonta e recria a página.
3. **O que já funciona:** marcar treino (salva sozinho enquanto digita), peso
   diário, cardio, dieta refeição por refeição, e a balança por foto do
   relatório de bioimpedância.

---

## Depois: ler os dados

É para isso que o app existe. O Claude da pessoa lê o banco direto, sem
exportação:

```
db_list(slug, collection="treinos")   # ou "peso", "cardio", "dieta", "bio"
db_query(slug, collection="peso", where={semana: 3}, orderBy="data")
```

Com isso dá para pedir uma avaliação da semana, comparar benchmarks entre
ciclos, ou ajustar o plano com os números na mão.

---

## Armadilhas que custam tempo

As que mordem logo na adaptação:

- **Nada de `confirm()`, `alert()` ou `prompt()`.** O artifact roda num iframe
  sem `allow-modals`: os três são bloqueados e devolvem `false`/`null` **sem
  erro e sem aviso**. Use `pergunta()` e `pedeDados()`, que já existem no
  arquivo. Há teste que falha se algum deles reaparecer.
- **Nenhuma dependência externa.** Nada de `<script src>`, `<link
  rel=stylesheet>` nem URL remota — nem data-URI com `xmlns`. Há teste.
- **Não quebre o `index.html` em vários arquivos.** O artifact é uma página só,
  e a suíte roda contra esse arquivo.
- **`font-size` menor que 16px em `input`** faz o Safari dar zoom ao focar.
- **A altura do corpo é `100%` no CSS, não `dvh`** — o app roda dentro de um
  iframe. Quem troca para `dvh` é o JS, e só fora de iframe.
- **Todo `backdrop-filter` precisa do par `-webkit-`**, senão não desfoca no
  iPhone.
- **Id de documento é a data.** Data errada não erra um campo: grava em cima de
  outro dia.

O `CLAUDE.md` tem o resto, com o sintoma junto da causa. Vale ler antes de
mexer no código em si — mas, para só adaptar o plano, este arquivo basta.
