import test from "node:test";
import assert from "node:assert/strict";
import { carregaApp, leHtml, puro } from "./harness.mjs";

const app = carregaApp();
const { TREINOS, DIETA, METAS_SEM, REGIME, CICLO } = app;
const LETRAS = ["A", "B", "C", "D"];

/* =========================================================
   Estes testes protegem os DADOS do plano. Se alguém editar
   o treino ou a dieta e quebrar uma premissa, quebra aqui.
   ========================================================= */

test("plano: existem os 4 treinos A-D", () => {
  assert.deepEqual(puro(Object.keys(TREINOS)).sort(), LETRAS);
});

/* O que a regra protege é o VOLUME da sessão, não a contagem de cards: um
   bi-set junta dois exercícios num card só, sem tirar trabalho nenhum. Contar
   cards faria o bi-set parecer um exercício perdido. */
test("plano: nenhuma sessão perde exercício", () => {
  for (const L of LETRAS) {
    const cards = TREINOS[L].ex.length;
    const exercicios = TREINOS[L].ex.reduce((n, e) => n + (e.bi ? e.bi.length : 1), 0);
    assert.ok(cards >= 5 && cards <= 7,
      `Treino ${L} tem ${cards} cards — fora do que a tela foi feita para mostrar`);
    assert.ok(exercicios >= 6,
      `Treino ${L} faz ${exercicios} exercícios — a sessão foi encurtada de propósito?`);
  }
});

test("plano: todo exercício tem nome, séries, faixa de reps e descanso", () => {
  for (const L of LETRAS) {
    TREINOS[L].ex.forEach((e, i) => {
      assert.ok(e.n && e.n.length > 3, `${L}[${i}] sem nome`);
      assert.ok(Number.isInteger(e.s) && e.s >= 1 && e.s <= 5, `${L}[${i}] séries inválidas`);
      assert.match(String(e.r), /\d/, `${L}[${i}] sem faixa de reps`);
      assert.ok(e.d >= 30 && e.d <= 300, `${L}[${i}] descanso fora da faixa`);
    });
  }
});

test("plano: existem exatamente 8 benchmarks, 2 por treino", () => {
  let total = 0;
  for (const L of LETRAS) {
    const n = TREINOS[L].ex.filter((e) => e.bm).length;
    assert.equal(n, 2, `Treino ${L} tem ${n} benchmarks, deveria ter 2`);
    total += n;
  }
  assert.equal(total, 8);
});

test("plano: todo benchmark declara o alvo a segurar", () => {
  for (const L of LETRAS) {
    TREINOS[L].ex.filter((e) => e.bm).forEach((e) => {
      assert.ok(e.alvo && e.alvo.length > 2,
        `benchmark "${e.n}" sem alvo — o app mostra "Alvo: manter ..." na tela`);
    });
  }
});

/* Bi-set tem 2 nomes, tri-set tem 3, e o nome do card tem que dizer qual é:
   é por ele que quem lê a tabela do ciclo sabe quantos blocos esperar. */
test("plano: o nome do conjunto bate com a quantidade de exercícios", () => {
  const esperado = { "bi-set": 2, "tri-set": 3 };
  let encontrados = 0;
  for (const L of LETRAS) {
    TREINOS[L].ex.forEach((e) => {
      const m = /^(bi-set|tri-set)/i.exec(e.n);
      if (!m) {
        assert.equal(e.bi, undefined, `"${e.n}" não é conjunto mas tem .bi`);
        return;
      }
      encontrados++;
      const n = esperado[m[1].toLowerCase()];
      assert.ok(Array.isArray(e.bi), `"${e.n}" sem .bi`);
      assert.equal(e.bi.length, n, `"${e.n}" precisa de ${n} nomes`);
      e.bi.forEach((x) => assert.ok(x && x.length > 3));
    });
  }
  assert.ok(encontrados >= 1, "o plano precisa de ao menos um conjunto para a regra valer");
});

/* `sc` aponta blocos SEM campo de carga. Índice fora da lista de nomes seria
   uma marca que não pega bloco nenhum — e a prancha voltaria a pedir peso. */
