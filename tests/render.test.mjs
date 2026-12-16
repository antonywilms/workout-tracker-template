import test from "node:test";
import assert from "node:assert/strict";
import { carregaApp, leHtml, puro, HOJE } from "./harness.mjs";

/* O plano publicado, para as asserções saírem dele em vez de repetirem os
   números — assim a suíte continua válida para quem adaptar o app. */
const { TREINOS, DIETA } = carregaApp();

/* Sessões de exemplo, no mesmo formato que o app grava no banco. */
const TREINO_A = {
  data: "2026-11-23", treino: "A", semana: 1, foco: "Peito + Ombro anterior + Tríceps",
  ex: [
    { nome: "Supino reto com barra", bm: true, sets: [{ r: "8", c: "50" }, { r: "7", c: "50" }], rir: "0", nota: "banco ocupado, fiz no smith" },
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
  obs: "ombro ok",
};

const DADOS = {
  treinos: [TREINO_A],
  peso: [{ data: "2026-11-30", semana: 1, peso: 80.8 }],
  cardio: [{ data: "2026-11-30", semana: 1, tipo: "Bike", min: 35 }],
  dieta: [],
};

async function comDados() {
  const app = carregaApp({ dadosDb: DADOS });
  await new Promise((r) => setTimeout(r, 0));
  return app;
}

/* =========================================================
   Smoke tests: cada view precisa renderizar sem lançar e
   conter o que o usuário espera ver. Pegam erro de template
   literal, propriedade indefinida e regressão de conteúdo.
   ========================================================= */

test("viewHome: mostra os 4 treinos e o resumo da semana", async () => {
  const app = await comDados();
  app.setState({ aba: "treino", treinoAberto: null });
  await app.viewHome();
  const h = app.viewHtml;
  for (const L of ["A", "B", "C", "D"]) assert.match(h, new RegExp(`Treino ${L}`));
  assert.match(h, /80\.8|80,8/, "último peso aparece no resumo");
  assert.match(h, /min cardio/);
});

test("viewTreino A: 6 exercícios, benchmarks marcados e bi-set com 2 blocos", async () => {
  const app = await comDados();
  await app.viewTreino("A");
  const h = app.viewHtml;

  assert.equal((h.match(/class="card/g) || []).length >= 6, true);
  assert.match(h, /BENCHMARK/, "benchmark recebe etiqueta");
  assert.match(h, new RegExp(`Alvo: manter ${puro(TREINOS).A.ex[0].alvo}`),
    "o alvo do benchmark vem do plano, não escrito aqui");

  // os dois lados do bi-set precisam existir com nome próprio
  assert.match(h, /Tríceps polia corda/);
  assert.match(h, /Tríceps testa halteres/);

  // campos do segundo bloco do bi-set (data-b="1")
  assert.match(h, /data-b="1"/, "bi-set precisa de campos do segundo exercício");
});

/* A sessão anterior entra como PLACEHOLDER, não como valor. O campo fica de
   fato vazio: nada é gravado por engano, e o autosave só marca o treino como
   feito quando o usuário digita. Antes os campos vinham preenchidos, o que
   obrigava um aviso na hora de salvar — aviso que deixou de existir junto. */
test("viewTreino A: a sessão anterior aparece como placeholder, não como valor", async () => {
  const app = await comDados();
  await app.viewTreino("A");
  const h = app.viewHtml;
  assert.match(h, /sessão de 23\/11/);
  assert.match(h, /placeholder="8"/, "reps da série 1 do supino viram placeholder");
  assert.doesNotMatch(h, /value="8"/, "e NÃO podem vir preenchidos");
  assert.doesNotMatch(h, /herdado/, "a classe herdado saiu de cena");
  assert.match(h, /data-prev="8"/, "o valor fica guardado para o botão usar");
  assert.match(h, /data-usa="0"/, "e existe um botão por exercício");
});

test("viewTreino A: com treino salvo hoje, os campos vêm preenchidos de verdade", async () => {
  const hojeA = { ...TREINO_A, data: HOJE };
  const app = carregaApp({ dadosDb: { ...DADOS, treinos: [TREINO_A, hojeA] } });
  await new Promise((r) => setTimeout(r, 0));
  await app.viewTreino("A");
  const h = app.viewHtml;
  assert.match(h, /value="8"/, "o que é seu, de hoje, vem como valor de verdade");
  assert.doesNotMatch(h, / data-prev="8"/,
    "campo preenchido hoje não carrega também a referência da semana passada");
});

test("viewTreino: todo treino renderiza sem lançar", async () => {
  const app = await comDados();
  for (const L of ["A", "B", "C", "D"]) {
    await app.viewTreino(L);
    assert.ok(app.viewHtml.length > 500, `Treino ${L} renderizou vazio`);
    assert.match(app.viewHtml, /id="back"/,
      "o voltar é o botão do rodapé; o Salvar saiu com a chegada do autosave");
    assert.doesNotMatch(app.viewHtml, /id="save"/);
  }
});

test("viewTreino: cada série tem campo de reps e de carga", async () => {
  const app = await comDados();
  await app.viewTreino("C");
  const h = app.viewHtml;
  const reps = (h.match(/data-f="r"/g) || []).length;
  const cargas = (h.match(/data-f="c"/g) || []).length;
  assert.equal(reps, cargas, "todo campo de reps precisa de um de carga");
  /* Derivado do plano: um bi-set rende dois blocos de `s` séries. Escrever o
     total à mão fazia o teste quebrar a cada ajuste de volume, sem que nada
     estivesse errado. */
  const esperado = puro(TREINOS).C.ex.reduce((n, e) => n + e.s * (e.bi ? e.bi.length : 1), 0);
  assert.equal(reps, esperado);
});

test("viewTreino: cada nome do conjunto ganha o próprio bloco de séries", async () => {
  const plano = puro(TREINOS);
  const L = Object.keys(plano).find((k) => plano[k].ex.some((e) => e.bi)) || "A";
  const app = await comDados();
  await app.viewTreino(L);
  const h = app.viewHtml;
  const D = plano[L];
  const esperado = D.ex.reduce((n, e) => n + e.s * (e.bi ? e.bi.length : 1), 0);
  assert.equal((h.match(/data-f="r"/g) || []).length, esperado,
    "um bloco por nome: contar 2 num tri-set deixaria o terceiro sem tela");
  D.ex.filter((e) => e.bi).forEach((e) => {
    e.bi.forEach((n, b) => {
      assert.ok(h.includes(n), `"${n}" não aparece na tela`);
      assert.match(h, new RegExp(`data-b="${b}"`), `o bloco ${b} não foi renderizado`);
    });
  });
});

/* A prancha é tempo, não peso: campo de carga ali é campo que nunca se
   preenche. É por bloco, não pelo exercício — os outros dois lados do
   tri-set continuam com carga. */
test("viewTreino: o bloco sem carga mostra só o campo de tempo", async (t) => {
  const plano = puro(TREINOS);
  const L = Object.keys(plano).find((k) => plano[k].ex.some((e) => e.sc));
  if (!L) return t.skip("este plano não tem bloco sem carga");
  const app = await comDados();
  await app.viewTreino(L);
  const h = app.viewHtml;
  const D = plano[L];
  const i = D.ex.findIndex((e) => e.sc);
  const b = D.ex[i].sc[0];
  const campo = (f, bl) => new RegExp(`data-e="${i}" data-b="${bl}" data-s="0" data-f="${f}"`);
  assert.match(h, campo("r", b), "o campo de tempo existe");
  assert.doesNotMatch(h, campo("c", b), "e o de carga não");
  assert.match(h, campo("c", 0), "os outros blocos do mesmo exercício seguem com carga");
  assert.match(h, /placeholder="segundos"/, "o rótulo diz que é tempo, não repetição");
  assert.equal((h.match(/<span class="u">s<\/span>/g) || []).length, D.ex[i].s,
    "uma unidade 's' por série do bloco sem carga");
});

test("viewTreino: todo exercício tem campo de nota, e ela não é herdada", async () => {
  const app = await comDados();
  await app.viewTreino("A");
  const h = app.viewHtml;
  assert.equal((h.match(/data-f="nota"/g) || []).length, 6, "um campo de nota por exercício");
  assert.match(h, /Exercício alternativo ou observação/, "placeholder orienta o uso");
  assert.match(h, /Nota de 23\/11: banco ocupado, fiz no smith/,
    "a nota anterior aparece como referência");
  assert.doesNotMatch(h, /data-f="nota"[^>]*value="banco ocupado/,
    "a nota NÃO é pré-preenchida: o substituto de uma semana não é o da outra");
});

test("viewTreino: a nota de hoje é recarregada ao reabrir o treino", async () => {
  const app = carregaApp({ dadosDb: { treinos: [{ ...TREINO_A, data: HOJE }], peso: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  await app.viewTreino("A");
  assert.match(app.viewHtml, /data-f="nota"[^>]*value="banco ocupado, fiz no smith"/,
    "editar o treino do próprio dia precisa trazer a nota de volta");
});

test("histórico: a nota do exercício aparece no detalhe da sessão", async () => {
  const app = await comDados();
  app.setState({ histDoc: "2026-11-23" });
  await app.viewHist();
  assert.match(app.viewHtml, /banco ocupado, fiz no smith/);
});

test("histórico: lista as sessões e abre o detalhe com os dois lados do bi-set", async () => {
  const app = await comDados();

  app.setState({ histFiltro: "", histDoc: null });
  await app.viewHist();
  assert.match(app.viewHtml, /Treino A/);
  assert.match(app.viewHtml, /23\/11/);

  app.setState({ histDoc: "2026-11-23" });
  await app.viewHist();
  const h = app.viewHtml;
  assert.match(h, /Atividades de 23\/11/, "o detalhe é do dia, não só da sessão");
  assert.match(h, /S1 <b>8×50<\/b>/, "série do benchmark no detalhe");
  assert.match(h, /Tríceps polia corda/);
  assert.match(h, /Tríceps testa halteres/);
  assert.match(h, /S1 <b>10×15<\/b>/, "segundo lado do bi-set aparece");
  assert.match(h, /RIR da última série/);
  assert.match(h, /ombro ok/, "observação da sessão");
});

test("histórico: filtro por letra esconde os outros treinos", async () => {
  const app = await comDados();
  app.setState({ histFiltro: "B", histDoc: null });
  await app.viewHist();
  assert.doesNotMatch(app.viewHtml, /23\/11/, "Treino A não deve aparecer no filtro B");
});

test("dieta/plano: mostra as 4 refeições, o total e as trocas", async () => {
  const app = await comDados();
  app.setState({ dietaSub: "plano" });
  await app.viewDieta();
  const h = app.viewHtml;
  for (const r of app.DIETA.ref) assert.match(h, new RegExp(r.h));
  assert.match(h, /2\.000 kcal/);
  // a opção 2 aparece na mesma tela, com o próprio total
  assert.match(h, new RegExp(puro(DIETA).opcao2.rot));
  assert.match(h, /2\.015 kcal/, "o total da opção 2");
  assert.match(h, /no lugar de:/, "cada troca mostra o que substitui");
  assert.match(h, /OPÇÃO 1/, "as refeições trocáveis ficam marcadas");
  assert.match(h, /181 g P/);
  assert.match(h, /Arroz \+ feijão/);
  assert.match(h, /Protocolo de evento/);
});

test("dieta/hoje: estados por refeição e extras somam kcal", async () => {
  const app = await comDados();
  app.setState({
    dietaSub: "dia",
    dietaDoc: {
      data: "2026-11-30", semana: 1, janela: true,
      ref: [
        { h: "11:30", status: "ok", obs: "" },
        { h: "13:00", status: "dif", obs: "comi fora" },
        { h: "16:30", status: "pulei", obs: "" },
        { h: "19:30", status: "ok", obs: "" },
      ],
      extras: [{ n: "Chopp ou lata", k: 150 }, { n: "Fatia de bolo", k: 300 }],
    },
  });
  await app.viewDieta();
  const h = app.viewHtml;
  assert.match(h, /Conforme/);
  assert.match(h, /comi fora/, "campo de texto aparece quando o status é 'diferente'");
  assert.match(h, /\+450/, "soma dos extras: 150 + 300");
  assert.match(h, /✓ Sim/, "janela respeitada");
});

/* "Fora do plano" usava dois prompt() encadeados. No sandbox do artifact o
   prompt() devolve null, então o botão nunca fez nada — terceira função
   quebrada em silêncio pela mesma causa. */
test("dieta: 'fora do plano' pede os dados em diálogo e registra o extra", async () => {
  const app = await comDados();
  app.setState({
    aba: "dieta",            // o handler chama render(), que segue a aba ativa
    dietaSub: "dia",
    dietaDoc: {
      data: "2026-11-30", semana: 1, janela: true,
      ref: [
        { h: "11:30", status: "ok", obs: "" }, { h: "13:00", status: "ok", obs: "" },
        { h: "16:30", status: "ok", obs: "" }, { h: "19:30", status: "ok", obs: "" },
      ],
      extras: [],
    },
  });
  await app.viewDieta();

  const acao = app.clica("#xout");
  assert.match(app.perguntaAberta, /Fora do plano/, "abre o diálogo");
  await app.respondeDados({ n: "pastel na feira", k: "420" });
  await acao;

  assert.match(app.viewHtml, /pastel na feira/, "o extra entrou na lista");
  assert.match(app.viewHtml, /420/, "com as calorias informadas");
  assert.equal(app.confirmNativo, 0);
});

test("dieta: cancelar 'fora do plano' não registra nada", async () => {
  const app = await comDados();
  app.setState({
    aba: "dieta",            // o handler chama render(), que segue a aba ativa
    dietaSub: "dia",
    dietaDoc: {
      data: "2026-11-30", semana: 1, janela: true,
      ref: [
        { h: "11:30", status: "ok", obs: "" }, { h: "13:00", status: "ok", obs: "" },
        { h: "16:30", status: "ok", obs: "" }, { h: "19:30", status: "ok", obs: "" },
      ],
      extras: [],
    },
  });
  await app.viewDieta();

  const acao = app.clica("#xout");
  await app.responde(false);
  await acao;
  assert.doesNotMatch(app.viewHtml, /pastel/);

  // confirmar com o nome em branco também não pode registrar nada
  const acao2 = app.clica("#xout");
  await app.respondeDados({ n: "   ", k: "300" });
  await acao2;
  assert.doesNotMatch(app.viewHtml, /\+300/, "extra sem nome não entra");
});

test("peso e cardio renderizam com os dados carregados", async () => {
  const app = await comDados();
  await app.viewPeso();
  assert.match(app.viewHtml, /Salvar peso/);
  assert.match(app.viewHtml, /80\.8|80,8/);

  await app.viewCardio();
  assert.match(app.viewHtml, /Bike/);
  assert.match(app.viewHtml, /35/);
});

test("dados: resumo e tabela de benchmarks", async () => {
  const app = await comDados();
  await app.viewDados();
  const h = app.viewHtml;
  assert.match(h, /Benchmarks/);
  assert.match(h, /Supino reto com barra/);
  assert.match(h, /8×50/, "último valor registrado do benchmark");
});

/* =========================================================
   Garantias do arquivo publicado
   ========================================================= */

test("index.html é auto-contido: nenhuma dependência externa", () => {
  const html = leHtml();
  assert.doesNotMatch(html, /<script[^>]+src=/i, "nenhum script externo");
  assert.doesNotMatch(html, /<link[^>]+stylesheet/i, "nenhum CSS externo");
  assert.doesNotMatch(html, /https?:\/\/(?!claude\.ai)/i, "nenhuma URL remota");
});

/* Guarda de arquivo: pega um confirm()/alert()/prompt() novo em QUALQUER
   lugar, não só nos caminhos que os testes de comportamento cobrem. No
   iframe do artifact o sandbox não tem allow-modals: os três são bloqueados
   e devolvem false/null sem avisar. Use pergunta(). */
test("index.html não chama os diálogos nativos, bloqueados no sandbox", () => {
  const codigo = leHtml()
    .replace(/\/\*[\s\S]*?\*\//g, "")   // tira comentários de bloco
    .replace(/^\s*\/\/.*$/gm, "");      // e de linha
  for (const fn of ["confirm", "alert", "prompt"]) {
    assert.doesNotMatch(codigo, new RegExp(`[^\\w.]${fn}\\s*\\(`),
      `${fn}() é bloqueado no iframe do artifact — use pergunta()`);
  }
});

test("index.html declara viewport e área segura para o iPhone", () => {
  const html = leHtml();
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /env\(safe-area-inset-bottom\)/);
  assert.match(html, /max\(\s*14px\s*,\s*env\(safe-area-inset-bottom\)\s*\)/,
    "a navbar precisa de folga mínima mesmo quando env() vem zero");
});

test("index.html: inputs com 16px evitam zoom automático no iOS", () => {
  const { css } = carregaApp();
  const regra = css.match(/input\[type=text\][^}]+}/);
  assert.ok(regra, "regra de input não encontrada");
  assert.match(regra[0], /font-size:16px/,
    "abaixo de 16px o Safari dá zoom ao focar o campo");
});

test("app funciona sem banco, só com localStorage", async () => {
  // carregaApp() sem opts.db faz claude.use() devolver null
  const app = carregaApp();
  await new Promise((r) => setTimeout(r, 0));
  app.setState({ aba: "treino", treinoAberto: null, cache: {} });
  await app.viewHome();
  assert.ok(app.viewHtml.length > 200, "deve renderizar mesmo sem banco");
});

/* =========================================================
   Caminho de salvar — ida e volta completa pelo formulário
   ========================================================= */

test("salvar treino: grava séries, RIR e nota do formulário", async () => {
  const app = carregaApp({ dadosDb: { treinos: [], peso: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  await app.viewTreino("A");

  const põe = (sel, v) => { const e = app.inputs(sel)[0]; assert.ok(e, `sem campo ${sel}`); e.digita(v); };
  põe('input[data-e="0"][data-b="0"][data-s="0"][data-f="r"]', "8");
  põe('input[data-e="0"][data-b="0"][data-s="0"][data-f="c"]', "52.5");
  põe('input[data-e="0"][data-f="rir"]', "1");
  põe('input[data-e="0"][data-f="nota"]', "banco ocupado, fiz no smith");

  await app.flushAuto();   // não há mais botão Salvar: o autosave é o caminho

  const docs = Object.values(app.gravado("treinos"));
  assert.equal(docs.length, 1, "uma sessão gravada");
  const ex0 = docs[0].ex[0];
  assert.equal(ex0.sets[0].r, "8");
  assert.equal(ex0.sets[0].c, "52.5");
  assert.equal(ex0.rir, "1");
  assert.equal(ex0.nota, "banco ocupado, fiz no smith",
    "a nota do exercício precisa chegar ao banco");
  assert.equal(docs[0].treino, "A");
});

test("salvar treino: bi-set grava os dois lados separados", async () => {
  const app = carregaApp({ dadosDb: { treinos: [], peso: [], cardio: [], dieta: [] } });
  await new Promise((r) => setTimeout(r, 0));
  await app.viewTreino("A");

  app.inputs('input[data-e="5"][data-b="0"][data-s="0"][data-f="r"]')[0].digita("12");
  app.inputs('input[data-e="5"][data-b="0"][data-s="0"][data-f="c"]')[0].digita("50");
  app.inputs('input[data-e="5"][data-b="1"][data-s="0"][data-f="r"]')[0].digita("10");
  app.inputs('input[data-e="5"][data-b="1"][data-s="0"][data-f="c"]')[0].digita("15");

  await app.flushAuto();

  const ex5 = Object.values(app.gravado("treinos"))[0].ex[5];
  assert.deepEqual(puro(ex5.sets[0]), { r: "12", c: "50" }, "1º exercício do bi-set");
  assert.deepEqual(puro(ex5.sets2[0]), { r: "10", c: "15" }, "2º exercício do bi-set");
  assert.deepEqual(puro(ex5.bi), ["Tríceps polia corda", "Tríceps testa halteres"]);
});

/* =========================================================
   Layout: a navbar precisa ficar presa ao rodapé sem position:fixed
   ========================================================= */
test("layout: navbar é item de fluxo, não fixed", () => {
  const { css } = carregaApp();
  const nav = css.match(/\nnav\{[^}]+\}/);
  assert.ok(nav, "regra da nav não encontrada");
  assert.doesNotMatch(nav[0], /position:\s*fixed/,
    "com position:fixed a navbar escapa da tela quando a barra do iOS recolhe");
  assert.match(nav[0], /flex:\s*0 0 auto/);
});

/* O CSS tem que deixar 100%, não dvh: dentro do iframe do Claude o dvh incha
   quando a barra do hospedeiro recolhe, a navbar vai para o fundo do corpo
   crescido e a página hospedeira ganha rolagem. Quem troca por dvh é o JS, e
   só em aba própria. */
test("layout: body é coluna flex com a altura da caixa do hospedeiro", () => {
  const { css } = carregaApp();
  const body = css.match(/\nbody\{[^}]+\}/);
  assert.ok(body, "regra do body não encontrada");
  assert.match(body[0], /height:100%/);
  assert.doesNotMatch(body[0], /dvh/,
    "dvh no CSS incha dentro do iframe; a troca é do JS, só fora dele");
  assert.match(body[0], /flex-direction:column/);
});

test("layout: o miolo rola, não o body", () => {
  const { css } = carregaApp();
  assert.match(css, /main\{[^}]*overflow-y:auto/);
  assert.match(css, /\nbody\{[^}]*overflow:hidden/);
});

/* Item flex nasce com min-height:auto e por isso não encolhe abaixo do
   conteúdo. Sem min-height:0 o main cresce até a altura do conteúdo e empurra
   header e navbar para fora do body — só nas telas de conteúdo alto. */
test("layout: o miolo pode encolher abaixo do conteúdo", () => {
  const { css } = carregaApp();
  const main = css.match(/\nmain\{[^}]+\}/);
  assert.ok(main, "regra do main não encontrada");
  assert.match(main[0], /min-height:0/,
    "sem min-height:0 o main não encolhe e empurra a navbar para fora da tela");
  assert.match(main[0], /flex:\s*1 1 auto/);
});

test("layout: header e navbar não encolhem nem crescem", () => {
  const { css } = carregaApp();
  assert.match(css, /\nheader\{[^}]*flex:0 0 auto/);
  assert.match(css, /\nnav\{[^}]*flex:\s*0 0 auto/);
});

/* O html também tem que estar travado. Ele fica com a altura da viewport
   grande e o body com a dinâmica, então sobra uma faixa de documento
   rolável por fora do body. Sem overflow:hidden aqui, numa tela de conteúdo
   curto o toque rola essa faixa e carrega a navbar para fora da tela. */
test("layout: o html está travado, não só o body", () => {
  const { css } = carregaApp();
  const html = css.match(/\nhtml\{[^}]+\}/);
  assert.ok(html, "regra do html não encontrada");
  assert.match(html[0], /overflow:hidden/,
    "sem isso o documento rola por fora do body e a navbar sai da tela");
  assert.match(html[0], /height:100%/);
});

test("layout: o rolamento do miolo não encadeia para o documento", () => {
  const { css } = carregaApp();
  assert.match(css, /main\{[^}]*overscroll-behavior:contain/);
  assert.match(css, /\nbody\{[^}]*overscroll-behavior:none/);
});

/* Dentro do iframe — como o app roda no Claude — o JS não pode encostar na
   altura. É esse o bug dos prints: o dvh inchava, a navbar ia para o fundo do
   corpo crescido e a página hospedeira passava a rolar com o cabeçalho junto. */
test("layout: embutido, o app não mexe na altura do body", () => {
  const app = carregaApp({ emIframe: true });
  assert.equal(app.doc.body.style.height, undefined,
    "no iframe vale o height:100% do CSS: a caixa que o hospedeiro deu");
  assert.equal(app.ouvintesDe("resize"), 0);
});

test("layout: embutido sem dvh também não mexe na altura", () => {
  const app = carregaApp({ emIframe: true, semDvh: true });
  assert.equal(app.doc.body.style.height, undefined);
  assert.equal(app.ouvintesDe("resize"), 0);
});

/* Em aba própria é o contrário: 100% seria a viewport grande do iOS, maior
   que a visível, e com o html travado a navbar ficaria fora de alcance. */
test("layout: em aba própria, a altura vira dvh", () => {
  const app = carregaApp();
  assert.equal(app.doc.body.style.height, "100dvh");
  assert.equal(app.ouvintesDe("resize"), 0, "com dvh não precisa de listener");
});

test("layout: em aba própria sem dvh, a altura vem do innerHeight", () => {
  const app = carregaApp({ semDvh: true, innerHeight: 640 });
  assert.equal(app.doc.body.style.height, "640px");
});

test("layout: em aba própria sem dvh, acompanha resize e giro", () => {
  const app = carregaApp({ semDvh: true, innerHeight: 640 });
  app.ctx.innerHeight = 380; // teclado abriu, ou girou o aparelho
  app.dispara("resize");
  assert.equal(app.doc.body.style.height, "380px");
  app.ctx.innerHeight = 800;
  app.dispara("orientationchange");
  assert.equal(app.doc.body.style.height, "800px");
});

test("navbar: cinco abas, cada uma com seu ícone de contorno", () => {
  const html = leHtml();
  const nav = html.slice(html.indexOf("<nav>"), html.indexOf("</nav>"));
  const abas = [...nav.matchAll(
    /data-tab="(\w+)"[^>]*><span class="ic">([\s\S]*?)<\/span>(\w+)</g)];
  assert.equal(abas.length, 5, "as cinco abas");
  assert.deepEqual(abas.map((m) => m[1]),
    ["treino", "peso", "cardio", "dieta", "dados"], "nesta ordem");
  assert.deepEqual(abas.map((m) => m[3]),
    ["Treino", "Peso", "Cardio", "Dieta", "Dados"], "com estes rótulos");

  const caminhos = [];
  for (const [, aba, icone] of abas) {
    assert.match(icone, /^<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"/,
      `${aba}: tem que ser SVG de contorno, não emoji`);
    const d = icone.match(/ d="([^"]+)"/);
    assert.ok(d, `${aba}: sem path`);
    caminhos.push(d[1]);
  }
  assert.equal(new Set(caminhos).size, 5, "cinco desenhos diferentes");
});

/* Emoji na navbar vinha chapado, colorido e diferente em cada sistema —
   impossível manter o conjunto coerente com o resto do app. */
test("navbar: nenhum emoji sobrou entre os botões", () => {
  const html = leHtml();
  const nav = html.slice(html.indexOf("<nav>"), html.indexOf("</nav>"));
  assert.doesNotMatch(nav, /\p{Extended_Pictographic}/u);
});

test("navbar: o ícone acompanha a cor do botão", () => {
  const { css } = carregaApp();
  assert.match(css, /nav button \.ic svg\{[^}]*width:23px/, "tamanho vem do CSS, não do font-size");
  assert.match(leHtml(), /stroke="currentColor"/,
    "currentColor faz a aba ativa acender o ícone junto com o rótulo");
});

/* =========================================================
   Tema de vidro
   ========================================================= */

/* O iPhone é o alvo, e o Safari ainda exige o prefixo. Sem o par, a regra
   passa no Chrome e o vidro simplesmente não desfoca no aparelho dele. */
test("vidro: todo backdrop-filter tem o par -webkit-", () => {
  const { css } = carregaApp();
  const sem = (css.match(/(^|[;{\s])backdrop-filter:/g) || []).length;
  const com = (css.match(/-webkit-backdrop-filter:/g) || []).length;
  assert.ok(sem > 0, "o tema de vidro precisa de pelo menos um backdrop-filter");
  assert.equal(com, sem, "cada backdrop-filter precisa do -webkit- ao lado");
});

/* A decisão de desempenho do tema: desfoque de verdade só nas superfícies
   fixas. Desfocar 40 cards a cada quadro de rolagem engasga no celular. */
test("vidro: o desfoque fica nas superfícies fixas, não nos cards", () => {
  const { css } = carregaApp();
  const regra = (sel) => css.match(new RegExp("\\n" + sel + "\\{[^}]+\\}"));
  for (const sel of ["header", "nav", "\\.modal \\.cx"]) {
    const r = regra(sel);
    assert.ok(r, `regra ${sel} não encontrada`);
    assert.match(r[0], /backdrop-filter/, `${sel} precisa do desfoque`);
  }
  const card = css.match(/\n\.card\{[^}]+\}/);
  assert.ok(card, "regra .card não encontrada");
  assert.doesNotMatch(card[0], /backdrop-filter/,
    "card com desfoque próprio custa GPU a cada quadro; o vidro dele é só preenchimento");
  assert.match(card[0], /background:var\(--vidro\)/);
});

/* Vidro sem nada atrás vira cinza: as manchas é que dão o que desfocar. */
test("vidro: a camada de manchas existe, fica atrás e não recebe toque", () => {
  const html = leHtml();
  assert.match(html, /<div class="fundo" aria-hidden="true"><i><\/i><i><\/i><i><\/i><\/div>/,
    "três manchas, escondidas de quem usa leitor de tela");
  const { css } = carregaApp();
  const fundo = css.match(/\n\.fundo\{[^}]+\}/);
  assert.ok(fundo, "regra .fundo não encontrada");
  assert.match(fundo[0], /position:fixed/, "presa à viewport, não rola com o miolo");
  assert.match(fundo[0], /z-index:0/);
  assert.match(fundo[0], /pointer-events:none/, "não pode roubar toque dos campos");
  assert.match(css, /\n\.fundo i\{[^}]*filter:blur/,
    "o blur na origem é o que torna o vidro dos cards barato");
});

/* Token só no escuro deixa o claro com `var()` sem valor — e a regra inteira
   cai, não só a cor. */
test("vidro: os dois temas definem os mesmos tokens", () => {
  const { css } = carregaApp();
  const claro = css.slice(css.indexOf(":root{"), css.indexOf("@media(prefers-color-scheme:dark)"));
  const escuro = css.slice(css.indexOf("@media(prefers-color-scheme:dark)"));
  const nomes = (bloco) => new Set(
    [...bloco.matchAll(/(--[\w-]+):/g)].map((m) => m[1]));
  const a = nomes(claro), b = nomes(escuro.slice(0, escuro.indexOf("}}")));
  assert.deepEqual([...a].filter((k) => !b.has(k)), [], "tokens que faltam no escuro");
  assert.deepEqual([...b].filter((k) => !a.has(k)), [], "tokens que faltam no claro");
  for (const t of ["--vidro", "--vidro-borda", "--chrome", "--campo", "--blob1"]) {
    assert.ok(a.has(t), `${t} precisa existir`);
  }
});

/* =========================================================
   Toggle de opção no dia da dieta
   ========================================================= */

/** Um documento do dia com as 4 refeições e a opção pedida. */
function docDia(opcao, marcas = {}) {
  return {
    data: "2026-11-30", semana: 1, janela: true, opcao,
    ref: ["11:30", "13:00", "16:30", "19:30"].map((h) => ({
      h, status: marcas[h] || null, obs: "",
    })),
    extras: [],
  };
}

test("dieta/hoje: o toggle abre antes das refeições e marca a opção ativa", async () => {
  const app = await comDados();
  app.setState({ dietaSub: "dia", dietaDoc: docDia(1) });
  await app.viewDieta();
  const h = app.viewHtml;

  assert.match(h, /data-op="1"/);
  assert.match(h, /data-op="2"/);
  assert.match(h, /data-op="1"[^>]*aria-pressed="true"/, "opção 1 ativa");
  assert.match(h, /data-op="2"[^>]*aria-pressed="false"/, "opção 2 inativa");
  assert.ok(h.indexOf('data-op="1"') < h.indexOf('data-r="0"'),
    "o toggle vem antes da primeira refeição");
});

test("dieta/hoje: a opção 2 troca o texto do almoço e do lanche", async () => {
  const app = await comDados();

  app.setState({ dietaSub: "dia", dietaDoc: docDia(1) });
  await app.viewDieta();
  const h1 = app.viewHtml;
  assert.match(h1, /120 g frango/, "opção 1: a porção menor");
  assert.match(h1, /data-op="1"[^>]*aria-pressed="true"/);

  app.setState({ dietaSub: "dia", dietaDoc: docDia(2) });
  await app.viewDieta();
  const h2 = app.viewHtml;
  assert.match(h2, /200 g frango/, "opção 2: a porção cheia");
  assert.match(h2, /data-op="2"[^>]*aria-pressed="true"/);

  // O whey das 16:30 é a outra metade da troca: sai na opção 2.
  assert.match(h1, /16:30[\s\S]*?30 g whey/, "opção 1 tem o whey da tarde");
  assert.doesNotMatch(h2.split("16:30")[1].split("19:30")[0], /whey/,
    "opção 2 não pode ter o whey da tarde");

  // As duas refeições que não mudam continuam iguais.
  assert.match(h2, /Pré-treino/);
  assert.match(h2, /180 g carne magra/);
});

test("dieta/hoje: trocar sem nada marcado é direto, sem diálogo", async () => {
  const app = await comDados();
  app.setState({ aba: "dieta", dietaSub: "dia", dietaDoc: docDia(1) });
  await app.viewDieta();

  const acao = app.clicaNa('[data-op="2"]');
  assert.equal(app.perguntaAberta, "", "nada marcado: não pergunta");
  await acao;

  assert.match(app.viewHtml, /200 g frango/, "já mostra a opção 2");
  assert.match(app.viewHtml, /data-op="2"[^>]*aria-pressed="true"/);
  assert.equal(app.confirmNativo, 0, "nenhum confirm() nativo");
});

test("dieta/hoje: clicar na opção já ativa não faz nada", async () => {
  const app = await comDados();
  app.setState({ aba: "dieta", dietaSub: "dia", dietaDoc: docDia(2, { "13:00": "ok" }) });
  await app.viewDieta();

  await app.clicaNa('[data-op="2"]');
  assert.equal(app.perguntaAberta, "", "não abre diálogo");
  assert.match(app.viewHtml, /data-op="2"[^>]*aria-pressed="true"/);
  assert.match(app.viewHtml, /data-r="1"[^>]*data-v="ok"[^>]*aria-pressed="true"/,
    "a marca do almoço fica onde estava");
});

/* O guarda: a marca aponta para um prato que vai mudar embaixo dela. */
test("dieta/hoje: trocar com almoço marcado pergunta e limpa as duas marcas", async () => {
  const app = await comDados();
  app.setState({
    aba: "dieta", dietaSub: "dia",
    dietaDoc: docDia(1, { "11:30": "ok", "13:00": "ok", "16:30": "dif" }),
  });
  await app.viewDieta();

  const acao = app.clicaNa('[data-op="2"]');
  assert.match(app.perguntaAberta, /2 refeições já marcadas/, "avisa quantas voltam");
  await app.responde(true);
  await acao;

  const h = app.viewHtml;
  assert.match(h, /200 g frango/, "trocou");
  assert.match(h, /data-r="1"[^>]*data-v="ok"[^>]*aria-pressed="false"/, "almoço desmarcado");
  assert.match(h, /data-r="2"[^>]*data-v="dif"[^>]*aria-pressed="false"/, "lanche desmarcado");
  assert.match(h, /data-r="0"[^>]*data-v="ok"[^>]*aria-pressed="true"/,
    "o pré-treino não muda na troca: a marca dele fica");
  assert.equal(app.confirmNativo, 0);
});

test("dieta/hoje: cancelar a troca não muda a opção nem as marcas", async () => {
  const app = await comDados();
  app.setState({
    aba: "dieta", dietaSub: "dia", dietaDoc: docDia(1, { "13:00": "ok" }),
  });
  await app.viewDieta();

  const acao = app.clicaNa('[data-op="2"]');
  assert.match(app.perguntaAberta, /1 refeição já marcada/, "singular com uma só");
  await app.responde(false);
  await acao;

  const h = app.viewHtml;
  assert.match(h, /120 g frango/, "continua na opção 1");
  assert.match(h, /data-op="1"[^>]*aria-pressed="true"/);
  assert.match(h, /data-r="1"[^>]*data-v="ok"[^>]*aria-pressed="true"/, "a marca fica");
});

test("dieta/hoje: a opção escolhida é gravada no documento do dia", async () => {
  const app = await comDados();
  app.setState({ aba: "dieta", dietaSub: "dia", dietaDoc: docDia(1) });
  await app.viewDieta();

  await app.clicaNa('[data-op="2"]');
  await new Promise((r) => setTimeout(r, 800));   // salvaDieta é debounced

  const grav = app.gravado("dieta")[HOJE.slice(0, 10)];
  assert.ok(grav, "o dia foi gravado");
  assert.equal(grav.opcao, 2, "com a opção escolhida");
});

test("dieta: a opção gravada volta do banco; documento antigo cai no padrão", async () => {
  const app = carregaApp({
    dadosDb: {
      dieta: [
        { data: "2026-11-30", semana: 1, janela: true, opcao: 2,
          ref: [{}, {}, {}, {}], extras: [] },
        // documento gravado antes do campo existir
        { data: "2026-12-05", semana: 1, janela: true,
          ref: [{}, {}, {}, {}], extras: [] },
      ],
    },
  });
  await new Promise((r) => setTimeout(r, 0));

  app.setState({ aba: "dieta", dietaSub: "dia", dietaDia: null, dietaDoc: null });
  await app.viewDieta();
  assert.match(app.viewHtml, /200 g frango/, "30/11 tinha opcao 2 gravada");

  app.setState({ dietaDia: "2026-12-05", dietaDoc: null });
  await app.viewDieta();
  assert.match(app.viewHtml, /200 g frango/,
    "sábado sem o campo cai no padrão do fim de semana");

  app.setState({ dietaDia: "2026-12-03", dietaDoc: null });   // quinta, dia novo
  await app.viewDieta();
  assert.match(app.viewHtml, /120 g frango/, "dia útil novo abre na opção 1");
});

/* Classe usada no markup precisa existir no CSS: `class="c"` sem a regra
   deixa a tabela igualzinha ao que era, e nenhum teste de markup percebe. */
test("as classes de alinhamento de tabela têm regra no CSS", () => {
  const css = leHtml().match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.match(css, /td\.r,\s*th\.r\{text-align:right\}/);
  assert.match(css, /td\.c,\s*th\.c\{text-align:center\}/);
  assert.match(css, /\.un3\{[^}]*display:block/, "a unidade vai embaixo do nome");
});

/* A célula vazia ficava com `--vidro`, quase a cor do card, e o dia sumia
   dentro da tira. A célula preenchida recebe a cor inline, então esta regra
   é só a do dia vazio. */
test("a célula vazia da tira tem fundo próprio, distinto do card", () => {
  const css = leHtml().match(/<style>([\s\S]*?)<\/style>/)[1];
  const bx = css.match(/\.tira \.bx\{[^}]*\}/)[0];
  assert.match(bx, /background:var\(--vazio\)/);
  assert.doesNotMatch(bx, /background:var\(--vidro\)/);
});

/* O detalhe do dia precisa mostrar TODOS os blocos: com dois, a prancha do
   tri-set sumia do histórico sem ninguém notar — o documento tinha sets3 e a
   tela não lia. */
test("histórico: o detalhe mostra os três lados de um tri-set", async () => {
  const dia = "2026-11-26";
  const app = carregaApp({
    dadosDb: {
      treinos: [{
        data: dia, treino: "D", semana: 1, foco: "Ombro + Braços + Abdômen",
        ex: [{
          nome: "Tri-set: rosca scott + paralelas + prancha", bm: false,
          bi: ["Rosca scott ou inclinada", "Tríceps paralelas", "Prancha frontal"],
          sets: [{ r: "12", c: "20" }], sets2: [{ r: "10", c: "0" }],
          sets3: [{ r: "50", c: "" }], rir: "1", nota: "",
        }],
      }],
      peso: [], cardio: [], dieta: [], bio: [],
    },
  });
  await new Promise((r) => setTimeout(r, 0));
  app.setState({ histDoc: dia });
  await app.viewHist();
  const h = app.viewHtml;
  assert.match(h, /Prancha frontal/, "o terceiro nome aparece");
  assert.match(h, /S1 <b>50<\/b>/, "e a série dele, sem carga, aparece sem o '×'");
  assert.match(h, /S1 <b>12×20<\/b>/);
  assert.match(h, /S1 <b>10×0<\/b>/);
});

const TRI_DOC = {
  data: "2026-11-26", treino: "D", semana: 1, foco: "Ombro + Braços + Abdômen",
  ex: [{
    nome: "Tri-set: rosca scott + paralelas + prancha", bm: false,
    bi: ["Rosca scott ou inclinada", "Tríceps paralelas", "Prancha frontal"],
    sets: [{ r: "12", c: "20" }], sets2: [{ r: "10", c: "0" }],
    sets3: [{ r: "50", c: "" }], rir: "1", nota: "",
  }],
};

/* A referência da sessão anterior é por bloco. Só a do primeiro deixava quem
   abre o tri-set sem saber o que fez no segundo e no terceiro. */
test("viewTreino: a sessão anterior aparece para cada lado do conjunto", async (t) => {
  /* `ex` é indexado por POSIÇÃO no plano: o tri-set precisa cair no índice
     dele, senão a tela procura a referência no exercício errado. */
  const plano = puro(TREINOS);
  const L = Object.keys(plano).find((k) =>
    plano[k].ex.some((e) => e.bi && e.bi.length === 3));
  if (!L) return t.skip("este plano não tem tri-set");
  const D = plano[L];
  const i = D.ex.findIndex((e) => e.bi && e.bi.length === 3);
  /* `ex` é indexado por POSIÇÃO no plano: o conjunto do fixture tem que cair
     no índice dele, senão a tela procura a referência no exercício errado. */
  const ex = D.ex.map((e, k) => (k === i
    ? { ...TRI_DOC.ex[0], bi: e.bi.slice() } : { nome: e.n, sets: [] }));
  const app = carregaApp({
    dadosDb: { treinos: [{ ...TRI_DOC, treino: L, ex }], peso: [], cardio: [], dieta: [], bio: [] },
  });
  await new Promise((r) => setTimeout(r, 0));
  await app.viewTreino(L);
  const h = app.viewHtml;
  D.ex[i].bi.forEach((n) => {
    assert.match(h, new RegExp(`Última \\(${n}\\)`), `falta a referência de "${n}"`);
  });
});

test("exportar: o texto traz um rótulo por lado do conjunto", async () => {
  const app = carregaApp({
    dadosDb: { treinos: [TRI_DOC], peso: [], cardio: [], dieta: [], bio: [] },
  });
  await new Promise((r) => setTimeout(r, 0));
  await app.viewDados();
  await app.clica("#cp");
  const t = app.copiado;
  assert.ok(t, "o botão de copiar precisa escrever algo");
  TRI_DOC.ex[0].bi.forEach((n) => {
    assert.ok(t.includes(n), `"${n}" não foi exportado`);
  });
  assert.match(t, /Prancha frontal: 50\b/, "a série sem carga sai sem o 'x'");
  assert.match(t, /RIR 1/, "o RIR fecha o último lado, não cada um");
  assert.equal((t.match(/RIR 1/g) || []).length, 1);
});

/* =========================================================
   Peso: o dia da pesagem é escolhido, não é sempre hoje
   ========================================================= */
const ONTEM = "2026-11-29";

async function naAbaPeso(peso = [], agora) {
  const a = carregaApp({
    dadosDb: { treinos: [], peso, cardio: [], dieta: [], bio: [] },
    ...(agora ? { agora } : {}),
  });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "peso", pesoSub: "diario" });
  await a.viewPeso();
  return a;
}

