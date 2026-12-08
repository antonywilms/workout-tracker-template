import test from "node:test";
import assert from "node:assert/strict";
import { carregaApp, puro } from "./harness.mjs";

const app = carregaApp();
const { BIO_CAMPOS } = app;

const LEITURA = {
  data: "2026-11-30", peso: 82.4, gordura: 14.0, bf: 17.0, proteica: 13.2, 
  agua: 49.5, tronco: 6.8, esqueletico: 38.4, visceral: 4, whr: 0.90, tmb: 1820,
};

/* =========================================================
   validaBio() — a defesa contra leitura errada da foto.
   O Claude pode confundir a gordura do tronco com a do braço,
   ou ler "14.0" como "126". Nada entra sem passar por aqui.
   ========================================================= */
test("validaBio: aceita uma leitura completa e plausível", () => {
  const { ok, rej } = puro(app.validaBio(LEITURA));
  assert.deepEqual(rej, []);
  assert.equal(ok.peso, 82.4);
  assert.equal(ok.gordura, 14.0);
  assert.equal(ok.whr, 0.90);
  assert.equal(ok.tmb, 1820);
  assert.equal(Object.keys(ok).length, BIO_CAMPOS.length);
});

test("validaBio: rejeita valor fora da faixa sem descartar o resto", () => {
  const { ok, rej } = puro(app.validaBio({ ...LEITURA, gordura: 126 }));
  assert.equal(ok.gordura, undefined, "126 kg de gordura não entra");
  assert.equal(ok.peso, 82.4, "os outros campos continuam válidos");
  assert.ok(rej.includes("Massa gorda"), "o campo rejeitado é nomeado para o usuário");
});

test("validaBio: ignora campos ausentes, nulos e vazios", () => {
  const { ok, rej } = puro(app.validaBio({ peso: 82.4, gordura: null, bf: "", agua: undefined }));
  assert.deepEqual(Object.keys(ok), ["peso"]);
  assert.deepEqual(rej, [], "campo ausente não é 'fora da faixa'");
});

test("validaBio: aceita vírgula como separador decimal", () => {
  const { ok } = puro(app.validaBio({ peso: "82,4", whr: "0,90" }));
  assert.equal(ok.peso, 82.4);
  assert.equal(ok.whr, 0.90);
});

test("validaBio: entrada vazia ou inválida não quebra", () => {
  assert.deepEqual(puro(app.validaBio(null)), { ok: {}, rej: [] });
  assert.deepEqual(puro(app.validaBio({})), { ok: {}, rej: [] });
  assert.deepEqual(puro(app.validaBio({ peso: "abc" })), { ok: {}, rej: [] });
});

test("validaBio: as faixas pegam os erros de OCR mais prováveis", () => {
  const casos = [
    ["peso", 808, "ponto decimal perdido"],
    ["bf", 156, "17.0 lido como 156"],
    ["whr", 89, "0.90 lido como 89"],
    ["tronco", 0.2, "pegou a gordura do braço, não a do tronco"],
    ["visceral", 0, "grau zero não existe"],
    ["esqueletico", 3.9, "pegou o músculo do braço"],
  ];
  for (const [campo, valor, porque] of casos) {
    const { ok } = puro(app.validaBio({ [campo]: valor }));
    assert.equal(ok[campo], undefined, `deveria rejeitar: ${porque}`);
  }
});

test("BIO_CAMPOS: toda faixa é coerente e tem rótulo", () => {
  for (const c of puro(BIO_CAMPOS)) {
    assert.ok(c.k && c.r, "campo sem chave ou rótulo");
    assert.ok(c.min < c.max, `faixa inválida em ${c.k}`);
    assert.ok(Number.isInteger(c.d) && c.d >= 0 && c.d <= 2);
  }
});

test("BIO_CAMPOS: a faixa aceita os valores reais já medidos", () => {
  // medições reais de 2024 a 2026, os extremos do histórico
  const reais = [
    { peso: 75.1, gordura: 9.2, bf: 12.3, proteica: 13.1, agua: 48.3, tronco: 4.3, esqueletico: 37.6, whr: 0.86 },
    { peso: 82.4, gordura: 14.0, bf: 17.0, proteica: 13.2, agua: 49.5, tronco: 6.8, esqueletico: 38.4, whr: 0.90 },
  ];
  for (const m of reais) {
    const { rej } = puro(app.validaBio(m));
    assert.deepEqual(rej, [], "uma medição real não pode ser rejeitada");
  }
});