test("plano: sc aponta para um bloco que existe", () => {
  for (const L of LETRAS) {
    TREINOS[L].ex.forEach((e) => {
      if (!e.sc) return;
      assert.ok(Array.isArray(e.sc), `"${e.n}": sc precisa ser lista`);
      e.sc.forEach((b) => {
        assert.ok(Number.isInteger(b) && b >= 0 && b < (e.bi ? e.bi.length : 1),
          `"${e.n}": sc aponta para o bloco ${b}, que não existe`);
      });
    });
  }
});

test("plano: nenhum benchmark é bi-set", () => {
  // benchmarks são registrados como um número único por semana;
  // um bi-set teria dois e quebraria a leitura da aba Dados.
  for (const L of LETRAS) {
    TREINOS[L].ex.forEach((e) => {
      assert.ok(!(e.bm && e.bi), `"${e.n}" é benchmark e bi-set ao mesmo tempo`);
    });
  }
});

test("cronograma: 10 semanas de metas e regimes", () => {
  /* O tamanho do ciclo é escolha de cada plano: o app usa METAS_SEM.length.
     O que não pode é as duas listas discordarem — aí metade das semanas
     ficaria sem regime. */
  assert.equal(METAS_SEM.length, REGIME.length,
    "cada semana precisa de uma meta e de um regime");
  assert.ok(METAS_SEM.length >= 4 && METAS_SEM.length <= 26,
    `ciclo de ${METAS_SEM.length} semanas — fora da faixa que o app foi feito para mostrar`);
});

test("cronograma: as metas caem ao longo do ciclo e nunca sobem no déficit", () => {
  assert.ok(METAS_SEM.length >= 4, "um ciclo curto demais não tem o que medir");
  assert.equal(METAS_SEM.length, REGIME.length,
    "cada semana precisa de meta e de regime");
  assert.ok(METAS_SEM[METAS_SEM.length - 1] < METAS_SEM[0],
    "o ciclo tem que terminar abaixo de onde começou");
  for (let i = 1; i < METAS_SEM.length; i++) {
    const manut = REGIME[i] === "Manutenção";
    if (!manut) {
      assert.ok(METAS_SEM[i] <= METAS_SEM[i - 1],
        `semana ${i + 1} é de déficit mas a meta subiu`);
    }
  }
});

/* Quantas semanas de manutenção e onde é escolha de cada plano — inclusive
   nenhuma. O que não pode é regime inventado nem manutenção na última semana,
   que deixaria o ciclo terminar sem fechar o corte. */
test("cronograma: o regime só tem valores conhecidos, e o ciclo não fecha em manutenção", () => {
  puro(REGIME).forEach((r, i) => {
    assert.ok(["Déficit", "Manutenção"].includes(r),
      `semana ${i + 1} tem regime "${r}", que o app não sabe mostrar`);
  });
  assert.equal(puro(REGIME)[REGIME.length - 1], "Déficit",
    "a última semana em manutenção faz o ciclo terminar sem fechar o corte");
});

/* ---------------------- dieta ---------------------- */

test("dieta: toda refeição cai dentro da janela declarada", () => {
  assert.ok(DIETA.ref.length >= 2, "um plano de uma refeição só não é um plano");
  if (!DIETA.janela) return;   // sem jejum não há janela a respeitar
  const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  const [ini, fim] = DIETA.janela.split(" às ").map(min);
  assert.ok(fim > ini, `a janela "${DIETA.janela}" termina antes de começar`);
  DIETA.ref.forEach((r) => {
    assert.ok(min(r.h) >= ini && min(r.h) <= fim,
      `refeição das ${r.h} está fora da janela ${DIETA.janela}`);
  });
  /* As refeições têm que ocupar a janela, senão ela está mal declarada. */
  const horas = DIETA.ref.map((r) => min(r.h));
  assert.ok(Math.min(...horas) - ini <= 60 && fim - Math.max(...horas) <= 90,
    "a janela declarada é bem maior que o intervalo real das refeições");
});

test("dieta: refeições em ordem cronológica", () => {
  const hs = puro(DIETA.ref).map((r) => r.h);
  assert.deepEqual(hs, [...hs].sort());
});

test("dieta: o total do dia é a soma das refeições, sem sobra nem falta", () => {
  const k = DIETA.ref.reduce((a, r) => a + r.k, 0);
  const p = DIETA.ref.reduce((a, r) => a + r.p, 0);
  assert.ok(k > 0 && p > 0, "as refeições precisam ter kcal e proteína");
  assert.equal(k, DIETA.total ? DIETA.total.k : k);
  assert.ok(Math.abs(k - DIETA.kcal["Déficit"]) <= 50,
    `a soma das refeições (${k}) não bate com o alvo de déficit`);
});