/* Relógio na semana 2 para o dia escolhido cair numa semana DIFERENTE da de
   hoje: com os dois na mesma semana, gravar a semana errada passa batido. */
const NA_SEMANA_2 = "2026-12-09T12:00:00Z";

test("peso: o formulário tem campo de data, limitado a hoje", async () => {
  const a = await naAbaPeso();
  const h = a.viewHtml;
  assert.match(h, new RegExp(`id="pd" type="date" value="${HOJE}" max="${HOJE}"`),
    "abre no dia de hoje e não deixa escolher o futuro");
});

test("peso: trocar o dia traz o peso já gravado dele", async () => {
  const a = await naAbaPeso([{ data: ONTEM, semana: 1, peso: 79.4 }]);
  const pv = a.inputs("#pv")[0], pd = a.inputs("#pd")[0];
  assert.equal(pv.value, "", "hoje ainda não tem pesagem");
  pd.value = ONTEM;
  await pd.onchange();
  assert.equal(pv.value, "79.4", "o campo mostra o que já está gravado naquele dia");
});

test("peso: salvar grava no dia escolhido, com a semana daquele dia", async () => {
  const a = await naAbaPeso([], NA_SEMANA_2);
  const hoje = puro(a.hoje()), outro = "2026-12-06";
  assert.notEqual(puro(a.semana(outro)), puro(a.semana(hoje)),
    "o fixture precisa de dois dias em semanas diferentes");
  a.inputs("#pd")[0].value = outro;
  a.inputs("#pv")[0].value = "79,1";
  await a.clica("#ps");
  const g = a.gravado("peso");
  assert.ok(g[outro], "o registro vai para o dia escolhido, não para hoje");
  assert.equal(g[outro].peso, 79.1);
  assert.equal(g[outro].data, outro);
  assert.equal(g[outro].semana, puro(a.semana(outro)),
    "a semana é a do dia pesado — gravar a de hoje falsearia o resumo da semana");
  assert.equal(g[hoje], undefined, "e hoje continua sem registro");
});

