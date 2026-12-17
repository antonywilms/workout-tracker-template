import test from "node:test";
import assert from "node:assert/strict";
import { carregaApp, puro, HOJE } from "./harness.mjs";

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

/* =========================================================
   "Outro": o campo do nome do exercício
   ========================================================= */
async function abaCardio(est = {}, dados = {}, agora) {
  const a = carregaApp({ dadosDb: { treinos: [], peso: [], cardio: [], dieta: [], bio: [], ...dados },
    ...(agora ? { agora } : {}) });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "cardio", cardioEdit: null, cardioTipo: "Bike", ...est });
  await a.viewCardio();
  return a;
}

test("Outro: o campo do nome vem escondido e aparece ao escolher Outro", async () => {
  const a = await abaCardio();
  const campo = () => a.inputs("#cn")[0];
  assert.ok(campo(), "o campo fica sempre no DOM");
  assert.equal(campo().style.display, "none", "escondido com Bike selecionada");
  await a.clicaNa('.chip[data-t="Outro"]');
  assert.equal(campo().style.display, "block", "visível depois de escolher Outro");
  await a.clicaNa('.chip[data-t="Bike"]');
  assert.equal(campo().style.display, "none", "e volta a esconder");
});

test("Outro: escolher o tipo não apaga os minutos já digitados", async () => {
  const a = await abaCardio();
  a.inputs("#cm")[0].value = "40";
  await a.clicaNa('.chip[data-t="Outro"]');
  assert.equal(a.inputs("#cm")[0].value, "40",
    "o chip não pode re-renderizar a tela por baixo do que foi digitado");
});

test("Outro: sem nome não grava", async () => {
  const a = await abaCardio();
  await a.clicaNa('.chip[data-t="Outro"]');
  a.inputs("#cm")[0].value = "30";
  a.inputs("#cn")[0].value = "   ";
  await a.clica("#cs");
  assert.equal(Object.keys(a.gravado("cardio")).length, 0,
    '"Outro" sem nome vira uma linha que não diz nada três semanas depois');
});

test("Outro: o nome é gravado e aparece no lugar do tipo", async () => {
  const a = await abaCardio();
  await a.clicaNa('.chip[data-t="Outro"]');
  a.inputs("#cm")[0].value = "30";
  a.inputs("#cn")[0].digita("Natação");
  await a.clica("#cs");
  const docs = Object.values(a.gravado("cardio"));
  assert.equal(docs.length, 1);
  assert.equal(docs[0].nome, "Natação");
  assert.equal(docs[0].tipo, "Outro", "o tipo continua Outro: é dele que saem a cor e a agregação");
  assert.match(a.viewHtml, /Natação/, "a tabela mostra o nome, não um 'Outro' mudo");
});

test("Outro: Bike e Tênis não ganham campo de nome no documento", async () => {
  const a = await abaCardio();
  a.inputs("#cm")[0].value = "30";
  await a.clica("#cs");
  const doc = Object.values(a.gravado("cardio"))[0];
  assert.equal(doc.nome, undefined, "campo opcional não entra vazio em documento de Bike");
});

/* =========================================================
   Cores por tipo
   ========================================================= */
test("cores: bike tem cor própria, diferente do laranja do app", async () => {
  const a = await abaCardio();
  const laranja = /^#c2410c$/i;
  assert.ok(!laranja.test(COR_TIPO.Bike),
    "bike na cor de destaque do app se confunde com o treino na tira");
  assert.notEqual(COR_TIPO.Bike, COR_TIPO["Tênis"]);
  assert.notEqual(COR_TIPO.Bike, COR_TIPO.Outro);
});

test("cores: o chip do tipo selecionado usa a cor daquele tipo", async () => {
  const a = await abaCardio();
  const chip = (t) => a.inputs(`.chip[data-t="${t}"]`)[0];
  assert.equal(chip("Bike").style.background, COR_TIPO.Bike, "Bike já vem selecionada");
  assert.ok(!chip("Tênis").style.background, "o não selecionado fica sem cor de fundo");
  await a.clicaNa('.chip[data-t="Tênis"]');
  assert.equal(chip("Tênis").style.background, COR_TIPO["Tênis"]);
  assert.ok(!chip("Bike").style.background, "e o anterior perde a cor");
});