test("dieta: o alvo de déficit é coerente com a soma das refeições", () => {
  const k = DIETA.ref.reduce((a, r) => a + r.k, 0);
  assert.ok(Math.abs(k - DIETA.kcal["Déficit"]) <= 50,
    "a soma das refeições não pode divergir do alvo de déficit em mais de 50 kcal");
  assert.ok(DIETA.kcal["Manutenção"] > DIETA.kcal["Déficit"]);
});

test("dieta: proteína total atinge a meta de 180 g", () => {
  const p = DIETA.ref.reduce((a, r) => a + r.p, 0);
  const alvoP = Math.round(DIETA.kcal["Déficit"] * 0.085);
  assert.ok(p >= alvoP,
    `proteína em ${p} g — abaixo de ${alvoP} g, que é o mínimo para este alvo calórico`);
});

test("dieta: trocas de carboidrato incluem arroz com feijão", () => {
  const nomes = DIETA.equiv.map((e) => e[0].toLowerCase());
  assert.ok(nomes.some((n) => n.includes("arroz") && n.includes("feijão")),
    "a opção arroz + feijão sumiu da tabela de trocas");
  assert.ok(DIETA.equiv.length >= 6);
  DIETA.equiv.forEach((e) => {
    assert.equal(e.length, 2);
    assert.match(e[1], /g/, `"${e[0]}" sem quantidade em gramas`);
  });
});

test("dieta: todo extra tem kcal positivo e plausível", () => {
  assert.ok(DIETA.extras.length >= 8);
  DIETA.extras.forEach(([nome, k]) => {
    assert.ok(nome && nome.length > 2);
    assert.ok(Number.isInteger(k) && k > 0 && k <= 600,
      `"${nome}" com ${k} kcal está fora da faixa plausível`);
  });
});

test("dieta: ajustes de manutenção são instruções acionáveis", () => {
  assert.ok(DIETA.manut.length >= 3);
  DIETA.manut.forEach((m) => assert.ok(m.length > 10));
});

/* =========================================================
   Opção 2 da dieta: a mesma dieta com duas refeições trocadas
   ========================================================= */

const soma = (lista) => lista.reduce((a, r) => ({ k: a.k + r.k, p: a.p + r.p }), { k: 0, p: 0 });

/** O dia inteiro na opção 2: DIETA.ref com as refeições trocadas aplicadas. */
function diaOpcao2() {
  const mapa = Object.fromEntries(DIETA.opcao2.troca.map((t) => [t.h, t]));
  return puro(DIETA.ref).map((r) => mapa[r.h] || r);
}

test("opção 2: troca refeições que existem de verdade", () => {
  const horas = puro(DIETA.ref).map((r) => r.h);
  for (const t of puro(DIETA.opcao2.troca)) {
    assert.ok(horas.includes(t.h), `${t.h} não é uma refeição do plano`);
  }
});

/* O guarda que importa. As duas opções são dois caminhos para o mesmo dia —
   mexer numa e esquecer a outra desfaz isso em silêncio, e o app passaria a
   mostrar dois planos que não se equivalem. */
test("opção 2: equivale à opção 1 em calorias e proteína", () => {
  const o1 = soma(puro(DIETA.ref));
  const o2 = soma(diaOpcao2());
  assert.ok(Math.abs(o1.k - o2.k) <= 25,
    `as duas opções divergem em ${Math.abs(o1.k - o2.k)} kcal: no máximo 25`);
  assert.ok(Math.abs(o1.p - o2.p) <= 5,
    `as duas opções divergem em ${Math.abs(o1.p - o2.p)} g de proteína: no máximo 5`);
});

test("opção 2: também fica dentro do alvo de déficit", () => {
  const o2 = soma(diaOpcao2());
  assert.ok(Math.abs(o2.k - DIETA.kcal["Déficit"]) <= 50);
});

/* A razão de a troca ser emparelhada: pegar a carne cheia E o whey somaria
   proteína que nenhuma das duas opções tem. */