test("peso: dia no futuro não grava", async () => {
  const a = await naAbaPeso();
  a.inputs("#pd")[0].value = "2026-12-25";
  a.inputs("#pv")[0].value = "79,1";
  await a.clica("#ps");
  assert.equal(Object.keys(a.gravado("peso")).length, 0, "peso de amanhã não existe");
});

test("peso: a tira escolhe o dia, inclusive em branco", async () => {
  /* Quarta da semana 2: a semana tem dois dias passados em branco além do que
     tem registro — com um dia só, "todo dia abre" e "só dia com registro
     abre" dariam o mesmo resultado. */
  const a = await naAbaPeso([{ data: "2026-12-07", semana: 2, peso: 78.8 }], NA_SEMANA_2);
  const hoje = puro(a.hoje()), h = a.viewHtml;
  const passados = puro(a.diasDaSemana(2)).filter((x) => x <= hoje);
  assert.ok(passados.length >= 3, "o fixture precisa de mais de um dia passado");
  passados.forEach((x) => assert.match(h, new RegExp(`data-abre="${x}"`),
    `${x} precisa escolher a data, com ou sem registro`));
  const brancos = passados.filter((x) => x !== "2026-12-07");
  assert.ok(brancos.length >= 2, "e de mais de um dia em branco");
  assert.doesNotMatch(h, /data-abre="2026-12-13"/, "dia futuro da semana não abre");
  await a.clicaNa(`[data-abre="${brancos[0]}"]`);
  assert.equal(a.inputs("#pd")[0].value, brancos[0],
    "tocar num dia em branco escreve a data no formulário");
});
