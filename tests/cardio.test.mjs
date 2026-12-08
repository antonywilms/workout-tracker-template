import test from "node:test";
import assert from "node:assert/strict";
import { carregaApp, puro } from "./harness.mjs";

const app = carregaApp();
const { META_CARDIO, COR_TIPO } = app;

const REGISTROS = [
  { data: "2026-11-30", semana: 1, tipo: "Bike", min: 35 },
  { data: "2026-12-02", semana: 1, tipo: "Bike", min: 40 },
  { data: "2026-12-05", semana: 1, tipo: "Tênis", min: 60 },
  { data: "2026-12-08", semana: 2, tipo: "Bike", min: 35 },
  { data: "2026-12-10", semana: 2, tipo: "Corrida", min: 25 },
];

/* =========================================================
   agregaCardio() — base do resumo e do histórico
   ========================================================= */
test("agregaCardio: soma por semana e por tipo", () => {
  const por = puro(app.agregaCardio(REGISTROS));
  assert.equal(por[1].total, 135);
  assert.equal(por[1].Bike, 75);
  assert.equal(por[1]["Tênis"], 60);
  assert.equal(por[1].n, 3, "conta as sessões");
  assert.equal(por[2].total, 60);
  assert.equal(por[2].Bike, 35);
});

test("agregaCardio: tipo desconhecido cai em Outro", () => {
  const por = puro(app.agregaCardio(REGISTROS));
  assert.equal(por[2].Outro, 25, "'Corrida' não é um tipo do app");
  assert.equal(por[2]["Tênis"], 0);
});

test("agregaCardio: ignora registros inválidos sem quebrar", () => {
  const por = puro(app.agregaCardio([
    null, undefined, {}, { tipo: "Bike", min: 30 },   // sem semana
    { semana: 3, tipo: "Bike" },                       // sem min
  ]));
  assert.deepEqual(Object.keys(por), ["3"]);
  assert.equal(por[3].total, 0, "min ausente conta como zero");
});

test("agregaCardio: lista vazia devolve objeto vazio", () => {
  assert.deepEqual(puro(app.agregaCardio([])), {});
  assert.deepEqual(puro(app.agregaCardio(null)), {});
});

/* =========================================================
   Metas
   ========================================================= */
test("meta de cardio: total bate com a soma das partes", () => {
  assert.equal(META_CARDIO.Bike + META_CARDIO["Tênis"], META_CARDIO.total,
    "o total da semana é a soma das metas por tipo");
});

