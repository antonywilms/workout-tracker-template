/* Autosave do treino.

   O pedido: gravar enquanto o usuário preenche, marcando o treino como feito
   se houver algum valor não zero, e deixando desmarcado se não houver — para
   ele não precisar lembrar de apertar Salvar antes de trocar de aba.

   O par disso é a sessão anterior virar placeholder em vez de valor. Enquanto
   os campos vinham pré-preenchidos, "tem valor não zero" era verdade só de
   abrir a tela, e o treino se marcaria sozinho sem ninguém treinar. Esse é o
   teste mais importante daqui. */

import test from "node:test";
import assert from "node:assert/strict";
import { carregaApp, leHtml, HOJE, puro } from "./harness.mjs";

const ANTERIOR = {
  data: "2026-11-23", treino: "A", semana: 1, foco: "Peito + Ombro anterior + Tríceps",
  ex: [
    { nome: "Supino reto com barra", bm: true, sets: [{ r: "8", c: "50" }], rir: "0" },
    { nome: "Supino inclinado na barra ou smith", bm: false, sets: [{ r: "10", c: "30" }], rir: "2" },
    { nome: "Crucifixo máquina ou crossover", bm: false, sets: [{ r: "15", c: "60" }], rir: "2" },
    { nome: "Desenvolvimento halteres sentado", bm: true, sets: [{ r: "10", c: "22" }], rir: "1" },
    { nome: "Elevação lateral halteres", bm: false, sets: [{ r: "15", c: "10" }], rir: "1" },
    {
      nome: "Bi-set: tríceps corda + testa", bm: false,
      bi: ["Tríceps polia corda", "Tríceps testa halteres"],
      sets: [{ r: "12", c: "50" }], sets2: [{ r: "10", c: "15" }], rir: "0",
    },
  ],
};