/* =========================================================
   fmtBio() — casas decimais por campo
   ========================================================= */
test("fmtBio: respeita as casas decimais de cada campo", () => {
  assert.equal(app.fmtBio("peso", 82.4), "82.4");
  assert.equal(app.fmtBio("whr", 0.90), "0.90");
  assert.equal(app.fmtBio("visceral", 3), "3");
  assert.equal(app.fmtBio("tmb", 1820), "1820");
  assert.equal(app.fmtBio("peso", null), "—");
});

/* =========================================================
   Prompt de extração
   ========================================================= */
test("PROMPT_BIO: pede JSON com todas as chaves esperadas", () => {
  const p = app.PROMPT_BIO;
  for (const c of puro(BIO_CAMPOS)) {
    assert.ok(p.includes(`"${c.k}"`), `o prompt não pede o campo ${c.k}`);
  }
  assert.ok(p.includes('"data"'), "precisa pedir a data da medição");
  assert.match(p, /TRONCO/, "a ambiguidade tronco x braço precisa estar explícita");
});

/* =========================================================
   Renderização da aba Balança
   ========================================================= */
async function comBio(registros, estado = {}) {
  const a = carregaApp({ dadosDb: { bio: registros, peso: [], treinos: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "peso", pesoSub: "balanca", bioForm: {}, bioMsg: "", ...estado });
  await a.viewPeso();
  return a.viewHtml;
}

test("balança: formulário tem um campo por métrica", async () => {
  const h = await comBio([]);
  for (const c of puro(BIO_CAMPOS)) {
    assert.match(h, new RegExp(`data-bio="${c.k}"`), `campo ${c.k} não renderizou`);
  }
  assert.match(h, /id="bioData"/, "campo de data");
  assert.match(h, /Ler foto do relatório/);
});

test("balança: sem medições, não mostra histórico nem variação", async () => {
  const h = await comBio([]);
  assert.doesNotMatch(h, /Histórico/);
  assert.doesNotMatch(h, /Última medição/);
  assert.doesNotMatch(h, /NaN|undefined/);
});

test("balança: mostra a última medição e a variação desde a primeira", async () => {
  const h = await comBio([
    { data: "2026-09-14", peso: 81.1, gordura: 15.0, bf: 18.5, proteica: 12.9, tronco: 7.4 },
    { data: "2026-11-30", peso: 82.4, gordura: 14.0, bf: 17.0, proteica: 13.2, tronco: 6.8 },
  ]);
  assert.match(h, /Última medição · 30\/11/);
  assert.match(h, /Desde 14\/09/);
  assert.match(h, /\+1\.3 kg/, "variação de peso");
  assert.match(h, /\+0\.3 kg/, "variação de massa proteica");
  assert.match(h, /Histórico/);
});

test("balança: o formulário preserva o que a foto preencheu", async () => {
  const h = await comBio([], { bioForm: { data: "2026-11-30", peso: "82.4", bf: "17.0" } });
  assert.match(h, /value="82\.4"/);
  assert.match(h, /value="17\.0"/);
  assert.match(h, /value="2026-11-30"/);
});

test("balança: mensagem da leitura automática aparece", async () => {
  const h = await comBio([], { bioMsg: "10 campo(s) preenchido(s). Confira antes de salvar." });
  assert.match(h, /Confira antes de salvar/);
});

test("peso: as duas sub-abas existem e Diário continua funcionando", async () => {
  const a = carregaApp({ dadosDb: { peso: [{ data: "2026-11-30", semana: 1, peso: 82.4 }], bio: [] } });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "peso", pesoSub: "diario" });
  await a.viewPeso();
  assert.match(a.viewHtml, /data-ps="diario"/);
  assert.match(a.viewHtml, /data-ps="balanca"/);
  assert.match(a.viewHtml, /Peso de hoje/);
  assert.match(a.viewHtml, /82\.4|82,4/);
});

