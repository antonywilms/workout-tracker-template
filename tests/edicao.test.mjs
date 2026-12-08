import test from "node:test";
import assert from "node:assert/strict";
import { carregaApp, puro } from "./harness.mjs";

const app0 = carregaApp();

/* =========================================================
   idDoc() — sem o id não dá para apagar nada
   ========================================================= */
test("idDoc: usa _id quando o documento veio do banco", () => {
  assert.equal(app0.idDoc("cardio", { _id: "2026-11-30_Bike_mx3t", data: "2026-11-30" }),
    "2026-11-30_Bike_mx3t");
});

test("idDoc: reconstrói pela convenção quando não há _id", () => {
  assert.equal(app0.idDoc("treinos", { data: "2026-11-30", treino: "A" }), "2026-11-30_A");
  assert.equal(app0.idDoc("peso", { data: "2026-11-30" }), "2026-11-30");
  assert.equal(app0.idDoc("bio", { data: "2026-11-30" }), "2026-11-30");
  assert.equal(app0.idDoc("dieta", { data: "2026-11-30" }), "2026-11-30");
});

test("idDoc: cardio sem _id não é reconstruível", () => {
  // o sufixo é aleatório de propósito, para permitir várias sessões no dia
  assert.equal(app0.idDoc("cardio", { data: "2026-11-30", tipo: "Bike" }), "2026-11-30");
});

test("idDoc: entrada vazia devolve null", () => {
  assert.equal(app0.idDoc("cardio", null), null);
  assert.equal(app0.idDoc("treinos", { data: "2026-11-30" }), null, "treino sem letra");
});

/* =========================================================
   norm() preserva o id vindo do banco
   ========================================================= */
test("norm: anexa _id a partir do envelope do documento", () => {
  const r = puro(app0.norm([{ id: "2026-11-30_Bike_abc", data: { tipo: "Bike", min: 30 } }]));
  assert.equal(r[0]._id, "2026-11-30_Bike_abc");
  assert.equal(r[0].tipo, "Bike");
});

test("norm: documento sem id continua funcionando", () => {
  const r = puro(app0.norm([{ tipo: "Bike", min: 30 }]));
  assert.equal(r[0].tipo, "Bike");
  assert.equal(r[0]._id, undefined);
});

/* =========================================================
   Cardio: editar e apagar
   ========================================================= */
const CARDIOS = [
  { _id: "2026-11-30_Bike_aaa", data: "2026-11-30", semana: 1, tipo: "Bike", min: 30, ts: 1 },
  { _id: "2026-11-30_Tênis_bbb", data: "2026-11-30", semana: 1, tipo: "Tênis", min: 60, ts: 2 },
];

async function comCardio(estado = {}) {
  const a = carregaApp({ dadosDb: { cardio: CARDIOS.map((c) => ({ ...c })), treinos: [], peso: [], dieta: [], bio: [] } });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "cardio", semanaVista: 1, cardioEdit: null, ...estado });
  await a.viewCardio();
  return a;
}

test("cardio: cada sessão tem botão de editar e de apagar", async () => {
  const a = await comCardio();
  const h = a.viewHtml;
  assert.equal((h.match(/data-ced=/g) || []).length, 2);
  assert.equal((h.match(/data-cdel=/g) || []).length, 2);
  assert.match(h, /data-cdel="2026-11-30_Bike_aaa"/);
});

test("cardio: apagar remove a sessão do armazenamento", async () => {
  const a = await comCardio();
  assert.ok(a.gravado("cardio")["2026-11-30_Bike_aaa"], "estava lá antes");
  await a.remover("cardio", "2026-11-30_Bike_aaa");
  const g = a.gravado("cardio");
  assert.equal(g["2026-11-30_Bike_aaa"], undefined, "sumiu");
  assert.ok(g["2026-11-30_Tênis_bbb"], "a outra sessão do dia continua");
});

/* O teste acima chama remover() direto — é a função pura. O bug relatado
   estava no CLIQUE: o handler passava por confirm(), que no iframe do Claude
   é bloqueado e devolve false, então o botão não fazia nada. Estes exercitam
   o caminho do usuário. */