test("Outro: editar uma sessão preserva o nome", async () => {
  const sessao = { _id: "2026-11-30_Outro_zzz", data: "2026-11-30", semana: 1,
    tipo: "Outro", min: 25, nome: "Natação", ts: 1 };
  const a = await abaCardio({ cardioEdit: { ...sessao }, cardioTipo: "Outro" },
    { cardio: [{ ...sessao }] });
  assert.equal(a.inputs("#cn")[0].value, "Natação",
    "o campo do nome abre preenchido, senão editar os minutos apaga o nome");
  a.inputs("#cm")[0].value = "35";
  await a.clica("#cs");
  const doc = Object.values(a.gravado("cardio")).find((x) => x.min === 35);
  assert.equal(doc.nome, "Natação", "o nome sobrevive à edição");
});

/* =========================================================
   Sigla: a inicial do nome quando o tipo é "Outro"
   ========================================================= */
test("siglaCardio: tipos fixos têm letra fixa", () => {
  assert.equal(app.siglaCardio({ tipo: "Bike" }), app.SIGLA_CARDIO.Bike);
  assert.equal(app.siglaCardio({ tipo: "Tênis" }), app.SIGLA_CARDIO["Tênis"]);
});

test("siglaCardio: Outro usa a inicial do nome", () => {
  assert.equal(app.siglaCardio({ tipo: "Outro", nome: "Natação" }), "N");
  assert.equal(app.siglaCardio({ tipo: "Outro", nome: "yoga" }), "Y",
    "sempre maiúscula, para alinhar com a letra do treino");
  assert.equal(app.siglaCardio({ tipo: "Outro", nome: "  corrida" }), "C");
});

test("siglaCardio: sem nome, ou tipo desconhecido, cai em O", () => {
  assert.equal(app.siglaCardio({ tipo: "Outro" }), app.SIGLA_CARDIO.Outro);
  assert.equal(app.siglaCardio({ tipo: "Outro", nome: "   " }), app.SIGLA_CARDIO.Outro);
  assert.equal(app.siglaCardio({ tipo: "Caminhada" }), app.SIGLA_CARDIO.Outro,
    "tipo fora do mapa nunca deixa a célula em branco");
});

test("home: a inicial do nome aparece na tira, e duas atividades não se somam", async () => {
  const a = carregaApp({
    dadosDb: {
      treinos: [], peso: [], dieta: [], bio: [],
      cardio: [
        { data: "2026-11-30", semana: 1, tipo: "Outro", nome: "Natação", min: 40 },
        { data: "2026-12-01", semana: 1, tipo: "Outro", nome: "Natação", min: 30 },
        { data: "2026-12-01", semana: 1, tipo: "Outro", nome: "Yoga", min: 20 },
      ],
    },
  });
  await new Promise((r) => setTimeout(r, 0));
  await a.viewHome();
  const cels = a.viewHtml.match(/<div class="bx[^"]*"[^>]*>[\s\S]*?<\/div>/g) || [];
  const seg = cels.find((c) => c.includes("30/11") || c.includes("Seg")) || a.viewHtml;
  const sg = (c) => (c.match(/<i class="sg"[^>]*>(.)<\/i>/g) || []).map((x) => x.slice(-5, -4));
  const seg2 = a.viewHtml.split('data-dia="2026-11-30"')[1].split("</button>")[0];
  const ter = a.viewHtml.split('data-dia="2026-12-01"')[1].split("</button>")[0];
  assert.deepEqual(sg(seg2), ["N"], "a natação entra como N, não como O");
  assert.deepEqual(sg(ter), ["N", "Y"],
    "atividades diferentes no mesmo dia aparecem as duas, a mesma duas vezes não repete");
  assert.match(seg2, new RegExp(`color:${COR_TIPO.Outro}">N<`), "na cor do 'outro'");
  assert.ok(seg);
});

test("home: a legenda explica que a inicial é do 'outro', e mostra a cor dele", async () => {
  const a = carregaApp({ dadosDb: { treinos: [], peso: [], cardio: [], dieta: [], bio: [] } });
  await new Promise((r) => setTimeout(r, 0));
  await a.viewHome();
  assert.match(a.viewHtml, new RegExp(COR_TIPO.Outro.replace("#", "#") + '"><\\/i>outro'),
    "sem a cor na legenda, a célula roxa não se explica");
  assert.match(a.viewHtml, /inicial = outro/);
});

test("cores: Outro tem cor própria, não o cinza nem a de outro tipo", async () => {
  assert.notEqual(COR_TIPO.Outro, COR_TIPO.Bike);
  assert.notEqual(COR_TIPO.Outro, COR_TIPO["Tênis"]);
  assert.ok(!/^#8{1,2}8/.test(COR_TIPO.Outro),
    "cinza não é cor de tipo: a célula não se distinguia do dia vazio");
});

