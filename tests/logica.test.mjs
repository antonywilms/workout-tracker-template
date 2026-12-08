import test from "node:test";
import assert from "node:assert/strict";
import { carregaApp, puro, HOJE, AGORA, FUSO } from "./harness.mjs";

const app = carregaApp();

/* =========================================================
   propagar() — a regressão que motivou estes testes.
   Digitar "10" na série 1 preenchia só o "1" nas demais,
   porque a versão antiga só propagava para campo VAZIO.
   ========================================================= */
test("propagar: dígito a dígito mantém as séries sincronizadas", () => {
  let d = [{ v: "" }, { v: "" }, { v: "" }];
  d = app.propagar("1", d);
  assert.deepEqual(d.map((x) => x.v), ["1", "1", "1"]);

  // segundo dígito: os destinos já não estão vazios, mas estão `auto`
  d = app.propagar("10", d);
  assert.deepEqual(d.map((x) => x.v), ["10", "10", "10"],
    "o bug original parava aqui com ['1','1','1']");

  d = app.propagar("100", d);
  assert.deepEqual(d.map((x) => x.v), ["100", "100", "100"]);
});

test("propagar: campo editado à mão para de seguir a série 1", () => {
  let d = app.propagar("12", [{ v: "" }, { v: "" }, { v: "" }]);
  // usuário digita na série 3 -> o handler limpa herdado/auto
  d[1] = { v: "10", herdado: false, auto: false };
  d = app.propagar("12", d);
  assert.deepEqual(d.map((x) => x.v), ["12", "10", "12"],
    "um treino 12/10/8 precisa sobreviver à propagação");
});

test("propagar: valor herdado da sessão anterior é sobrescrito", () => {
  const d = app.propagar("8", [{ v: "6", herdado: true }, { v: "6", herdado: true }]);
  assert.deepEqual(d.map((x) => x.v), ["8", "8"]);
  assert.equal(d[0].herdado, false, "ao propagar, deixa de ser herdado");
  assert.equal(d[0].auto, true);
});

test("propagar: não toca em campo preenchido manualmente e não vazio", () => {
  const d = app.propagar("8", [{ v: "5", herdado: false, auto: false }]);
  assert.equal(d[0].v, "5");
});

test("propagar: limpar a série 1 limpa as que a seguem", () => {
  let d = app.propagar("10", [{ v: "" }, { v: "" }]);
  d = app.propagar("", d);
  assert.deepEqual(d.map((x) => x.v), ["", ""]);
});

test("segueSerie1: tabela verdade", () => {
  assert.equal(app.segueSerie1({ v: "" }), true, "vazio segue");
  assert.equal(app.segueSerie1({ v: "8", herdado: true }), true, "herdado segue");
  assert.equal(app.segueSerie1({ v: "8", auto: true }), true, "auto segue");
  assert.equal(app.segueSerie1({ v: "8" }), false, "manual não segue");
});

/* =========================================================
   semana() — toda a lógica de cronograma depende disso
   ========================================================= */
test("semana: calcula a partir de INICIO e satura em 1 e 10", () => {
  const ini = app.INICIO;
  assert.equal(app.semana(ini), 1, "primeiro dia é semana 1");
  assert.equal(app.semana("2026-12-06"), 1, "domingo ainda é semana 1");
  assert.equal(app.semana("2026-12-07"), 2, "segunda vira semana 2");
  /* Derivado de INICIO, não escrito: assim o teste sobrevive a quem adapta o
     app com outra data de começo. */
  const dia = (n) => new Date(Date.parse(app.INICIO + "T12:00:00Z") + n * 864e5)
    .toISOString().slice(0, 10);
  assert.equal(app.semana(dia(21)), 4, "a 4ª semana começa 21 dias depois");
  assert.equal(app.semana(dia(28)), 5);
  assert.equal(app.semana(dia(63)), 10, "a 10ª começa 63 dias depois");
  assert.equal(app.semana("2027-06-01"), 10, "satura em 10");
  assert.equal(app.semana("2026-01-01"), 1, "satura em 1");
});

