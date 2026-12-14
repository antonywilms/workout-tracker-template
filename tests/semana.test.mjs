import test from "node:test";
import assert from "node:assert/strict";
import { carregaApp, puro } from "./harness.mjs";

const app = carregaApp();

/* =========================================================
   diasDaSemana() — base das tiras nas 4 abas
   ========================================================= */
test("diasDaSemana: 7 datas, de segunda a domingo", () => {
  const d = puro(app.diasDaSemana(1));
  assert.equal(d.length, 7);
  assert.equal(d[0], app.INICIO, "a semana 1 começa no INICIO do ciclo");
  assert.equal(d[6], "2026-12-06");
  for (let i = 1; i < 7; i++) {
    const a = new Date(d[i - 1] + "T12:00"), b = new Date(d[i] + "T12:00");
    assert.equal((b - a) / 864e5, 1, "dias consecutivos");
  }
});

test("diasDaSemana: INICIO cai numa segunda-feira", () => {
  assert.equal(new Date(app.INICIO + "T12:00").getDay(), 1,
    "o ciclo precisa começar na segunda para a tira S-T-Q-Q-S-S-D fazer sentido");
});

test("diasDaSemana: semanas seguintes avançam 7 dias", () => {
  /* Derivado de INICIO: o teste segue valendo com outra data de começo. */
  const dia = (n) => new Date(Date.parse(app.INICIO + "T12:00:00Z") + n * 864e5)
    .toISOString().slice(0, 10);
  assert.deepEqual(puro(app.diasDaSemana(2))[0], dia(7));
  assert.deepEqual(puro(app.diasDaSemana(4))[0], dia(21));
  assert.deepEqual(puro(app.diasDaSemana(10))[6], dia(69), "último dia do ciclo");
});

test("diasDaSemana: cada data pertence à semana que a gerou", () => {
  for (let w = 1; w <= 10; w++) {
    for (const d of puro(app.diasDaSemana(w))) {
      assert.equal(app.semana(d), w, `${d} deveria ser da semana ${w}`);
    }
  }
});

test("diasDaSemana: tolera entrada inválida", () => {
  assert.equal(puro(app.diasDaSemana(0))[0], app.INICIO);
  assert.equal(puro(app.diasDaSemana(null))[0], app.INICIO);
});

test("DIAS_LETRA: iniciais de segunda a domingo", () => {
  assert.deepEqual(puro(app.DIAS_LETRA), ["S", "T", "Q", "Q", "S", "S", "D"]);
});

/* =========================================================
   seletorSemana()
   ========================================================= */
test("seletorSemana: desabilita as setas nos limites do ciclo", () => {
  assert.match(app.seletorSemana(1), /data-sem="0" disabled/);
  assert.doesNotMatch(app.seletorSemana(1), /data-sem="2" disabled/);
  assert.match(app.seletorSemana(10), /data-sem="11" disabled/);
  assert.doesNotMatch(app.seletorSemana(10), /data-sem="9" disabled/);
  const m = app.seletorSemana(5);
  assert.doesNotMatch(m, /disabled/, "no meio, as duas setas funcionam");
});

test("seletorSemana: mostra período e regime da semana", () => {
  assert.match(app.seletorSemana(4), /Semana 4/);
  assert.match(app.seletorSemana(4), /21\/12 a 27\/12/);
  assert.match(app.seletorSemana(4), /Manutenção/, "o regime orienta a leitura");
  assert.match(app.seletorSemana(1), /Déficit/);
});

/* =========================================================
   tiraSemana()
   ========================================================= */