test("cardio: o botão de apagar apaga de verdade", async () => {
  const a = await comCardio();
  assert.ok(a.gravado("cardio")["2026-11-30_Bike_aaa"], "estava lá antes");

  const acao = a.clicaNa('[data-cdel="2026-11-30_Bike_aaa"]');
  assert.match(a.perguntaAberta, /Apagar Bike de 30 min/, "pede confirmação");
  await a.responde(true);
  await acao;

  const g = a.gravado("cardio");
  assert.equal(g["2026-11-30_Bike_aaa"], undefined, "a sessão sumiu");
  assert.ok(g["2026-11-30_Tênis_bbb"], "a outra continua");
});

test("cardio: cancelar no diálogo não apaga nada", async () => {
  const a = await comCardio();
  const acao = a.clicaNa('[data-cdel="2026-11-30_Bike_aaa"]');
  await a.responde(false);
  await acao;
  assert.ok(a.gravado("cardio")["2026-11-30_Bike_aaa"], "continua lá");
  assert.equal(a.perguntaAberta, "", "o diálogo fechou");
});

/* O confirm() nativo não pode voltar em lugar nenhum: dentro do iframe ele
   devolve false em silêncio e o botão vira no-op. */
test("apagar nunca usa o confirm() nativo", async () => {
  const a = await comCardio();
  const acao = a.clicaNa('[data-cdel="2026-11-30_Bike_aaa"]');
  await a.responde(true);
  await acao;
  assert.equal(a.confirmNativo, 0,
    "confirm() é bloqueado no sandbox do artifact; use pergunta()");
});

test("trocar de aba cancela o diálogo aberto", async () => {
  const a = await comCardio();
  const acao = a.clicaNa('[data-cdel="2026-11-30_Bike_aaa"]');
  assert.notEqual(a.perguntaAberta, "", "diálogo aberto");

  a.limpaNavegacao();
  await acao;
  assert.equal(a.perguntaAberta, "", "o diálogo foi fechado");
  assert.ok(a.gravado("cardio")["2026-11-30_Bike_aaa"],
    "sair cancela: não pode apagar");
});

test("cardio: entrar em edição preenche o formulário com os valores da sessão", async () => {
  const a = await comCardio({ cardioEdit: CARDIOS[1], cardioTipo: "Tênis" });
  const h = a.viewHtml;
  assert.match(h, /Editando a sessão de 30\/11/);
  assert.match(h, /value="60"/, "minutos da sessão no campo");
  assert.match(h, /Salvar alteração/);
  assert.match(h, /Cancelar edição/);
});

test("cardio: fora do modo edição o formulário fica em branco", async () => {
  const a = await comCardio();
  assert.match(a.viewHtml, /Registrar sessão/);
  assert.doesNotMatch(a.viewHtml, /Cancelar edição/);
  assert.doesNotMatch(a.viewHtml, /Salvar alteração/);
});

test("cardio: salvar edição mantendo o tipo grava no mesmo id", async () => {
  const a = await comCardio({ cardioEdit: { ...CARDIOS[0] }, cardioTipo: "Bike" });
  a.inputs("#cm")[0].value = "45";
  await a.clica("#cs");
  const g = a.gravado("cardio");
  assert.ok(g["2026-11-30_Bike_aaa"], "o id original foi preservado");
  assert.equal(g["2026-11-30_Bike_aaa"].min, 45);
  assert.equal(Object.keys(g).length, 2,
    "as duas sessões do fixture continuam, sem duplicata");
});

test("cardio: trocar o tipo na edição move o registro e apaga o antigo", async () => {
  const a = await comCardio({ cardioEdit: { ...CARDIOS[0] }, cardioTipo: "Tênis" });
  a.inputs("#cm")[0].value = "50";
  await a.clica("#cs");
  const g = a.gravado("cardio");
  assert.equal(g["2026-11-30_Bike_aaa"], undefined, "o registro antigo tem que sumir");
  const novos = Object.values(g).filter((x) => x.tipo === "Tênis" && x.min === 50);
  assert.equal(novos.length, 1, "exatamente um registro novo");
  assert.equal(novos[0].data, "2026-11-30", "a data da sessão original é preservada");
});