test("semana: as semanas de manutenção são 4 e 5", () => {
  assert.equal(app.REGIME[app.semana("2026-12-25") - 1], "Manutenção");
  assert.equal(app.REGIME[app.semana("2027-01-01") - 1], "Manutenção");
  assert.equal(app.REGIME[app.semana("2026-12-20") - 1], "Déficit");
});

/* =========================================================
   esc() — tudo que vem do banco passa por aqui
   ========================================================= */
test("esc: neutraliza markup", () => {
  assert.equal(app.esc('<img src=x onerror="alert(1)">'),
    "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  assert.equal(app.esc("a & b"), "a &amp; b");
  assert.equal(app.esc("it's"), "it&#39;s");
});

test("esc: trata null e undefined sem quebrar", () => {
  assert.equal(app.esc(null), "");
  assert.equal(app.esc(undefined), "");
  assert.equal(app.esc(0), "0");
});

/* =========================================================
   num() — entrada do usuário em pt-BR
   ========================================================= */
test("num: aceita vírgula e ponto", () => {
  assert.equal(app.num("80,5"), 80.5);
  assert.equal(app.num("80.5"), 80.5);
  assert.equal(app.num("80"), 80);
});

test("num: rejeita entrada inválida", () => {
  assert.equal(app.num(""), null);
  assert.equal(app.num("abc"), null);
  assert.equal(app.num("  "), null);
});

/* =========================================================
   fmtD() e norm()
   ========================================================= */
test("fmtD: ISO vira dd/mm", () => {
  assert.equal(app.fmtD("2026-11-30"), "30/11");
  assert.equal(app.fmtD(""), "");
});

test("norm: aceita os formatos possíveis de retorno do banco", () => {
  assert.deepEqual(puro(app.norm(null)), []);
  assert.deepEqual(puro(app.norm([{ a: 1 }])), [{ a: 1 }]);
  assert.deepEqual(puro(app.norm({ docs: [{ a: 2 }] })), [{ a: 2 }]);
  assert.deepEqual(puro(app.norm([{ data: () => ({ a: 3 }) }])), [{ a: 3 }],
    "documento com .data() como função");
});

/* =========================================================
   linhasHist()
   ========================================================= */
test("linhasHist: formata séries e ignora as vazias", () => {
  const h = app.linhasHist([{ r: "8", c: "50" }, { r: "6", c: "50" }, { r: "", c: "" }], null, 0);
  assert.match(h, /S1 <b>8×50<\/b>/);
  assert.match(h, /S2 <b>6×50<\/b>/);
  assert.doesNotMatch(h, /S3/, "série em branco não aparece");
});

test("linhasHist: escapa o nome do exercício", () => {
  const h = app.linhasHist([{ r: "8" }], "<script>x</script>", 1);
  assert.doesNotMatch(h, /<script>/);
});

/* =========================================================
   Relógio congelado — a suíte não pode depender do dia de hoje.
   A CI roda em UTC; o desenvolvimento, em São Paulo. Sem congelar,
   dois testes da dieta passavam aqui e quebravam lá.
   ========================================================= */
test("harness: o relógio do app está congelado em 30/11/2026", () => {
  const a = carregaApp();
  assert.equal(a.hoje(), HOJE);
  assert.equal(a.semana(), 1, "a data congelada cai na semana 1 do ciclo");
});

test("harness: o fuso também está fixo, não o da máquina", () => {
  // só congelar o instante não bastava: em UTC+14 o mesmo instante já é o
  // dia seguinte. Quem fixa o fuso é o script `npm test` — o Node ignora
  // uma mudança de process.env.TZ depois da primeira operação de data.
  assert.equal(new Date(AGORA).getDate(), 30,
    `rode com \`npm test\`, que fixa TZ=${FUSO}. Rodar node --test direto ` +
    "em outro fuso faz a data congelada cair em outro dia.");
});

test("harness: dá para fixar outro instante quando o teste precisa", () => {
  const a = carregaApp({ agora: "2026-12-28T12:00:00Z" });
  assert.equal(a.hoje(), "2026-12-28");
  assert.equal(a.semana(), 5, "semana do Ano Novo");
});