test("tiraSemana: 7 células, com e sem conteúdo", () => {
  const h = app.tiraSemana(1, { "2026-11-30": { txt: "A", cor: "var(--accent)" } });
  assert.equal((h.match(/class="bx/g) || []).length, 7);
  assert.equal((h.match(/class="bx on/g) || []).length, 1, "só o dia com dado fica preenchido");
  assert.match(h, />A</);
  assert.equal((h.match(/class="vz"/g) || []).length, 6, "os outros ficam com o ponto vazio");
});

test("tiraSemana: só marca data-abre no dia clicável", () => {
  const h = app.tiraSemana(1, {
    "2026-11-30": { txt: "A", cor: "red", click: "2026-11-30_A" },
    "2026-12-01": { txt: "B", cor: "red" },
  });
  assert.equal((h.match(/data-abre=/g) || []).length, 1);
  assert.match(h, /data-abre="2026-11-30_A"/);
});

test("tiraSemana: escapa conteúdo da célula", () => {
  const h = app.tiraSemana(1, { "2026-11-30": { txt: "<b>x</b>", cor: "red", sub: "<i>" } });
  assert.doesNotMatch(h, /<b>x<\/b>/);
  assert.doesNotMatch(h, /<i>/);
});

test("tiraSemana: sem células não quebra", () => {
  const h = app.tiraSemana(3, {});
  assert.equal((h.match(/class="bx/g) || []).length, 7);
  assert.doesNotMatch(h, /undefined|NaN/);
});

/* =========================================================
   resumoDieta() — cor do dia na tira
   ========================================================= */
test("resumoDieta: verde com 4 de 4, âmbar no meio, vermelho embaixo", () => {
  const dia = (sts) => ({ ref: sts.map((s) => ({ status: s })) });
  assert.equal(puro(app.resumoDieta(dia(["ok", "ok", "ok", "ok"]))).cor, "var(--ok)");
  assert.equal(puro(app.resumoDieta(dia(["ok", "ok", "dif", "pulei"]))).cor, "#EF9F27");
  assert.equal(puro(app.resumoDieta(dia(["ok", "dif", "dif", "pulei"]))).cor, "#E24B4A");
  assert.equal(puro(app.resumoDieta(dia(["dif", "dif", "pulei", "pulei"]))).cor, "#E24B4A");
});

test("resumoDieta: dia sem nada marcado não tem cor", () => {
  assert.equal(app.resumoDieta(null), null);
  assert.equal(app.resumoDieta({}), null);
  assert.equal(app.resumoDieta({ ref: [{ status: null }, { status: null }] }), null,
    "dia aberto mas não preenchido fica cinza, não vermelho");
});

test("resumoDieta: rótulo mostra quantas conformes de 4", () => {
  const r = puro(app.resumoDieta({ ref: [{ status: "ok" }, { status: "ok" }, { status: "pulei" }] }));
  assert.equal(r.txt, "2/4");
  assert.equal(r.ok, 2);
  assert.equal(r.marc, 3);
});

/* =========================================================
   Integração nas abas
   ========================================================= */
const TREINO = (data, L) => ({
  data, treino: L, semana: 1, foco: "x",
  ex: [{ nome: "Supino reto com barra", bm: true, sets: [{ r: "8", c: "50" }], rir: "0" }],
});

async function comTudo(estado = {}) {
  const a = carregaApp({
    dadosDb: {
      treinos: [TREINO("2026-11-30", "A"), TREINO("2026-12-01", "B")],
      cardio: [{ data: "2026-12-01", semana: 1, tipo: "Bike", min: 35 },
               { data: "2026-12-04", semana: 1, tipo: "Tênis", min: 60 }],
      peso: [{ data: "2026-11-30", semana: 1, peso: 80.8 },
             { data: "2026-12-01", semana: 1, peso: 80.4 }],
      dieta: [{ data: "2026-11-30", semana: 1, janela: true,
                ref: [{ status: "ok" }, { status: "ok" }, { status: "ok" }, { status: "ok" }], extras: [] },
              { data: "2026-12-01", semana: 1, janela: false,
                ref: [{ status: "ok" }, { status: "dif" }, { status: "pulei" }, { status: "dif" }],
                extras: [{ n: "Chopp ou lata", k: 150 }] }],
    },
  });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ semanaVista: 1, ...estado });
  return a;
}

test("home: a tira mostra treino por dia e marca os dias com cardio", async () => {
  const a = await comTudo();
  a.setState({ aba: "treino", treinoAberto: null });
  await a.viewHome();
  const h = a.viewHtml;
  assert.match(h, /class="tira"/);
  assert.match(h, /data-abre="2026-11-30"/, "dia com treino abre o dia");
  assert.match(h, /data-abre="2026-12-01"/);
  assert.match(h, /data-abre="2026-12-04"/, "dia só de cardio também abre");
  assert.match(h, /class="s"><i class="sg"[^>]*>B</,
    "01/12 teve treino B e bike: a sigla da bike vai embaixo da letra do treino");
  assert.doesNotMatch(h, /•/, "bolinha não dizia se era bike ou tênis");
  assert.doesNotMatch(h, /🚴/, "nem o emoji, que vinha diferente em cada sistema");
});

/* A sigla do cardio é SEMPRE o rodapé. Promovida à linha de cima, o "B" de
   bike era lido como o treino B — e a tira não tem como dizer qual é qual. */
test("home: dia só de cardio deixa a linha do treino vazia e a sigla embaixo", async () => {
  const a = await comTudo();
  a.setState({ aba: "treino", treinoAberto: null });
  await a.viewHome();
  const cel = a.viewHtml.split('data-dia="2026-12-04"')[1].split("</button>")[0];
  assert.match(cel, /<span class="t1"><\/span>/, "a linha do treino fica reservada e vazia");
  /* Classe sem regra no CSS é mudança que não acontece: sem altura mínima a
     linha vazia colapsa e a sigla sobe, que é justamente o que confundia. */
  assert.match(app.css, /\.tira \.bx \.t1\s*{[^}]*min-height:\s*\d+px/,
    "a linha de cima precisa de altura reservada no CSS, não só de markup");
  assert.match(cel, /<span class="s"><i class="sg"[^>]*>T<\/i><\/span>/,
    "e o tênis aparece como rodapé");
  assert.match(cel, new RegExp(`color:${app.COR_TIPO["Tênis"]}[^>]*>T<`),
    "na cor do tipo: é ela que diferencia bike de tênis de relance");
  /* Outra classe que precisa da regra: sem o fundo claro da pastilha, a cor
     do tipo cai direto sobre a célula preenchida e não se lê. */
  assert.match(app.css, /\.tira \.bx \.s \.sg\s*{[^}]*background:/,
    "a pastilha precisa de fundo próprio no CSS, não só da classe no markup");
  assert.doesNotMatch(cel, /class="vz"/, "não é uma célula vazia: teve cardio");
});

test("home: a letra do treino nunca é confundida com a sigla do cardio", async () => {
  const a = await comTudo();
  a.setState({ aba: "treino", treinoAberto: null });
  await a.viewHome();
  /* 01/12 teve treino B e bike. Se a sigla subisse, dariam dois "B" iguais. */
  const cel = a.viewHtml.split('data-dia="2026-12-01"')[1].split("</button>")[0];
  assert.match(cel, /<span class="t1">B<\/span>/, "em cima, o treino");
  assert.match(cel, new RegExp(`<span class="s"><i class="sg" style="color:${
    app.COR_TIPO.Bike}">B</i></span>`),
    "embaixo, a bike, na cor da bike — não na cor do treino");
  assert.ok(cel.indexOf('class="t1"') < cel.indexOf('class="s"'),
    "treino em cima, cardio embaixo, sempre nessa ordem");
});

test("home: bike e tênis no mesmo dia dão as duas siglas, sem repetir", async () => {
  const a = carregaApp({
    dadosDb: {
      treinos: [], peso: [], dieta: [],
      cardio: [
        { data: "2026-12-02", semana: 1, tipo: "Bike", min: 30 },
        { data: "2026-12-02", semana: 1, tipo: "Bike", min: 20 },
        { data: "2026-12-02", semana: 1, tipo: "Tênis", min: 60 },
      ],
    },
  });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "treino", treinoAberto: null, semanaVista: 1 });
  await a.viewHome();
  const cel = a.viewHtml.split('data-dia="2026-12-02"')[1].split("</button>")[0];
  const sgs = cel.match(/<i class="sg"[^>]*>(\w)<\/i>/g) || [];
  assert.equal(sgs.length, 2, "duas sessões de bike não viram BB");
  assert.match(sgs[0], new RegExp(`color:${app.COR_TIPO.Bike}">B<`));
  assert.match(sgs[1], new RegExp(`color:${app.COR_TIPO["Tênis"]}">T<`),
    "cada sigla na cor do seu tipo, lado a lado");
});

test("home: os números do card seguem a semana selecionada", async () => {
  const a = await comTudo();
  a.setState({ aba: "treino", treinoAberto: null });
  await a.viewHome();
  assert.match(a.viewHtml, />2<\/span>|>2</, "2 treinos na semana 1");
  assert.match(a.viewHtml, />95</, "35 + 60 min de cardio");

  a.setState({ semanaVista: 2 });
  await a.viewHome();
  assert.match(a.viewHtml, /Semana 2/);
  assert.match(a.viewHtml, /Nenhum treino registrado nesta semana/);
  assert.doesNotMatch(a.viewHtml, /data-abre=/, "semana vazia não tem dia clicável");
});

test("peso: a tira mostra o peso de cada dia e a média segue a semana", async () => {
  const a = await comTudo({ aba: "peso", pesoSub: "diario" });
  await a.viewPeso();
  assert.match(a.viewHtml, /80,8/, "peso do dia na célula");
  assert.match(a.viewHtml, /80,4/);
  assert.match(a.viewHtml, /média \(2\/7\)/);

  a.setState({ semanaVista: 3 });
  await a.viewPeso();
  assert.match(a.viewHtml, /média \(0\/7\)/, "semana sem pesagem");
});

test("cardio: ring e barras seguem a semana selecionada", async () => {
  const a = await comTudo({ aba: "cardio" });
  await a.viewCardio();
  assert.match(a.viewHtml, new RegExp(`95 / ${app.META_CARDIO.total} min`));
  assert.match(a.viewHtml, new RegExp(`35 / ${app.META_CARDIO.Bike} min`), "bike da semana");
  assert.match(a.viewHtml, /60 \/ 60 min/, "tênis da semana");

  a.setState({ semanaVista: 2 });
  await a.viewCardio();
  assert.match(a.viewHtml, new RegExp(`0 / ${app.META_CARDIO.total} min`));
  assert.match(a.viewHtml, new RegExp(`Faltam ${app.META_CARDIO.total} min`));
});

test("dieta: a tira colore os dias por aderência e deixa abrir cada um", async () => {
  const a = await comTudo({ aba: "dieta", dietaSub: "dia", dietaDia: null, dietaDoc: null });
  await a.viewDieta();
  const h = a.viewHtml;
  assert.match(h, /data-abre="2026-12-01"/, "dia da semana é clicável");
  assert.match(h, /4\/4/);
  assert.match(h, /1\/4/);
  assert.match(h, /#EF9F27|#E24B4A/, "cor de aderência parcial");
  assert.match(h, /\+150/, "extras do dia aparecem na célula");
});

/* A tira é o ÚNICO caminho para editar outro dia na aba Dieta. Célula sem
   registro e sem `click` deixava o dia que ficou para trás inalcançável —
   e é justamente o dia em branco que se precisa abrir para preencher. */
test("dieta: dia em branco também abre", async () => {
  const a = await comTudo({ aba: "dieta", dietaSub: "dia", dietaDia: null, dietaDoc: null });
  await a.viewDieta();
  const h = a.viewHtml;
  const dias = puro(app.diasDaSemana(1));
  dias.forEach((d) => {
    assert.match(h, new RegExp(`data-abre="${d}"`), `${d} precisa abrir, com ou sem registro`);
  });
  /* A classe do botão vem ANTES de data-dia no markup: cortar a partir dele
     deixa a classe de fora, e a asserção passa sem olhar nada. */
  const botao = (d) => {
    const m = new RegExp(`<button class="([^"]*)"[^>]*data-dia="${d}"[^>]*>([\\s\\S]*?)</button>`).exec(h);
    assert.ok(m, `célula de ${d} não encontrada`);
    return { classe: m[1], dentro: m[2] };
  };
  const vazio = dias.find((d) => botao(d).dentro.includes('class="vz"'));
  assert.ok(vazio, "o fixture precisa de um dia em branco para a regra valer");
  assert.doesNotMatch(botao(vazio).classe, /\bon\b/,
    "o dia em branco continua com a cara de célula vazia, não colorido");
  assert.match(botao(dias.find((d) => !botao(d).dentro.includes('class="vz"'))).classe, /\bon\b/,
    "e o dia com registro segue preenchido — a asserção acima prova algo");
});

test("dieta: clicar num dia em branco abre aquele dia para edição", async () => {
  const a = await comTudo({ aba: "dieta", dietaSub: "dia", dietaDia: null, dietaDoc: null });
  await a.viewDieta();
  const dias = puro(app.diasDaSemana(1));
  const h = a.viewHtml;
  const vazio = dias.find((d) => {
    const m = new RegExp(`data-dia="${d}"[^>]*>([\\s\\S]*?)</button>`).exec(h);
    return m && m[1].includes('class="vz"');
  });
  assert.ok(vazio, "o fixture precisa de um dia em branco");
  await a.clicaNa(`[data-abre="${vazio}"]`);
  assert.equal(a.state().dietaDia, vazio, "o dia em branco vira o dia aberto");
});

test("dieta: abrir outro dia troca o conteúdo e avisa que não é hoje", async () => {
  const a = await comTudo({ aba: "dieta", dietaSub: "dia", dietaDia: "2026-12-01", dietaDoc: null });
  await a.viewDieta();
  const h = a.viewHtml;
  assert.match(h, /Editando 01\/12/);
  assert.match(h, /Ir para hoje/);
  assert.match(h, /Dia · 01\/12/, "o chip mostra a data aberta");
});

test("dieta: o dia aberto prevalece sobre o que está gravado na tira", async () => {
  // doc em memória com 4/4; no banco aquele dia está 1/4
  const a = await comTudo({
    aba: "dieta", dietaSub: "dia", dietaDia: "2026-12-01",
    dietaDoc: {
      data: "2026-12-01", semana: 1, janela: true,
      ref: [{ status: "ok" }, { status: "ok" }, { status: "ok" }, { status: "ok" }], extras: [],
    },
  });
  await a.viewDieta();
  const h = a.viewHtml;
  assert.match(h, /data-abre="2026-12-01"/, "o dia continua na tira");
  assert.equal((h.match(/<span class="t1">4\/4<\/span>/g) || []).length, 2,
    "duas células 4/4: 30/11 gravado e 01/12 em edição");
  assert.doesNotMatch(h, /<span class="t1">1\/4<\/span>/,
    "a versão gravada não pode sobrepor a em edição");
});

test("todas as abas têm seletor de semana", async () => {
  const combos = [
    ["treino", "viewHome"], ["peso", "viewPeso"], ["cardio", "viewCardio"], ["dieta", "viewDieta"],
  ];
  for (const [ab, fn] of combos) {
    const a = await comTudo({ aba: ab, treinoAberto: null, pesoSub: "diario", dietaSub: "dia" });
    await a[fn]();
    assert.match(a.viewHtml, /class="selsem"/, `${ab} sem seletor de semana`);
    assert.match(a.viewHtml, /class="tira"/, `${ab} sem tira da semana`);
  }
});

/* =========================================================
   Navegação: a navbar precisa sair de qualquer sub-tela.
   Cada estado de sub-tela em limpaNavegacao() tem uma linha aqui.
   Ao criar um estado novo, acrescente nos dois lugares.
   ========================================================= */
const SUBTELAS = [
  ["treinoAberto", { treinoAberto: "A" }],
  ["histFiltro (lista do histórico)", { histFiltro: "" }],
  ["histDoc (dia do histórico)", { histDoc: "2026-11-30" }],
  ["histórico aberto a partir do treino", { treinoAberto: "A", histFiltro: "A" }],
];

for (const [nome, estado] of SUBTELAS) {
  test(`navbar: trocar de aba sai de ${nome}`, async () => {
    const a = await comTudo({ aba: "treino", ...estado });
    await a.render();
    assert.match(a.viewHtml.length > 0 ? "ok" : "", /ok/);

    a.limpaNavegacao();
    a.setState({ aba: "cardio" });
    await a.render();

    assert.match(a.viewHtml, /Registrar sessão|Editando a sessão/,
      "deveria estar na aba Cardio, não presa no histórico");
    assert.doesNotMatch(a.viewHtml, /Atividades de|Voltar à lista/,
      "nenhum resquício da sub-tela");
  });
}

test("navbar: limpaNavegacao zera todo o estado de sub-tela", async () => {
  const a = await comTudo({
    aba: "treino", treinoAberto: "C", histFiltro: "B", histDoc: "2026-11-30",
  });
  a.limpaNavegacao();
  a.setState({ aba: "peso", pesoSub: "diario" });
  await a.render();
  assert.match(a.viewHtml, /Peso de hoje/, "a aba clicada é a que aparece");
});

test("histórico do dia: mostra treino E cardio juntos", async () => {
  const a = await comTudo({ histDoc: "2026-12-01" });
  await a.viewHist();
  const h = a.viewHtml;
  assert.match(h, /Atividades de 01\/12/);
  assert.match(h, /Treino B/, "o treino do dia");
  assert.match(h, /Cardio/, "a seção de cardio");
  assert.match(h, /Bike/, "a bike do mesmo dia precisa aparecer");
  assert.match(h, /35 min/);
});

test("histórico do dia: mostra peso, dieta e o que mais houver", async () => {
  const a = await comTudo({ histDoc: "2026-11-30" });
  await a.viewHist();
  const h = a.viewHtml;
  assert.match(h, /Treino A/);
  assert.match(h, /Corpo/);
  assert.match(h, /80\.8 kg/);
  assert.match(h, /Dieta/);
  assert.match(h, /4\/4/);
});

test("histórico do dia: dia só com cardio não fica vazio", async () => {
  const a = await comTudo({ histDoc: "2026-12-04" });
  await a.viewHist();
  assert.match(a.viewHtml, /Cardio/);
  assert.match(a.viewHtml, /Tênis/);
  assert.match(a.viewHtml, /60 min/);
  assert.doesNotMatch(a.viewHtml, /Nada registrado/);
});

test("histórico do dia: dia sem nada avisa em vez de mostrar tela vazia", async () => {
  const a = await comTudo({ histDoc: "2027-01-15" });
  await a.viewHist();
  assert.match(a.viewHtml, /Nada registrado neste dia/);
});

/* =========================================================
   Virada de dia

   O app do Claude SUSPENDE o webview: ele volta dias depois com o
   estado em memória de quando foi deixado. Na virada da semana 1
   para a 2 o app reabriu mostrando a semana 1 nas quatro abas, e a
   única saída era desmontar o webview na mão.
   ========================================================= */
async function appVivo(estado = {}) {
  const a = carregaApp({ agora: "2026-12-06T18:00:00Z" });   // domingo, semana 1
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "cardio", ...estado });
  return a;
}

test("virada de dia: mesmo dia não mexe em nada", async () => {
  const a = await appVivo({ semanaVista: 1 });
  assert.equal(a.viraDia(), false);
  assert.equal(a.state().semanaVista, 1, "navegação dentro do dia é preservada");
});

test("virada de dia: o dia seguinte zera a semana navegada", async () => {
  const a = await appVivo({ semanaVista: 1 });
  a.viajaPara("2026-12-07T09:00:00Z");                       // segunda, semana 2
  assert.equal(a.viraDia(), true);
  assert.equal(a.state().semanaVista, null,
    "sem isso o app fica preso na semana que passou");
  assert.equal(a.semVista(), 2, "e volta a resolver para a semana corrente");
});

test("virada de dia: estado de sub-tela e caches caem junto", async () => {
  const a = await appVivo({
    semanaVista: 1, treinoAberto: "A", histFiltro: "B", histDoc: "2026-12-01",
    dietaSub: "dia", dietaDia: "2026-12-01",
    dietaDoc: { data: "2026-12-01", ref: [], extras: [] },
    cache: { cardio: [{ data: "2026-12-01", min: 30, semana: 1, tipo: "Bike" }] },
  });
  a.viajaPara("2026-12-07T09:00:00Z");
  a.viraDia();
  const e = a.state();
  assert.equal(e.treinoAberto, null);
  assert.equal(e.histFiltro, null);
  assert.equal(e.histDoc, null);
  assert.equal(e.dietaDia, null, "a dieta volta para hoje");
  assert.equal(e.dietaDoc, null, "e não reaproveita o documento de ontem");
  assert.equal(e.dietaSub, "plano");
  assert.deepEqual(puro(e.cache), {}, "leitura do dia anterior não vale mais");
});

test("virada de dia: voltar ao app já redesenha na semana nova", async () => {
  const a = await appVivo({ semanaVista: 1 });
  a.oculta();                        // usuário sai do app
  a.viajaPara("2026-12-07T09:00:00Z");
  a.retoma();                        // e volta na segunda
  await new Promise((r) => setTimeout(r, 0));

  assert.match(a.viewHtml, /Semana 2 · atual/,
    "a aba redesenha sozinha, sem desmontar o webview");
  assert.doesNotMatch(a.viewHtml, /Semana 1 ·/);
});

test("virada de dia: voltar ao app no mesmo dia não redesenha", async () => {
  const a = await appVivo({ semanaVista: 3 });
  await a.viewCardio();
  const antes = a.viewHtml;
  a.oculta();
  a.retoma();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(a.viewHtml, antes, "sem virada de dia, a tela fica como estava");
  assert.equal(a.state().semanaVista, 3, "inclusive a semana que ele navegou");
});

test("virada de dia: o app escuta visibilidade e foco", async () => {
  const a = await appVivo();
  assert.ok(a.ouvintesDe("visibilitychange") >= 1, "iOS avisa por visibilitychange");
  assert.ok(a.ouvintesDe("focus") >= 1, "e o foco cobre o resto");
});