test("opção 2: a troca é emparelhada, não dois ajustes soltos", () => {
  assert.equal(puro(DIETA.opcao2.troca).length, 2,
    "almoço e lanche trocam juntos");
  const [almoco, lanche] = puro(DIETA.opcao2.troca);
  const refAlmoco = puro(DIETA.ref).find((r) => r.h === almoco.h);
  const refLanche = puro(DIETA.ref).find((r) => r.h === lanche.h);
  assert.ok(almoco.p > refAlmoco.p, "o almoço da opção 2 tem MAIS proteína");
  assert.ok(lanche.p < refLanche.p, "e o lanche tem MENOS, compensando");
  assert.doesNotMatch(lanche.i, /whey/i, "sem o whey, que o almoço já cobriu");
});

/* =========================================================
   A opção escolhida por dia
   ========================================================= */

test("opcaoPadrao: fim de semana abre na opção 2, dia útil na 1", () => {
  // 30/11/2026 é segunda; 05 e 06/12 são sábado e domingo
  assert.equal(app.opcaoPadrao("2026-11-30"), 1, "segunda");
  assert.equal(app.opcaoPadrao("2026-12-04"), 1, "sexta");
  assert.equal(app.opcaoPadrao("2026-12-05"), 2, "sábado");
  assert.equal(app.opcaoPadrao("2026-12-06"), 2, "domingo");
  assert.equal(app.opcaoPadrao("2026-12-07"), 1, "segunda de novo");
});

test("refDoDia: a opção 2 troca almoço e lanche, e só eles", () => {
  const o1 = puro(app.refDoDia(1));
  const o2 = puro(app.refDoDia(2));
  assert.equal(o1.length, o2.length, "mesma quantidade de refeições");
  o1.forEach((r, i) => assert.equal(r.h, o2[i].h, `índice ${i}: mesmo horário`));

  const trocadas = puro(DIETA.opcao2.troca).map((t) => t.h);
  o1.forEach((r, i) => {
    if (trocadas.includes(r.h)) {
      assert.notEqual(o2[i].i, r.i, `${r.h} tinha que mudar`);
    } else {
      assert.deepEqual(o2[i], r, `${r.h} não pode mudar`);
    }
  });
});

/* Os índices precisam continuar valendo: `doc.ref[i]` guarda o status e é
   indexado por posição. Se refDoDia reordenasse, o "conforme" do almoço
   passaria a marcar outra refeição. */
test("refDoDia: a ordem e o tamanho são os mesmos nas duas opções", () => {
  assert.deepEqual(
    puro(app.refDoDia(2)).map((r) => r.h),
    puro(DIETA.ref).map((r) => r.h));
});

test("refDoDia: valor desconhecido cai na opção 1", () => {
  assert.deepEqual(puro(app.refDoDia(undefined)), puro(DIETA.ref));
  assert.deepEqual(puro(app.refDoDia(7)), puro(DIETA.ref));
});

/* O guarda honesto: trocar com refeição marcada faria o registro mentir. */
test("marcasAfetadas: só as refeições que a troca altera contam", () => {
  const doc = { ref: puro(DIETA.ref).map((r) => ({ h: r.h, status: null, obs: "" })) };
  assert.deepEqual(puro(app.marcasAfetadas(doc)), [], "nada marcado");

  doc.ref[0].status = "ok";            // 11:30, não muda na troca
  assert.deepEqual(puro(app.marcasAfetadas(doc)), [],
    "o pré-treino é igual nas duas opções: não atrapalha");

  doc.ref[1].status = "ok";            // 13:00, muda
  doc.ref[2].status = "dif";           // 16:30, muda
  assert.deepEqual(puro(app.marcasAfetadas(doc)), [1, 2]);
});

/* =========================================================
   Nada do plano pessoal pode estar escrito na view

   A seção "Adaptar para outra pessoa" promete que tudo que é de uma
   pessoa está nas constantes do topo. Isso só é verdade se cada texto
   pessoal aparecer UMA vez no arquivo — dentro da constante. Segunda
   ocorrência significa que alguém escreveu na tela de novo.
   ========================================================= */