test("salvar medição: formulário vira documento no banco", async () => {
  const app = carregaApp({ dadosDb: { bio: [], peso: [], treinos: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  app.setState({ aba: "peso", pesoSub: "balanca", bioForm: {}, bioMsg: "" });
  await app.viewPeso();

  for (const [k, v] of Object.entries(LEITURA)) {
    if (k === "data") continue;
    const e = app.inputs(`input[data-bio="${k}"]`)[0];
    assert.ok(e, `sem campo ${k}`);
    e.value = String(v);
  }
  await app.clica("#bioSalvar");

  const docs = Object.values(app.gravado("bio"));
  assert.equal(docs.length, 1);
  assert.equal(docs[0].peso, 82.4);
  assert.equal(docs[0].gordura, 14.0);
  assert.equal(docs[0].whr, 0.90);
  assert.equal(docs[0].tmb, 1820);
  assert.ok(docs[0].semana >= 1, "a semana é derivada da data");
});

test("salvar medição: valor fora da faixa bloqueia a gravação", async () => {
  const app = carregaApp({ dadosDb: { bio: [], peso: [], treinos: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  app.setState({ aba: "peso", pesoSub: "balanca", bioForm: {}, bioMsg: "" });
  await app.viewPeso();

  app.inputs('input[data-bio="peso"]')[0].value = "82.4";
  app.inputs('input[data-bio="gordura"]')[0].value = "126";   // erro de OCR
  await app.clica("#bioSalvar");

  assert.equal(Object.keys(app.gravado("bio")).length, 0,
    "nada é gravado enquanto houver valor implausível");
});

test("fmtBio: completa a casa decimal em número redondo", () => {
  assert.equal(app.fmtBio("peso", 80), "80.0");
  assert.equal(app.fmtBio("whr", 0.9), "0.90");
  assert.equal(app.fmtBio("gordura", 12), "12.0");
});

/* =========================================================
   dataBio() — a data vem de OCR, e o id do documento É a data.
   Um 07/12/2026 lido como "2026-07-12" não erra um campo: grava
   em cima da medição de 12 de julho. Aconteceu de verdade.
   ========================================================= */
test("dataBio: aceita hoje e os últimos 7 dias", () => {
  assert.deepEqual(puro(app.dataBio("2026-11-30", "2026-11-30")),
    { data: "2026-11-30", aviso: null });
  assert.deepEqual(puro(app.dataBio("2026-11-25", "2026-11-30")),
    { data: "2026-11-25", aviso: null }, "foto de alguns dias atrás é legítima");
  assert.equal(puro(app.dataBio("2026-11-23", "2026-11-30")).data, "2026-11-23",
    "exatamente 7 dias atrás ainda entra");
});

test("dataBio: a inversão dia/mês cai fora e não vira id", () => {
  const r = puro(app.dataBio("2026-07-12", "2026-12-07"));
  assert.equal(r.data, "2026-12-07", "usa hoje, não a data lida");
  assert.match(r.aviso, /12\/07/, "diz qual data foi lida");
  assert.match(r.aviso, /confira/i);
});

test("dataBio: data no futuro é recusada", () => {
  const r = puro(app.dataBio("2026-12-31", "2026-11-30"));
  assert.equal(r.data, "2026-11-30");
  assert.match(r.aviso, /futuro/);
});

test("dataBio: sem data, ou com lixo no lugar dela, usa hoje em silêncio", () => {
  for (const v of [null, undefined, "", "ontem", "30/11/2026", 20261130]) {
    assert.deepEqual(puro(app.dataBio(v, "2026-11-30")),
      { data: "2026-11-30", aviso: null }, `entrada: ${v}`);
  }
});

test("o prompt da balança diz que a data vem em dia/mês", () => {
  const p = app.PROMPT_BIO;
  assert.match(p, /dd\/mm\/aaaa/, "nomeia o formato");
  assert.match(p, /PRIMEIRO número é o dia/i, "e qual número é o quê");
  assert.match(p, /2026-12-07/, "com um exemplo ambíguo resolvido");
  assert.match(p, /nunca "2026-07-12"/, "e o erro nomeado");
});

/* O id do documento é a data. Salvar numa data que já tem medição não
   acrescenta: substitui. O registro de 12/07 se perdeu assim. */
async function comFormPreenchido(registros) {
  const a = carregaApp({ dadosDb: { bio: registros, peso: [], treinos: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "peso", pesoSub: "balanca", bioForm: {}, bioMsg: "" });
  await a.viewPeso();
  a.inputs('input[data-bio="peso"]')[0].value = "78.8";
  a.inputs('input[data-bio="gordura"]')[0].value = "12.2";
  return a;
}

/* O handler consulta o banco antes de abrir o diálogo, então o teste precisa
   dar uma volta no laço de eventos antes de olhar para a pergunta. */
const tick = () => new Promise((r) => setTimeout(r, 0));

test("salvar medição: data que já tem registro pede confirmação", async () => {
  const a = await comFormPreenchido([{ ...LEITURA }]);   // LEITURA é de 30/11, hoje
  const acao = a.clicaNa("#bioSalvar");
  await tick();
  assert.match(a.perguntaAberta, /30\/11/, "diz qual dia já está ocupado");
  assert.match(a.perguntaAberta, /82\.4 kg/, "e o que está lá hoje");
  await a.responde(true);
  await acao;

  const doc = a.gravado("bio")["2026-11-30"];
  assert.equal(doc.peso, 78.8, "confirmou: substitui");
  assert.equal(a.confirmNativo, 0);
});

test("salvar medição: recusar a substituição preserva o registro antigo", async () => {
  const a = await comFormPreenchido([{ ...LEITURA }]);
  const acao = a.clicaNa("#bioSalvar");
  await tick();
  await a.responde(false);
  await acao;

  assert.equal(a.gravado("bio")["2026-11-30"].peso, 82.4, "o antigo fica");
});

test("salvar medição: data livre não pergunta nada", async () => {
  const a = await comFormPreenchido([{ ...LEITURA, data: "2026-11-23" }]);
  const acao = a.clicaNa("#bioSalvar");
  await tick();
  assert.equal(a.perguntaAberta, "", "dia livre: grava direto");
  await acao;
  assert.equal(a.gravado("bio")["2026-11-30"].peso, 78.8);
  assert.equal(a.gravado("bio")["2026-11-23"].peso, 82.4, "e não mexe no outro dia");
});

/* A tabela de gordura segmentar fica lado a lado com "Equilíbrio muscular",
   que também traz um tronco em kg. Em 07/12 a extração pegou o do painel
   errado: 29.0 kg de músculo no lugar de 5.9 kg de gordura. Passou pela
   validação porque a faixa ia até 40. */
test("o prompt separa o tronco de gordura do tronco de músculo", () => {
  const p = app.PROMPT_BIO;
  assert.match(p, /Análise segmentar de gordura/, "nomeia a tabela certa");
  assert.match(p, /Equilíbrio muscular/, "e nomeia a tabela que atrai o erro");
  assert.match(p, /nunca serve/i, "dizendo que ela não serve");
  assert.match(p, /MÚSCULO/, "e por quê");
});

test("a faixa do tronco não aceita um valor de massa muscular", () => {
  const c = puro(BIO_CAMPOS).find((x) => x.k === "tronco");
  assert.ok(c.max <= 15,
    `gordura de tronco não chega a ${c.max} kg; com a faixa larga, os 29 kg ` +
    "do painel de músculo entraram como se fossem gordura");
  const { ok, rej } = puro(app.validaBio({ ...LEITURA, tronco: 29 }));
  assert.ok(rej.includes("tronco") || rej.some((r) => /tronco/i.test(r)),
    "29 kg de gordura no tronco tem que ser recusado");
  assert.equal(ok.tronco, undefined);
  assert.equal(ok.peso, 82.4, "e o resto da leitura continua entrando");
});

/* =========================================================
   Comparação: base escolhível e gráficos do período
   ========================================================= */

/* Ordenadas da mais nova para a mais antiga, como htmlBalanca entrega. */
const SERIE = [
  { data: "2026-12-07", peso: 78.8, gordura: 12.2, bf: 15.5, esqueletico: 38.1 },
  { data: "2026-11-30", peso: 82.4, gordura: 14.0, bf: 17.0, esqueletico: 38.4 },
  { data: "2026-10-06", peso: 79.5, gordura: 12.3, bf: 15.5, esqueletico: 38.5 },
  { data: "2024-12-19", peso: 75.2, gordura: 9.6, bf: 12.7 },   // sem esquelético
];

test("basesBio: tudo menos a medição mais recente", () => {
  assert.deepEqual(puro(app.basesBio(SERIE)).map((b) => b.data),
    ["2026-11-30", "2026-10-06", "2024-12-19"],
    "a mais nova é o outro lado da comparação, não pode ser a base");
  assert.deepEqual(puro(app.basesBio([SERIE[0]])), [], "com uma só, não há base");
  assert.deepEqual(puro(app.basesBio([])), []);
});

test("baseBio: por padrão compara com o começo do ciclo", () => {
  const b = puro(app.baseBio(SERIE, null));
  assert.equal(b.data, app.INICIO,
    "o que interessa é o que mudou nesta fase, não desde 2024");
});

test("baseBio: sem medição no ciclo, cai na mais antiga que existir", () => {
  const antigas = SERIE.filter((b) => b.data < app.INICIO);
  assert.equal(puro(app.baseBio(antigas, null)).data, "2024-12-19");
});

test("baseBio: a escolha do usuário vence, e lixo não derruba o padrão", () => {
  assert.equal(puro(app.baseBio(SERIE, "2026-10-06")).data, "2026-10-06");
  assert.equal(puro(app.baseBio(SERIE, "1999-01-01")).data, app.INICIO,
    "data que não existe volta para o padrão");
  assert.equal(puro(app.baseBio(SERIE, "2026-12-07")).data, app.INICIO,
    "a mais recente não é base de si mesma: volta para o padrão");
  assert.equal(app.baseBio([SERIE[0]], null), null);
});

test("serieBio: pega o intervalo fechado, do mais antigo para o mais novo", () => {
  const s = puro(app.serieBio(SERIE, "peso", "2026-10-06", "2026-12-07"));
  assert.deepEqual(s.map((p) => p.data), ["2026-10-06", "2026-11-30", "2026-12-07"],
    "as duas pontas entram, e a ordem é cronológica");
  assert.deepEqual(s.map((p) => p.v), [79.5, 82.4, 78.8]);
});

test("serieBio: medição sem aquele campo fica de fora", () => {
  const s = puro(app.serieBio(SERIE, "esqueletico", "2024-12-19", "2026-12-07"));
  assert.deepEqual(s.map((p) => p.data), ["2026-10-06", "2026-11-30", "2026-12-07"],
    "19/12/2024 não tem esquelético: ponto sem valor não é zero");
});

test("graficoBio: um ponto desenhado por medição, com valor e data", () => {
  const g = app.graficoBio(puro(app.serieBio(SERIE, "peso", "2026-10-06", "2026-12-07")), "peso");
  assert.equal((g.match(/<circle/g) || []).length, 3);
  assert.equal((g.match(/<path/g) || []).length, 1, "uma linha ligando tudo");
  ["79.5", "82.4", "78.8"].forEach((v) => assert.ok(g.includes(">" + v + "<"), `valor ${v}`));
  ["06/10", "30/11", "07/12"].forEach((d) => assert.ok(g.includes(">" + d + "<"), `data ${d}`));
});

test("graficoBio: a largura cresce com os pontos, para poder rolar", () => {
  const larg = (g) => +g.match(/<svg width="(\d+)"/)[1];
  const dois = app.graficoBio([{ data: "2026-11-30", v: 82.4 }, { data: "2026-12-07", v: 78.8 }], "peso");
  const muitos = app.graficoBio(
    Array.from({ length: 12 }, (_, i) => ({ data: `2026-11-${10 + i}`, v: 80 - i * 0.2 })), "peso");
  assert.ok(larg(muitos) > larg(dois), "12 pontos ocupam mais que 2");
  assert.ok(larg(dois) >= 300, "com poucos pontos ainda preenche a largura do card");
  assert.ok(muitos.includes('class="graf"'), "e vai dentro da faixa rolável");
});

test("graficoBio: a variação é colorida pela direção boa de cada campo", () => {
  const sobe = (k) => app.graficoBio([{ data: "2026-11-30", v: 10 }, { data: "2026-12-07", v: 12 }], k);
  const desce = (k) => app.graficoBio([{ data: "2026-11-30", v: 12 }, { data: "2026-12-07", v: 10 }], k);
  assert.match(desce("gordura").split('class="d"')[1], /var\(--ok\)/, "gordura caindo é bom");
  assert.match(sobe("gordura").split('class="d"')[1], /var\(--accent\)/, "subindo, não");
  assert.match(sobe("esqueletico").split('class="d"')[1], /var\(--ok\)/, "músculo subindo é bom");
  assert.match(desce("esqueletico").split('class="d"')[1], /var\(--accent\)/);
  assert.match(desce("peso").split('class="d"')[1], /var\(--muted\)/,
    "peso não tem direção boa: sobe de propósito na manutenção");
});

test("graficoBio: sem ponto nenhum não desenha nada", () => {
  assert.equal(app.graficoBio([], "peso"), "");
});

test("balança: o dropdown lista as bases e já vem no começo do ciclo", async () => {
  /* Duas medições dentro do ciclo de propósito: com uma só, marcar "início do
     ciclo" pela data e marcar a medição certa dão o mesmo resultado, e o teste
     não distinguiria as duas coisas. */
  const h = await comBio([
    { data: "2026-12-07", peso: 78.8 },
    { data: "2026-12-03", peso: 79.9 },
    ...SERIE.slice(1),
  ]);
  assert.match(h, /<select id="bioCmp">/);
  assert.match(h, new RegExp(`value="${app.INICIO}" selected`), "o ciclo é o padrão");
  assert.equal((h.match(/<option /g) || []).length, 4, "todas menos a mais recente");
  assert.equal((h.match(/início do ciclo/g) || []).length, 1,
    "o rótulo marca uma medição só, senão aparece em toda pesagem da fase");
  assert.match(h, /30\/11\/2026 · início do ciclo/);
  assert.match(h, /Desde 30\/11\/2026/, "e a comparação segue a base");
});

test("balança: escolher outra base muda a comparação e os gráficos", async () => {
  const a = carregaApp({ dadosDb: { bio: SERIE, peso: [], treinos: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "peso", pesoSub: "balanca", bioForm: {}, bioMsg: "", bioBase: null });
  await a.viewPeso();
  assert.match(a.viewHtml, /Desde 30\/11\/2026/);

  await a.escolheNa("#bioCmp", "2024-12-19");
  await new Promise((r) => setTimeout(r, 0));
  const h = a.viewHtml;
  assert.match(h, /Desde 19\/12\/2024/, "a comparação passou a ser desde 2024");
  assert.match(h, /De 19\/12\/2024 até 07\/12\/2026/, "e os gráficos também");
  assert.ok((h.match(/<circle/g) || []).length > 8,
    "com o período maior entram todos os pontos do meio");
  assert.equal(a.state().bioBase, "2024-12-19");
});

test("balança: com uma medição só não há comparação nem gráfico", async () => {
  const h = await comBio([SERIE[0]]);
  assert.match(h, /Última medição/, "a medição aparece");
  assert.doesNotMatch(h, /bioCmp/, "mas não há com o que comparar");
  assert.doesNotMatch(h, /<svg/, "nem gráfico de um ponto só");
});

test("balança: o histórico traz unidade e ano", async () => {
  const h = await comBio(SERIE);
  const tab = h.slice(h.indexOf("<h2>Histórico</h2>"));
  assert.match(tab, /<th class="c">Peso<span class="un3">kg<\/span>/,
    "número e unidade centralizados na coluna, não encostados à direita");
  assert.match(tab, /<td class="c">78\.8<\/td>/, "e o valor segue o cabeçalho");
  assert.match(tab, /M\. gorda<span class="un3">kg<\/span>/);
  assert.match(tab, /BF<span class="un3">%<\/span>/);
  assert.match(tab, /Proteica<span class="un3">kg<\/span>/);
  assert.match(tab, /07\/12\/2026/, "a data leva o ano");
  assert.match(tab, /19\/12\/2024/, "sem o ano, 19/12 de 2024 e de 2026 são a mesma linha");
});

test("fmtDA: data com ano, e vazio continua vazio", () => {
  assert.equal(app.fmtDA("2026-12-07"), "07/12/2026");
  assert.equal(app.fmtDA(""), "");
  assert.equal(app.fmtDA(null), "");
});

/* =========================================================
   Diário: mesmo padrão de tabela e o gráfico da semana
   ========================================================= */
async function comPesos(pesos, estado = {}) {
  const a = carregaApp({
    dadosDb: { peso: pesos, bio: [], treinos: [], cardio: [], dieta: [] },
  });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "peso", pesoSub: "diario", semanaVista: 1, ...estado });
  await a.viewPeso();
  return a.viewHtml;
}

const SEMANA1 = [
  { data: "2026-11-30", semana: 1, peso: 82.4 },
  { data: "2026-12-02", semana: 1, peso: 80.1 },
  { data: "2026-12-04", semana: 1, peso: 79.6 },
];

test("diário: a tabela segue o padrão da balança — ano, unidade, centralizado", async () => {
  const h = await comPesos(SEMANA1);
  const tab = h.slice(h.indexOf("Últimos registros"));
  assert.match(tab, /<th class="c">Peso<span class="un3">kg<\/span><\/th>/);
  assert.match(tab, /<th class="c">Semana<\/th>/);
  assert.match(tab, /<td class="c" style="font-weight:600">82\.4<\/td>/,
    "o valor acompanha o cabeçalho e a unidade saiu da célula");
  assert.match(tab, /04\/12\/2026/, "data com ano, como na balança");
});

test("diário: o gráfico mostra as pesagens da semana vista", async () => {
  const h = await comPesos(SEMANA1);
  assert.match(h, /<h2>Peso na semana 1<\/h2>/);
  const g = h.slice(h.indexOf("Peso na semana"));
  assert.equal((g.match(/<circle/g) || []).length, 3, "um ponto por pesagem");
  ["82.4", "80.1", "79.6"].forEach((v) => assert.ok(g.includes(">" + v + "<"), v));
  assert.ok(g.indexOf("30/11") < g.indexOf("04/12"), "em ordem cronológica");
});

test("diário: o gráfico segue as setas de semana", async () => {
  const comOutra = await comPesos([
    ...SEMANA1,
    { data: "2026-12-08", semana: 2, peso: 79.2 },
    { data: "2026-12-10", semana: 2, peso: 78.9 },
  ], { semanaVista: 2 });
  /* só o card do gráfico: a tabela abaixo lista as 10 últimas de todas as
     semanas, e 82.4 aparece nela de propósito */
  const g = comOutra.slice(comOutra.indexOf("Peso na semana"),
    comOutra.indexOf("Últimos registros"));
  assert.match(comOutra, /<h2>Peso na semana 2<\/h2>/);
  assert.equal((g.match(/<circle/g) || []).length, 2, "só as da semana 2");
  assert.ok(!g.includes(">82.4<"), "a semana 1 não entra");
});

test("diário: com uma pesagem só na semana não há gráfico", async () => {
  const h = await comPesos([SEMANA1[0]]);
  assert.doesNotMatch(h, /Peso na semana/, "um ponto não mostra direção nenhuma");
  assert.match(h, /Últimos registros/, "mas a tabela continua");
});

/* `<p>` dentro de `<table>` é adotado para fora pelo navegador: a dica
   aparecia ACIMA da tabela, e só o print mostrou. */
test("diário: a dica da tabela vem depois dela, não dentro", async () => {
  const h = await comPesos(SEMANA1);
  const tab = h.slice(h.indexOf("Últimos registros"));
  const fecha = tab.indexOf("</table>"), dica = tab.indexOf("Para corrigir");
  /* As duas presenças são afirmadas antes da ordem: com `indexOf` devolvendo
     -1, "antes de" passa justamente quando a tag sumiu. */
  assert.ok(fecha >= 0, "a tabela fecha");
  assert.ok(dica >= 0, "a dica existe");
  assert.ok(fecha < dica, "e a tabela fecha antes de a dica começar");
});