async function naTela(treinos = [ANTERIOR]) {
  const app = carregaApp({ dadosDb: { treinos, peso: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  await app.viewTreino("A");
  return app;
}

/* Só o documento de HOJE interessa: o fixture já traz a sessão de 23/11. */
const marcado = (app) => !!app.gravado("treinos")[HOJE + "_A"];
const docHoje = (app) => app.gravado("treinos")[HOJE + "_A"];
const campo = (app, sel) => app.inputs(sel)[0];

/* ---------- temRegistro: a regra, isolada ---------- */

test("temRegistro: valor não zero marca o treino", () => {
  assert.equal(app0().temRegistro([{ v: "10" }]), true);
  assert.equal(app0().temRegistro([{ v: "" }, { v: "0" }, { v: "12" }]), true);
});

test("temRegistro: vazio e zero não marcam", () => {
  const a = app0();
  assert.equal(a.temRegistro([]), false);
  assert.equal(a.temRegistro([{ v: "" }, { v: "   " }]), false);
  assert.equal(a.temRegistro([{ v: "0" }, { v: "0,0" }]), false,
    "zero é 'não fiz', não 'fiz zero'");
});

let _a0 = null;
function app0() {
  if (!_a0) _a0 = carregaApp();
  return _a0;
}

/* ---------- o caso que motivou o redesenho ---------- */

test("abrir o treino com sessão anterior NÃO marca nada sozinho", async () => {
  const app = await naTela();
  assert.equal(app.temRegistro(puro(app.camposTreino())), false,
    "os campos são placeholder, não valor: nada foi digitado");
  await app.flushAuto();
  assert.equal(marcado(app), false, "e nada foi gravado para hoje");
});

/* ---------- gravar enquanto preenche ---------- */

test("digitar um valor grava sozinho, sem apertar Salvar", async () => {
  const app = await naTela();
  campo(app, 'input[data-e="0"][data-b="0"][data-s="0"][data-f="r"]').digita("12");
  await app.flushAuto();

  assert.equal(marcado(app), true, "gravou com o id do dia");
  const doc = docHoje(app);
  assert.equal(doc.ex[0].sets[0].r, "12");
  assert.equal(doc.treino, "A");
});

test("apagar tudo desmarca o treino de novo", async () => {
  const app = await naTela();
  const alvo = campo(app, 'input[data-e="0"][data-b="0"][data-s="0"][data-f="r"]');
  alvo.digita("12");
  await app.flushAuto();
  assert.equal(marcado(app), true, "estava marcado");

  alvo.digita("");
  await app.flushAuto();
  assert.equal(marcado(app), false, "sem valor nenhum, o treino some do registro");
});

test("zero não marca o treino", async () => {
  const app = await naTela();
  campo(app, 'input[data-e="0"][data-b="0"][data-s="0"][data-f="r"]').digita("0");
  await app.flushAuto();
  assert.equal(marcado(app), false, "0 repetições é 'não fiz'");
});

test("observação sozinha não marca o treino", async () => {
  const app = await naTela();
  campo(app, "#obs").digita("ombro doendo, não treinei");
  await app.flushAuto();
  assert.equal(marcado(app), false,
    "texto não é série: só número não zero conta como treino feito");
});

/* ---------- trocar de aba não pode perder o que foi digitado ---------- */

test("trocar de aba grava o que estava pendente", async () => {
  const app = await naTela();
  campo(app, 'input[data-e="0"][data-b="0"][data-s="0"][data-f="r"]').digita("9");

  app.limpaNavegacao();           // é o que a navbar chama ao trocar de aba
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(marcado(app), true,
    "sem isto, o último valor digitado se perderia — a fricção que o autosave veio tirar");
});

/* ---------- o botão "usar" ---------- */

test("usar: escreve de verdade os valores da sessão anterior", async () => {
  const app = await naTela();
  assert.equal(campo(app, 'input[data-e="0"][data-b="0"][data-s="0"][data-f="r"]').value, "",
    "antes de tocar, o campo está vazio");

  await app.clicaNa('[data-usa="0"]');
  assert.equal(campo(app, 'input[data-e="0"][data-b="0"][data-s="0"][data-f="r"]').value, "8",
    "agora é valor de verdade");

  await app.flushAuto();
  const doc = docHoje(app);
  assert.ok(doc, "e isso marca o treino como feito");
  assert.equal(doc.ex[0].sets[0].c, "50");
});

test("usar: mexe só no exercício do botão", async () => {
  const app = await naTela();
  await app.clicaNa('[data-usa="0"]');
  assert.equal(campo(app, 'input[data-e="1"][data-b="0"][data-s="0"][data-f="r"]').value, "",
    "o exercício 2 continua vazio");
});

/* O "usar" é por campo, não pela tela. Antes, salvar qualquer coisa hoje
   fazia a referência sumir de TODOS os exercícios — inclusive dos que ainda
   nem tinham sido abertos — e não voltava mais, porque o documento de hoje
   passa a existir para sempre. */
test("treino salvo hoje: o que foi digitado vem como valor, não como cinza", async () => {
  const app = await naTela([ANTERIOR, { ...ANTERIOR, data: HOJE }]);
  assert.match(app.viewHtml, /value="8"/, "os valores de hoje são seus, vêm preenchidos");
  const cheio = app.inputs('input[data-e="0"][data-s="0"][data-f="r"]')[0];
  assert.equal(cheio.value, "8");
  assert.equal(cheio.dataset.prev, undefined,
    "campo com valor de hoje não carrega a referência da semana passada");
});

test("treino salvo hoje: campo ainda vazio continua com cinza e com 'usar'", async () => {
  /* Hoje só o primeiro exercício foi preenchido. */
  const soUm = { ...ANTERIOR, data: HOJE,
    ex: ANTERIOR.ex.map((e, i) => (i === 0 ? e : { ...e, sets: [], sets2: undefined, rir: "" })) };
  const app = await naTela([ANTERIOR, soUm]);
  assert.match(app.viewHtml, /data-usa=/,
    "sumir o 'usar' do treino inteiro por causa de um exercício preenchido era o bug");

  const vazio = app.inputs('input[data-e="1"][data-s="0"][data-f="r"]')[0];
  assert.equal(vazio.value, "", "o exercício 2 não foi tocado hoje");
  assert.ok(vazio.dataset.prev, "e mantém a referência da sessão anterior");
  assert.ok(vazio.classList.contains("prev"), "em cinza, como antes de salvar");
});

test("'usar' não sobrescreve o que já foi digitado hoje", async () => {
  const soUm = { ...ANTERIOR, data: HOJE,
    ex: ANTERIOR.ex.map((e, i) => (i === 0
      ? { ...e, sets: [{ r: "99", c: "99" }, ...(e.sets || []).slice(1)] }
      : { ...e, sets: [], sets2: undefined, rir: "" })) };
  const app = await naTela([ANTERIOR, soUm]);
  await app.clicaNa('[data-usa="0"]');
  const s1 = app.inputs('input[data-e="0"][data-s="0"][data-f="r"]')[0];
  assert.equal(s1.value, "99", "a série de hoje fica; repetir a semana passada seria perder treino");
});

/* ---------- nuvem de "salvo" por exercício ---------- */

const nuvemLigada = (app, i) => {
  const el = app.inputs(`[data-nv="${i}"]`)[0];
  assert.ok(el, `não existe nuvem do exercício ${i}`);
  return el.classList.contains("on");
};

test("exComRegistro: só exercício com série não zero conta", () => {
  const a = app0();
  assert.deepEqual(puro(a.exComRegistro({
    ex: [
      { sets: [{ r: "10", c: "40" }] },
      { sets: [{ r: "", c: "" }] },
      { sets: [{ r: "0", c: "0" }] },
      { sets: [], sets2: [{ r: "8", c: "20" }] },
      { sets: [], rir: "2" },
    ],
  })), [true, false, false, true, false], "RIR sozinho não é exercício feito");
});

test("a nuvem começa apagada e acende no exercício que foi salvo", async () => {
  const app = await naTela();
  assert.equal(nuvemLigada(app, 0), false, "nada salvo ainda");

  campo(app, 'input[data-e="0"][data-b="0"][data-s="0"][data-f="r"]').digita("10");
  campo(app, 'input[data-e="0"][data-b="0"][data-s="0"][data-f="c"]').digita("50");
  await app.flushAuto();

  assert.equal(nuvemLigada(app, 0), true, "o exercício 1 está salvo");
  assert.equal(nuvemLigada(app, 1), false, "o 2 não, e não pode acender junto");
});

test("a nuvem apaga quando o registro é desfeito", async () => {
  const app = await naTela();
  const alvo = campo(app, 'input[data-e="0"][data-b="0"][data-s="0"][data-f="r"]');
  alvo.digita("10");
  await app.flushAuto();
  assert.equal(nuvemLigada(app, 0), true);

  alvo.digita("");
  await app.flushAuto();
  assert.equal(nuvemLigada(app, 0), false, "sem registro, sem nuvem");
});

test("treino já salvo hoje abre com as nuvens acesas", async () => {
  const app = await naTela([ANTERIOR, { ...ANTERIOR, data: HOJE }]);
  assert.equal(nuvemLigada(app, 0), true, "veio salvo do banco");
});

/* ---------- o Voltar herdou o papel do Salvar ---------- */

test("Voltar grava o que estava pendente antes de sair", async () => {
  const app = await naTela();
  campo(app, 'input[data-e="0"][data-b="0"][data-s="0"][data-f="r"]').digita("11");

  await app.clica("#back");     // o único botão do rodapé hoje

  assert.equal(marcado(app), true,
    "sem o flush aqui, sair pelo Voltar logo após digitar perderia o último valor");
  assert.equal(docHoje(app).ex[0].sets[0].r, "11");
});

test("a tela do treino não tem mais botão Salvar", async () => {
  const app = await naTela();
  assert.doesNotMatch(app.viewHtml, /id="save"/,
    "o autosave tornou o Salvar redundante");
  assert.match(app.viewHtml, /id="back"/);
});

test("a nuvem é um SVG de contorno, não emoji", () => {
  const html = leHtml();
  assert.match(html, /class="nv\$\{[^}]*\}" data-nv="\$\{i\}"[^>]*><svg/,
    "emoji do sistema vem chapado e colorido: tem que ser SVG");
  assert.match(html, /\.nv svg\{[^}]*width:17px/);
  assert.match(html, /<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"/,
    "fill:none é o que faz ser contorno; currentColor acompanha claro e escuro");
  const codigo = html.replace(/\/\*[\s\S]*?\*\//g, "");   // sem comentários
  assert.doesNotMatch(codigo, /☁/, "o emoji não pode voltar ao markup");
});

/* =========================================================
   Tri-set: o terceiro bloco grava em sets3
   ========================================================= */
/* Acha o conjunto de 3 no plano em vez de supor qual treino o tem: quem
   adaptar o app troca os treinos inteiros. Sem nenhum, o teste se declara
   sem objeto — é o plano que não exercita o caminho, não o código. */
function achaNoPlano(TREINOS, cond) {
  for (const L of Object.keys(TREINOS)) {
    const i = TREINOS[L].ex.findIndex(cond);
    if (i >= 0) return { L, i, e: TREINOS[L].ex[i] };
  }
  return null;
}

test("tri-set: o terceiro bloco é gravado em sets3", async (t) => {
  const app = carregaApp({ dadosDb: { treinos: [], peso: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  const alvo = achaNoPlano(puro(app.TREINOS), (e) => e.bi && e.bi.length === 3);
  if (!alvo) return t.skip("este plano não tem tri-set");
  const { L, i } = alvo;
  await app.viewTreino(L);
  app.inputs(`[data-e="${i}"][data-b="0"][data-s="0"][data-f="r"]`)[0].digita("12");
  app.inputs(`[data-e="${i}"][data-b="2"][data-s="0"][data-f="r"]`)[0].digita("50");
  await app.flushAuto();
  const ex = app.gravado("treinos")[HOJE + "_" + L].ex[i];
  assert.equal(ex.sets[0].r, "12");
  assert.equal(ex.sets3[0].r, "50", "sem sets3 o terceiro lado do tri-set se perdia ao salvar");
  assert.equal(ex.sets3[0].c, "", "o bloco sem carga grava o campo vazio, não um peso inventado");
  assert.equal(ex.bi.length, 3, "os três nomes viajam no documento");
});

test("tri-set: só o terceiro bloco preenchido já marca o treino", async (t) => {
  const app = carregaApp({ dadosDb: { treinos: [], peso: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  const alvo = achaNoPlano(puro(app.TREINOS), (e) => e.sc);
  if (!alvo) return t.skip("este plano não tem bloco sem carga");
  const { L, i, e } = alvo;
  await app.viewTreino(L);
  app.inputs(`[data-e="${i}"][data-b="${e.sc[0]}"][data-s="0"][data-f="r"]`)[0].digita("45");
  await app.flushAuto();
  const doc = app.gravado("treinos")[HOJE + "_" + L];
  assert.ok(doc, "a prancha sozinha é exercício feito");
  assert.deepEqual(puro(app.exComRegistro(doc))[i], true);
});