test("cardio: edição rejeita minutos inválidos sem gravar", async () => {
  const a = await comCardio({ cardioEdit: { ...CARDIOS[0] }, cardioTipo: "Bike" });
  const antes = JSON.stringify(a.gravado("cardio"));
  a.inputs("#cm")[0].value = "0";
  await a.clica("#cs");
  assert.equal(JSON.stringify(a.gravado("cardio")), antes, "nada mudou");
});

/* =========================================================
   Treino, peso e bioimpedância: apagar
   ========================================================= */
test("treino: só oferece apagar quando existe sessão gravada hoje", async () => {
  const vazio = carregaApp({ dadosDb: { treinos: [], peso: [], cardio: [], dieta: [], bio: [] } });
  await new Promise((r) => setTimeout(r, 0));
  await vazio.viewTreino("A");
  assert.doesNotMatch(vazio.viewHtml, /id="delTreino"/,
    "sem sessão do dia não há o que apagar");
});

test("peso: cada registro tem botão de apagar", async () => {
  const a = carregaApp({ dadosDb: {
    peso: [{ _id: "2026-11-30", data: "2026-11-30", semana: 1, peso: 80.8 }],
    treinos: [], cardio: [], dieta: [], bio: [] } });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "peso", pesoSub: "diario", semanaVista: 1 });
  await a.viewPeso();
  assert.match(a.viewHtml, /data-pdel="2026-11-30"/);
  assert.match(a.viewHtml, /salvar o peso de novo no mesmo dia/,
    "a tela explica como corrigir sem apagar");
});

