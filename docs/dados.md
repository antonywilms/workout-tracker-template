# Modelo de dados

Quatro coleções no banco do artifact. Todas as datas em `AAAA-MM-DD`.

Leitura pelas ferramentas do Claude:

```
db_list(slug, collection="treinos")
db_query(slug, collection="peso", where={semana: 3}, orderBy="data")
```

## `treinos`

**ID:** `{data}_{letra}` — ex. `2026-11-30_A`

Determinístico: salvar de novo no mesmo dia corrige o registro em vez de
duplicar.

```jsonc
{
  "data": "2026-11-30",
  "treino": "A",
  "semana": 1,
  "foco": "Peito + Ombro anterior + Tríceps",
  "ex": [
    {
      "nome": "Supino reto com barra",
      "bm": true,                                  // é benchmark
      "sets": [ {"r": "8", "c": "50"}, {"r": "7", "c": "50"} ],
      "rir": "0"                                   // da última série
    },
    {
      "nome": "Bi-set: tríceps corda + testa",
      "bm": false,
      "bi": ["Tríceps polia corda", "Tríceps testa halteres"],
      "sets":  [ {"r": "12", "c": "50"} ],         // 1º exercício
      "sets2": [ {"r": "10", "c": "15"} ],         // 2º exercício
      "rir": "1"
    },
    {
      "nome": "Tri-set: rosca scott + paralelas + prancha",
      "bm": false,
      "bi": ["Rosca scott ou inclinada", "Tríceps paralelas", "Prancha frontal"],
      "sets":  [ {"r": "12", "c": "20"} ],
      "sets2": [ {"r": "10", "c": "0"} ],
      "sets3": [ {"r": "50", "c": ""} ],           // bloco sem carga: só tempo
      "rir": "1"
    }
  ],
  "obs": "ombro esquerdo travando",
  "ts": 1796058750000
}
```

| Campo    | Observação                                                        |
|----------|-------------------------------------------------------------------|
| `r`, `c` | **Strings**, não números. Preservam o que foi digitado, incluindo vazio |
| `sets2`, `sets3` | Um por nome extra do conjunto. Código testa `if (e.sets2)` — campo novo nunca renomeia o antigo |
| `bi`     | Nomes dos exercícios do conjunto, na ordem: 2 num bi-set, 3 num tri-set |
| `c` vazio | Bloco marcado em `sc` no plano (prancha) não tem campo de carga: grava `""`, nunca some |
| `rir`    | Repetições na reserva da última série. String, pode ser `""`      |
| `ts`     | `Date.now()` da gravação                                          |

Séries não preenchidas ficam como `{"r": "", "c": ""}` — a posição no array é
o número da série, então não podem ser removidas.

## `peso`

**ID:** `{data}` — ex. `2026-11-30`. Um registro por dia.

```jsonc
{ "data": "2026-11-30", "semana": 1, "peso": 82.4, "ts": 1796058750000 }
```

`peso` é **número**, em kg, com uma casa decimal. A entrada aceita vírgula e é
normalizada por `num()`.

## `cardio`

**ID:** `{data}_{tipo}_{base36}` — ex. `2026-11-30_Bike_m4x2k1`

Sufixo aleatório de propósito: várias sessões no mesmo dia são eventos
distintos e todas devem existir.

```jsonc
{ "data": "2026-11-30", "semana": 1, "tipo": "Bike", "min": 35, "ts": 1796058750000 }

// tipo "Outro" exige o nome da atividade:
{ "data": "2026-12-09", "semana": 2, "tipo": "Outro", "nome": "Natação",
  "min": 40, "ts": 1796058750000 }
```

`tipo` é um de `"Bike"`, `"Tênis"`, `"Outro"`. `min` é inteiro.

`nome` é opcional no esquema — documentos antigos não têm — e obrigatório na
tela quando o tipo é `"Outro"`. O `tipo` continua `"Outro"` mesmo com nome:
é dele que saem a cor (`COR_TIPO`) e a agregação por tipo. Quem usa o nome é
a apresentação: a tabela de sessões mostra `nome || tipo`, e a sigla da tira
é a **inicial** do nome (`siglaCardio()`), então "Natação" aparece como **N**.

## `dieta`

**ID:** `{data}` — ex. `2026-11-30`. Um documento por dia.

```jsonc
{
  "data": "2026-11-30",
  "semana": 1,
  "janela": true,                    // respeitou a janela do jejum
  "ref": [
    { "h": "11:30", "status": "ok",    "obs": "" },
    { "h": "13:00", "status": "dif",   "obs": "comi fora, prato feito" },
    { "h": "16:30", "status": "pulei", "obs": "" },
    { "h": "19:30", "status": null,    "obs": "" }
  ],
  "extras": [
    { "n": "Chopp ou lata", "k": 150 },
    { "n": "Fatia de bolo", "k": 300 }
  ],
  "ts": 1796058750000
}
```