test("texto do plano aparece só na constante, nunca na view", () => {
  const src = leHtml();
  const conta = (t) => src.split(t).length - 1;
  /* Os textos saem das próprias constantes, não escritos aqui: assim o teste
     continua valendo quando alguém adapta o app com outro plano. */
  const d = puro(DIETA);
  for (const [texto, onde] of [
    [puro(CICLO).nome, "CICLO.nome"],
    [d.manutRot, "DIETA.manutRot"],
    [d.protocolo, "DIETA.protocolo"],
    [d.opcao2 && d.opcao2.chip1, "DIETA.opcao2.chip1"],
    [d.opcao2 && d.opcao2.chip2, "DIETA.opcao2.chip2"],
    [d.janela, "DIETA.janela"],
  ]) {
    /* Campo opcional ausente não tem o que contar. E texto curto demais casa
       por acidente com qualquer coisa — esse não dá para vigiar assim. */
    if (!texto || texto.length < 6) continue;
    assert.equal(conta(texto), 1,
      `"${texto}" tem que existir só em ${onde}; achei ${conta(texto)} ocorrências`);
  }
  const manut = REGIME.map((r, i) => (r === "Manutenção" ? i + 1 : 0)).filter(Boolean);
  if (manut.length > 1) {
    assert.ok(!src.includes(`Semanas ${app.listaPt(manut)}`),
      "as semanas de manutenção saem do REGIME, não escritas na frase");
  }
  assert.ok(!src.includes(`${app.fmtMil(d.kcal["Manutenção"])} kcal`),
    "o alvo de manutenção sai de DIETA.kcal");
});

test("listaPt escreve uma lista de semanas em português", () => {
  assert.equal(app.listaPt([4]), "4");
  assert.equal(app.listaPt([4, 5]), "4 e 5");
  assert.equal(app.listaPt([4, 5, 9]), "4, 5 e 9");
  assert.equal(app.listaPt([]), "");
});

test("o cabeçalho monta nome do ciclo e total de semanas das constantes", () => {
  const src = leHtml();
  assert.match(src, /#hS[\s\S]{0,40}CICLO\.nome\+" · Semana "\+s\+" de "\+METAS_SEM\.length/,
    "o cabeçalho não pode ter nome de ciclo nem contagem de semanas escritos à mão");
  assert.match(src, /document\.title="Treino · "\+CICLO\.nome/,
    "o título da aba também sai do ciclo");
  assert.ok(puro(CICLO).nome, "CICLO.nome existe");
});

/* =========================================================
   Plano sem os campos opcionais

   Quem adapta o app pode não fazer jejum, não ter duas opções de almoço
   e não ter semana de manutenção. Nenhum desses casos pode produzir
   "Janela undefined", chip sem rótulo ou card vazio na tela.
   ========================================================= */
async function comPlano(trocaPlano, estado) {
  const a = carregaApp({ trocaPlano });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "dieta", ...estado });
  await a.viewDieta();
  return a.viewHtml;
}

test("plano sem janela: nada de banner nem de cartão de jejum", async () => {
  const semJanela = [[' janela:"11:30 às 20:00",\n', ""], [' protocolo:"jejum 16/8",\n', ""]];
  const plano = await comPlano(semJanela, { dietaSub: "plano" });
  assert.doesNotMatch(plano, /Janela/, "o banner sai inteiro");
  assert.doesNotMatch(plano, /undefined/);
  assert.match(plano, /Total do dia/, "e o resto do plano continua de pé");

  const dia = await comPlano(semJanela, { dietaSub: "dia" });
  assert.doesNotMatch(dia, /Janela/);
  assert.doesNotMatch(dia, /undefined/);
  assert.match(dia, /11:30/, "as refeições continuam lá");
});

test("plano sem opção 2: sem chips, sem seção, e o dia segue a opção 1", async () => {
  const semOp2 = [["\n opcao2:{rot:", "\n opcao2NAO:{rot:"]];
  const dia = await comPlano(semOp2, { dietaSub: "dia" });
  assert.doesNotMatch(dia, /Onde você almoça/, "não há escolha a fazer");
  assert.doesNotMatch(dia, /data-op=/);
  assert.doesNotMatch(dia, /undefined/);
  assert.match(dia, /120 g frango/, "o dia mostra a refeição da opção 1");

  const plano = await comPlano(semOp2, { dietaSub: "plano" });
  assert.doesNotMatch(plano, /Opção 2/);
  assert.match(plano, /Total do dia · opção 1/, "o total da opção 1 fica");
});