/* =========================================================
   O dia da sessão é escolhido, não é sempre hoje
   ========================================================= */
const NA_SEMANA_2 = "2026-12-09T12:00:00Z";

test("cardio: o formulário tem campo de data, limitado a hoje", async () => {
  const a = await abaCardio();
  const hoje = puro(a.hoje());
  assert.match(a.viewHtml, new RegExp(`id="cd" type="date" value="${hoje}" max="${hoje}"`),
    "abre no dia de hoje e não deixa escolher o futuro");
});

test("cardio: salvar grava no dia escolhido, com a semana daquele dia", async () => {
  const a = await abaCardio({}, {}, NA_SEMANA_2);
  const hoje = puro(a.hoje()), outro = "2026-12-06";
  assert.notEqual(puro(a.semana(outro)), puro(a.semana(hoje)),
    "o fixture precisa de dois dias em semanas diferentes");
  a.inputs("#cd")[0].value = outro;
  a.inputs("#cm")[0].value = "45";
  await a.clica("#cs");
  const docs = Object.entries(a.gravado("cardio"));
  assert.equal(docs.length, 1);
  const [id, doc] = docs[0];
  assert.ok(id.startsWith(outro + "_"), "a data entra no id do documento");
  assert.equal(doc.data, outro, "e no campo data");
  assert.equal(doc.semana, puro(a.semana(outro)),
    "a semana é a do dia pedalado — a de hoje falsearia o resumo da semana");
});

test("cardio: dia no futuro não grava", async () => {
  const a = await abaCardio();
  a.inputs("#cd")[0].value = "2026-12-25";
  a.inputs("#cm")[0].value = "45";
  await a.clica("#cs");
  assert.equal(Object.keys(a.gravado("cardio")).length, 0);
});

test("cardio: na edição o campo abre no dia da sessão", async () => {
  const sessao = { _id: "2026-11-29_Bike_zzz", data: "2026-11-29", semana: 1,
    tipo: "Bike", min: 30, ts: 1 };
  const a = await abaCardio({ cardioEdit: { ...sessao }, cardioTipo: "Bike" },
    { cardio: [{ ...sessao }] });
  assert.equal(a.inputs("#cd")[0].value, "2026-11-29",
    "editar uma sessão antiga não pode trazer a data de hoje por baixo");
});

test("cardio: mudar a data na edição move o registro, sem duplicar", async () => {
  const sessao = { _id: "2026-11-29_Bike_zzz", data: "2026-11-29", semana: 1,
    tipo: "Bike", min: 30, ts: 1 };
  const a = await abaCardio({ cardioEdit: { ...sessao }, cardioTipo: "Bike" },
    { cardio: [{ ...sessao }] });
  a.inputs("#cd")[0].value = HOJE;
  await a.clica("#cs");
  const g = a.gravado("cardio");
  assert.equal(g["2026-11-29_Bike_zzz"], undefined, "o registro antigo tem que sumir");
  const novos = Object.values(g);
  assert.equal(novos.length, 1, "exatamente um registro, não dois");
  assert.equal(novos[0].data, HOJE);
  assert.equal(novos[0].semana, puro(a.semana(HOJE)), "a semana acompanha a data");
});

test("cardio: a tira escolhe o dia, inclusive em branco", async () => {
  const a = await abaCardio({}, { cardio: [
    { data: "2026-12-07", semana: 2, tipo: "Bike", min: 41 }] }, NA_SEMANA_2);
  const hoje = puro(a.hoje()), h = a.viewHtml;
  const passados = puro(a.diasDaSemana(2)).filter((x) => x <= hoje);
  assert.ok(passados.length >= 3, "o fixture precisa de mais de um dia passado");
  passados.forEach((x) => assert.match(h, new RegExp(`data-abre="${x}"`),
    `${x} precisa escolher a data, com ou sem registro`));
  assert.doesNotMatch(h, /data-abre="2026-12-13"/, "dia futuro da semana não abre");
  const branco = passados.find((x) => x !== "2026-12-07");
  await a.clicaNa(`[data-abre="${branco}"]`);
  assert.equal(a.inputs("#cd")[0].value, branco, "tocar no dia escreve a data no formulário");
});

test("cardio: escolher o dia não apaga os minutos já digitados", async () => {
  const a = await abaCardio({}, {}, NA_SEMANA_2);
  a.inputs("#cm")[0].value = "50";
  const dia = puro(a.diasDaSemana(2))[0];
  await a.clicaNa(`[data-abre="${dia}"]`);
  assert.equal(a.inputs("#cm")[0].value, "50", "a tira não pode re-renderizar o formulário");
});