test("balança: cada medição tem botão de apagar", async () => {
  const a = carregaApp({ dadosDb: {
    bio: [{ _id: "2026-11-30", data: "2026-11-30", peso: 80.8, gordura: 12.6, bf: 15.6 }],
    peso: [], treinos: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "peso", pesoSub: "balanca", bioForm: {}, bioMsg: "" });
  await a.viewPeso();
  assert.match(a.viewHtml, /data-bdel="2026-11-30"/);
});

test("remover: apaga do espelho local e é idempotente", async () => {
  const a = carregaApp({ dadosDb: { cardio: [], treinos: [], peso: [], dieta: [], bio: [] } });
  await new Promise((r) => setTimeout(r, 0));
  await a.salvar("peso", "2026-11-30", { data: "2026-11-30", peso: 80.8 });
  assert.ok(a.gravado("peso")["2026-11-30"]);
  assert.equal(await a.remover("peso", "2026-11-30"), true);
  assert.equal(a.gravado("peso")["2026-11-30"], undefined);
  assert.equal(await a.remover("peso", "2026-11-30"), true, "apagar de novo não quebra");
  assert.equal(await a.remover("peso", null), false, "id vazio não faz nada");
});

test("salvar: o espelho local guarda o _id junto do documento", async () => {
  const a = carregaApp({ dadosDb: {} });
  await new Promise((r) => setTimeout(r, 0));
  await a.salvar("cardio", "2026-11-30_Bike_xyz", { data: "2026-11-30", tipo: "Bike", min: 30 });
  assert.equal(a.gravado("cardio")["2026-11-30_Bike_xyz"]._id, "2026-11-30_Bike_xyz",
    "sem isso, um registro criado offline nasce sem como ser apagado");
});

/* =========================================================
   idSeguro() — o banco recusa acento no caminho do documento.
   "Tênis" fazia a gravação falhar em silêncio.
   ========================================================= */
test("idSeguro: tira acento mantendo o resto legível", () => {
  assert.equal(app0.idSeguro("2026-11-30_Tênis_mx3t"), "2026-11-30_Tenis_mx3t");
  assert.equal(app0.idSeguro("2026-11-30_Bike_abc"), "2026-11-30_Bike_abc",
    "id que já era válido não muda");
});

test("idSeguro: só deixa passar o que o banco aceita", () => {
  // ASCII letras, dígitos e _ - . ~ : @ +
  const saida = app0.idSeguro("aá/b c#d_e-f.g~h:i@j+k");
  assert.match(saida, /^[A-Za-z0-9_.~:@+-]+$/,
    "qualquer caractere fora da lista precisa virar hífen");
  assert.ok(saida.includes("_e-f.g~h:i@j+k"), "os permitidos sobrevivem");
});

test("idSeguro: nunca devolve string vazia", () => {
  assert.equal(app0.idSeguro(""), "x");
  assert.equal(app0.idSeguro(null), "x");
  assert.equal(app0.idSeguro("///"), "---");
});

test("salvar: grava o cardio de tênis sob um id sem acento", async () => {
  const a = carregaApp({ dadosDb: {} });
  await new Promise((r) => setTimeout(r, 0));
  await a.salvar("cardio", "2026-11-30_Tênis_abc", { data: "2026-11-30", tipo: "Tênis", min: 60 });
  const g = a.gravado("cardio");
  assert.ok(g["2026-11-30_Tenis_abc"], "a chave no armazenamento precisa ser ASCII");
  assert.equal(g["2026-11-30_Tenis_abc"].tipo, "Tênis",
    "o acento continua no DADO, só não no caminho");
});

/* =========================================================
   mescla() — o espelho local não pode sumir quando o banco responde
   ========================================================= */
test("mescla: registro só local aparece junto com os do banco", () => {
  const r = puro(app0.mescla("cardio",
    [{ _id: "2026-11-30_Bike_aaa", data: "2026-11-30", tipo: "Bike", min: 30 }],
    [{ _id: "2026-11-30_Bike_aaa", data: "2026-11-30", tipo: "Bike", min: 30 },
     { _id: "2026-11-30_Tenis_bbb", data: "2026-11-30", tipo: "Tênis", min: 60 }]));
  assert.equal(r.lista.length, 2, "o registro só local tem que aparecer");
  assert.equal(r.pendentes.length, 1, "e ser marcado para reenvio");
  assert.equal(r.pendentes[0][0], "2026-11-30_Tenis_bbb");
});

test("mescla: o banco vence quando o id existe nos dois", () => {
  const r = puro(app0.mescla("peso",
    [{ _id: "2026-11-30", data: "2026-11-30", peso: 80.8 }],
    [{ _id: "2026-11-30", data: "2026-11-30", peso: 99.9 }]));
  assert.equal(r.lista.length, 1);
  assert.equal(r.lista[0].peso, 80.8, "a versão do banco é a boa");
  assert.equal(r.pendentes.length, 0);
});

test("mescla: id local com acento casa com o do banco já corrigido", () => {
  const r = puro(app0.mescla("cardio",
    [{ _id: "2026-11-30_Tenis_bbb", data: "2026-11-30", tipo: "Tênis", min: 60 }],
    [{ _id: "2026-11-30_Tênis_bbb", data: "2026-11-30", tipo: "Tênis", min: 60 }]));
  assert.equal(r.lista.length, 1, "não pode duplicar por causa do acento");
  assert.equal(r.pendentes.length, 0);
});

test("mescla: banco vazio devolve tudo que é local", () => {
  const r = puro(app0.mescla("cardio", [],
    [{ _id: "a", data: "2026-11-30" }, { _id: "b", data: "2026-12-01" }]));
  assert.equal(r.lista.length, 2);
  assert.equal(r.pendentes.length, 2);
});

test("mescla: sem nada dos dois lados não quebra", () => {
  const r = puro(app0.mescla("cardio", null, null));
  assert.deepEqual(r.lista, []);
  assert.deepEqual(r.pendentes, []);
});

test("ler: sessão de tênis gravada offline continua visível", async () => {
  // o banco tem só a bike; o tênis ficou no espelho local
  const a = carregaApp({
    caps: { db: null },
    dadosDb: { cardio: [
      { _id: "2026-11-30_Bike_aaa", data: "2026-11-30", semana: 1, tipo: "Bike", min: 30 },
      { _id: "2026-11-30_Tenis_bbb", data: "2026-11-30", semana: 1, tipo: "Tênis", min: 60 },
    ] },
  });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "cardio", semanaVista: 1, cache: {} });
  await a.viewCardio();
  assert.match(a.viewHtml, /Tênis/, "a sessão de tênis precisa aparecer na lista");
  assert.match(a.viewHtml, new RegExp(`90 / ${app0.META_CARDIO.total} min`), "e contar no total da semana");
});