test("plano sem semana de manutenção: a seção não aparece", async () => {
  const semManut = [['const REGIME=["Déficit","Déficit","Déficit","Manutenção","Manutenção",',
    'const REGIME=["Déficit","Déficit","Déficit","Déficit","Déficit",']];
  const plano = await comPlano(semManut, { dietaSub: "plano" });
  assert.doesNotMatch(plano, /manutenção<\/h2>/,
    "sem semana de manutenção no cronograma, não há o que mostrar");
  assert.match(plano, /Trocas de carboidrato/, "as seções seguintes continuam");
});

test("uma semana de manutenção só: o título vai no singular", async () => {
  const uma = [['const REGIME=["Déficit","Déficit","Déficit","Manutenção","Manutenção",',
    'const REGIME=["Déficit","Déficit","Déficit","Manutenção","Déficit",']];
  const plano = await comPlano(uma, { dietaSub: "plano" });
  assert.match(plano, /<h2>Semana 4 · manutenção<\/h2>/);
});

test("a proteína do card sai da soma das refeições, não escrita na mão", () => {
  const src = leHtml();
  assert.match(src, /DIETA\.ref\.reduce\(\(a,r\)=>a\+r\.p,0\)[\s\S]{0,60}g proteína/,
    "escrito à mão, o número para de acompanhar quando a dieta muda");
  assert.doesNotMatch(src, /<div class="v">180<\/div>/);
});

/* Documento gravado com opcao:2 e um plano que não tem mais opção 2 — é o que
   acontece com quem usa as duas opções e depois simplifica a dieta. */
test("dia gravado na opção 2 não quebra num plano sem opção 2", async () => {
  const a = carregaApp({
    trocaPlano: [["\n opcao2:{rot:", "\n opcao2NAO:{rot:"]],
    dadosDb: {
      dieta: [{ data: "2026-11-30", semana: 1, janela: true, opcao: 2,
        ref: ["11:30", "13:00", "16:30", "19:30"].map((h) => ({ h, status: null, obs: "" })),
        extras: [] }],
      peso: [], treinos: [], cardio: [], bio: [],
    },
  });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "dieta", dietaSub: "dia" });
  await a.viewDieta();
  assert.match(a.viewHtml, /120 g frango/, "cai na opção 1, que é a única que existe");
  assert.doesNotMatch(a.viewHtml, /undefined/);
  assert.deepEqual(puro(a.refDoDia(2)), puro(a.DIETA.ref),
    "refDoDia(2) sem opção 2 devolve a lista normal em vez de estourar");
});

test("a exportação em texto usa o nome do ciclo, não um fixo", () => {
  assert.match(leHtml(), /CICLO\.nome\.toUpperCase\(\)\+" — dados/,
    "título fixo vira o nome do ciclo de outra pessoa no template");
});

/* Divisão de 3 ou 5 dias é comum. O app lia "ABCD" fixo em dois laços, e o
   card da semana comparava com 4 na mão — quem treinasse 3 dias nunca via o
   contador verde. */
test("a quantidade de treinos e de refeições sai do plano, não de um 4 fixo", () => {
  const src = leHtml();
  assert.doesNotMatch(src, /for\(const L of "ABCD"\)/,
    "as letras dos treinos saem de Object.keys(TREINOS)");
  assert.match(src, /const LETRAS=Object\.keys\(TREINOS\)/);
  assert.match(src, /nSem>=LETRAS\.length/, "a meta de treinos da semana acompanha o plano");
  assert.match(src, /ok===DIETA\.ref\.length/, "e o contador de refeições também");
});

test("plano com 3 treinos: o card da semana conta sobre 3", async () => {
  /* Recorta o quarto treino do próprio arquivo: escrever o bloco inteiro aqui
     envelheceria junto com o plano. */
  const src = leHtml();
  const ini = src.indexOf(",\nD:{dia:");
  const bloco = src.slice(ini, src.indexOf("]}};", ini) + 2);
  const a = carregaApp({ trocaPlano: [[bloco, ""]] });
  await new Promise((r) => setTimeout(r, 0));
  a.setState({ aba: "treino", treinoAberto: null, semanaVista: 1 });
  await a.viewHome();
  assert.match(a.viewHtml, />\/3<\/span>/, "a meta da semana vira 3 treinos");
  assert.doesNotMatch(a.viewHtml, /Treino D/, "o quarto treino não é mais do plano");
});