| `status`  | Significado                          |
|-----------|--------------------------------------|
| `"ok"`    | Seguiu o plano                       |
| `"dif"`   | Comeu diferente — `obs` tem o quê    |
| `"pulei"` | Não fez a refeição                   |
| `null`    | Ainda não marcou                     |

`ref` tem sempre 4 posições, na ordem das refeições do plano. `obs` só é
preenchido quando `status` é `"dif"`.

`extras` são itens fora das 4 refeições, com kcal estimado. É o campo que mais
importa na análise: foi o que explicou os resultados do ciclo anterior.

## `bio`

**ID:** `{data}` — ex. `2026-11-30`. Uma medição por dia.

```jsonc
{
  "data": "2026-11-30", "semana": 1,
  "peso": 82.4, "gordura": 14.0, "bf": 17.0, "proteica": 13.2,
  "agua": 50.0, "tronco": 6.3, "esqueletico": 39.0,
  "visceral": 4, "whr": 0.90, "tmb": 1820,
  "ts": 1796061898000
}
```

Todos os campos são **números** e **opcionais** — medições antigas só têm peso,
gordura, BF e músculo esquelético. Cada um tem faixa de validação em
`BIO_CAMPOS`; valor fora da faixa não é gravado.

Entra de duas formas: digitado, ou extraído de uma foto do relatório do Fitdays
pelo Claude (capability `sample` com imagem). A extração **nunca salva sozinha**
— preenche o formulário para conferência.

## Regras do caminho do documento

O banco aceita, entre barras, **apenas** ASCII letras, dígitos e `_ - . ~ : @ +`.
Acento é recusado com `invalid_argument`, e `salvar()` engole a exceção — a
gravação falha em silêncio.

Por isso todo id passa por `idSeguro()`, que normaliza e troca o que não é
permitido por hífen:

```
2026-11-30_Tênis_mx3t  →  2026-11-30_Tenis_mx3t
```

O acento permanece no **dado** (`"tipo": "Tênis"`); some só do caminho.

## Corrigir e apagar

Todo registro tem caminho de correção e de exclusão:

| Coleção | Corrigir | Apagar |
|---|---|---|
| `treinos` | Reabrir o treino do mesmo dia e salvar por cima | Botão na tela do treino |
| `peso` | Salvar o peso de novo no mesmo dia | ✕ na lista de registros |
| `cardio` | ✎ na lista de sessões da semana | ✕ na mesma lista |
| `dieta` | Abrir o dia pela tira da semana e editar | Extras têm ✕; status volta a nulo ao tocar de novo |
| `bio` | Salvar na mesma data | ✕ no histórico |

O id de `cardio` tem sufixo aleatório e **não é reconstruível** a partir do
documento. Por isso `norm()` anexa `_id` ao ler do banco e `lsSet()` guarda
`_id` no espelho local — sem isso uma sessão de cardio seria impossível de
apagar. `idDoc(col, doc)` resolve: usa `_id` quando existe, senão reconstrói
pela convenção da coleção.

Editar uma sessão de cardio trocando o **tipo** muda o id pela convenção, então
o app grava o novo e apaga o antigo, preservando a data original.

## Consultas úteis

**Aderência da semana:**

```
db_query(slug, collection="dieta", where={semana: 3})
→ para cada dia: ref.filter(r => r.status === "ok").length / 4
→ extras: soma de extras[].k
```

**Benchmarks ao longo do ciclo:**

```
db_list(slug, collection="treinos")
→ filtrar treino === "A"
→ ordenar por data
→ ex.filter(e => e.bm).map(e => e.sets[0])
```

**Tendência de gordura:**

```
db_list(slug, collection="bio")
→ ordenar por data
→ gordura e tronco ao longo do tempo
```

**Média de peso da semana:**

```
db_query(slug, collection="peso", where={semana: 3}, orderBy="data")
→ média de peso
```

## Notas de evolução

- **Campos novos são opcionais.** `sets2` entrou depois que já havia dados
  gravados, sem migração: o código testa `if (e.sets2)`. Siga esse padrão.
- **Não renomeie campos.** Documentos antigos não são reescritos.
- **`semana` é derivado** de `INICIO`, mas fica gravado no documento. Mudar
  `INICIO` depois não recalcula o que já foi salvo — intencional, para o
  histórico não se reescrever sozinho.