test("toda cor de tipo está definida", () => {
  for (const t of ["Bike", "Tênis", "Outro"]) {
    assert.match(COR_TIPO[t], /^#[0-9A-Fa-f]{6}$/, `cor de ${t} inválida`);
  }
});

/* =========================================================
   anel() — SVG de progresso
   ========================================================= */
test("anel: dashoffset vai de circunferência cheia a zero", () => {
  const C = 2 * Math.PI * 52;
  const off = (h) => Number(h.match(/stroke-dashoffset="([\d.]+)"/)[1]);
  assert.ok(Math.abs(off(app.anel(0, "0%", "")) - C) < 0.5, "0% = anel vazio");
  assert.ok(Math.abs(off(app.anel(1, "100%", ""))) < 0.5, "100% = anel cheio");
  assert.ok(Math.abs(off(app.anel(0.5, "50%", "")) - C / 2) < 0.5);
});

test("anel: satura acima de 100% e abaixo de 0", () => {
  const off = (h) => Number(h.match(/stroke-dashoffset="([\d.]+)"/)[1]);
  assert.ok(off(app.anel(2.5, "250%", "")) < 0.5, "não passa de cheio");
  const C = 2 * Math.PI * 52;
  assert.ok(Math.abs(off(app.anel(-1, "", "")) - C) < 0.5, "não fica negativo");
});

test("anel: fica verde ao bater a meta", () => {
  assert.match(app.anel(0.8, "80%", ""), /stroke="var\(--accent\)"/);
  assert.match(app.anel(1, "100%", ""), /stroke="var\(--ok\)"/);
});

test("anel: escapa os rótulos", () => {
  assert.doesNotMatch(app.anel(0.5, "<script>", "<b>"), /<script>|<b>/);
});

/* =========================================================
   barraMeta()
   ========================================================= */
test("barraMeta: largura proporcional e marca de meta batida", () => {
  assert.match(app.barraMeta("Bike", 52, 105, "#C2410C"), /width:50%/);
  const cheia = app.barraMeta("Bike", 105, 105, "#C2410C");
  assert.match(cheia, /width:100%/);
  assert.match(cheia, /✓/);
});

test("barraMeta: não ultrapassa 100% nem quebra sem meta", () => {
  assert.match(app.barraMeta("Bike", 300, 105, "#C2410C"), /width:100%/);
  const semMeta = app.barraMeta("Outro", 25, 0, "#888780");
  assert.match(semMeta, /width:0%/);
  assert.doesNotMatch(semMeta, /\/ 0 min/, "não mostra meta zero");
});

/* =========================================================
   semanasHistorico() — quais semanas a faixa mostra
   ========================================================= */
test("semanasHistorico: sempre começa na semana 1", () => {
  assert.deepEqual(puro(app.semanasHistorico({}, 4)), [1, 2, 3, 4],
    "na semana 4 o histórico mostra as 4, não só a corrente");
  assert.deepEqual(puro(app.semanasHistorico({}, 1)), [1]);
});

test("semanasHistorico: estende até a última semana com registro", () => {
  assert.deepEqual(puro(app.semanasHistorico({ 3: {}, 6: {} }, 2)), [1, 2, 3, 4, 5, 6],
    "registro adiantado estende a faixa, e as semanas sem dado continuam na lista");
});

test("semanasHistorico: tolera entradas vazias", () => {
  assert.deepEqual(puro(app.semanasHistorico(null, null)), [1]);
  assert.deepEqual(puro(app.semanasHistorico({}, 0)), [1]);
});

/* =========================================================
   Renderização da aba
   ========================================================= */
async function comCardio(registros) {
  const a = carregaApp({ dadosDb: { cardio: registros, treinos: [], peso: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  await a.viewCardio();
  return a.viewHtml;
}

test("viewCardio: mostra anel, barras por tipo e sessões da semana", async () => {
  const h = await comCardio(REGISTROS.filter((r) => r.semana === 1));
  assert.match(h, /<svg/, "anel de progresso");
  assert.match(h, new RegExp(`135 / ${META_CARDIO.total} min`));
  assert.match(h, new RegExp(`75 / ${META_CARDIO.Bike} min`), "barra da bike");
  assert.match(h, /60 \/ 60 min/, "barra do tênis");
  assert.match(h, /30\/11/, "sessão listada");
});

test("viewCardio: histórico tem uma linha por semana decorrida", async () => {
  const h = await comCardio(REGISTROS);
  assert.match(h, /Histórico/);
  assert.match(h, /S1/);
  const linhas = (h.match(/class="wk/g) || []).length;
  assert.equal(linhas, puro(app.semanasHistorico(app.agregaCardio(REGISTROS), app.semana())).length,
    "uma linha por semana da faixa");
  assert.match(h, new RegExp(`meta ${META_CARDIO.total} min`), "legenda");
});

test("viewCardio: barra do histórico é empilhada por tipo", async () => {
  const h = await comCardio(REGISTROS.filter((r) => r.semana === 1));
  const linha = h.match(/<span class="tk">(.*?)<\/span>/s);
  assert.ok(linha, "faixa do histórico não encontrada");
  assert.ok((linha[1].match(/<i /g) || []).length >= 2,
    "semana 1 tem bike e tênis: dois segmentos");
});

test("viewCardio: resumo do ciclo soma todas as semanas", async () => {
  const h = await comCardio(REGISTROS);
  assert.match(h, /min no ciclo/);
  assert.match(h, />195</, "135 da semana 1 + 60 da semana 2");
  assert.match(h, />110</, "bike acumulada: 75 + 35");
  assert.match(h, />5</, "5 sessões");
});

test("viewCardio: sem nenhum registro, renderiza o estado zerado", async () => {
  const h = await comCardio([]);
  assert.match(h, new RegExp(`0 / ${META_CARDIO.total} min`));
  assert.match(h, new RegExp(`Faltam ${META_CARDIO.total} min`));
  assert.match(h, /sessão\(ões\) de bike/);
  assert.doesNotMatch(h, /NaN|undefined/);
});

test("viewCardio: ao bater a meta, troca a mensagem", async () => {
  const h = await comCardio([{ data: "2026-11-30", semana: 1, tipo: "Bike", min: 200 }]);
  assert.match(h, /Meta da semana batida/);
  assert.doesNotMatch(h, /Faltam/);
});

test("viewCardio: atalhos de minutos aparecem", async () => {
  const h = await comCardio([]);
  for (const m of puro(app.ATALHOS_MIN)) {
    assert.match(h, new RegExp(`data-min="${m}"`), `atalho de ${m} min sumiu`);
  }
});

/* =========================================================
   Semana nova, histórico cheio

   Na virada da semana 1 para a 2 o "Histórico" com S1 = 182 min
   foi lido como se fosse o total da semana corrente, que ainda
   estava zerada. A tela estava certa; o rótulo é que não dizia
   de que período ele falava.
   ========================================================= */
async function naSemana2() {
  const a = carregaApp({
    agora: "2026-12-07T09:00:00Z",                    // segunda da semana 2
    dadosDb: {
      cardio: [
        { data: "2026-11-30", min: 30, semana: 1, tipo: "Bike" },
        { data: "2026-12-01", min: 120, semana: 1, tipo: "Tênis" },
        { data: "2026-12-06", min: 32, semana: 1, tipo: "Bike" },
      ],
      treinos: [], peso: [], dieta: [],
    },
  });
  await new Promise((r) => setTimeout(r, 0));
  await a.viewCardio();
  return a.viewHtml;
}

test("semana nova: o anel zera e a meta volta cheia", async () => {
  const h = await naSemana2();
  assert.match(h, /Semana 2 · atual/);
  assert.match(h, new RegExp(`0 / ${META_CARDIO.total} min`), "o acumulado da semana recomeça");
  assert.match(h, new RegExp(`0 / ${META_CARDIO.Bike} min`), "e a barra da bike também");
  assert.match(h, new RegExp(`Faltam ${META_CARDIO.total} min`));
  assert.doesNotMatch(h, /Sessões da semana/, "ainda não há sessão nesta semana");
});

test("semana nova: o histórico guarda o fechamento da semana anterior", async () => {
  const h = await naSemana2();
  const hist = h.slice(h.indexOf("Histórico"));
  assert.match(hist, /S1<\/span>[\s\S]*?>182</, "S1 fecha em 182 min");
  assert.match(hist, /S2<\/span>[\s\S]*?>—</, "e S2 começa vazia");
});

/* O rótulo é a correção: "Histórico" sozinho lê como "histórico desta
   semana", e aí 182 ao lado de um anel zerado parece contradição. */
test("os blocos do cardio dizem de que período falam", async () => {
  const h = await naSemana2();
  assert.match(h, /<h2>Histórico do ciclo<\/h2>/,
    "o histórico precisa dizer que é do ciclo, não da semana");
  assert.match(h, /não zeram quando vira a semana/,
    "e explicar que são totais fechados");
  assert.match(h, /<h2>Acumulado do ciclo<\/h2>/,
    "o card de totais não pode ficar sem título embaixo do histórico");
  assert.ok(h.indexOf("Histórico do ciclo") > h.indexOf("Semana 2 · atual"),
    "o da semana vem primeiro, o do ciclo depois");
});

test("acumulado do ciclo: bike e tênis aparecem separados", async () => {
  const h = await naSemana2();
  const bloco = h.slice(h.indexOf("Acumulado do ciclo"));
  assert.match(bloco, />182</, "total do ciclo");
  assert.match(bloco, />62<[\s\S]*?de bike/, "62 min de bike");
  assert.match(bloco, />120<[\s\S]*?de tênis/, "e os 120 de tênis, que antes não apareciam");
  assert.match(bloco, />3<[\s\S]*?sessões/);
  assert.match(bloco, new RegExp(COR_TIPO["Tênis"]), "com a mesma cor do tênis no resto da aba");
});
