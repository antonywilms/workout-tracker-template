/**
 * Harness de testes.
 *
 * O app é um único index.html, e os testes rodam contra o código REAL que
 * é publicado — não contra uma cópia. O harness:
 *   1. lê index.html
 *   2. extrai o conteúdo de <script>
 *   3. anexa uma linha que expõe as funções internas (só em teste)
 *   4. avalia tudo num vm.Context com um DOM mínimo de mentira
 *
 * Assim nenhuma linha de código de teste entra no arquivo publicado, e
 * nenhuma divergência entre "o que foi testado" e "o que foi publicado"
 * é possível.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Relógio congelado.
 *
 * O app chama `new Date()` para saber que dia é hoje, então a suíte dependia
 * da data da máquina: passava em São Paulo e quebrava no runner em UTC, onde
 * já era o dia seguinte. Congelar o instante torna a suíte determinística em
 * qualquer fuso e em qualquer dia.
 *
 * O instante é meio-dia UTC, que cai no mesmo dia do calendário de UTC-11 a
 * UTC+11.
 */
export const AGORA = "2026-11-30T12:00:00Z";
export const HOJE = "2026-11-30";

/* O fuso precisa ser fixo, e fixado ANTES do processo iniciar: o Node resolve
   o fuso na primeira operação de data e ignora uma mudança de process.env.TZ
   depois disso. Por isso quem fixa é o script `npm test`.
   AGORA resolve "que instante é agora"; o fuso resolve em que dia do
   calendário esse instante cai — em UTC+14 já seria o dia seguinte. */
export const FUSO = "America/Sao_Paulo";

/* Relógio congelado, mas que o teste pode adiantar. A suíte precisa das duas
   coisas: determinismo por padrão (ver "Rodar e testar" no CLAUDE.md) e um
   jeito de atravessar a meia-noite, porque o app roda dias seguidos sem ser
   desmontado e tem que perceber que o dia virou. */
function criaDate(instante) {
  let base = new Date(instante).getTime();
  class DataFixa extends Date {
    constructor(...args) {
      if (args.length === 0) super(base);
      else super(...args);
    }
    static now() { return base; }
  }
  DataFixa.viaja = (iso) => { base = new Date(iso).getTime() };
  return DataFixa;
}

/* ---------- DOM de mentira ---------- */
function criaElemento(sel = "") {
  const classes = new Set();
  const ouvintes = {};
  return {
    sel,
    value: "",
    innerHTML: "",
    textContent: "",
    disabled: false,
    style: {},
    dataset: {},
    onclick: null,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
      toggle: (c, f) => (f === undefined
        ? (classes.has(c) ? classes.delete(c) : classes.add(c))
        : (f ? classes.add(c) : classes.delete(c))),
      _set: classes,
    },
    /* addEventListener era um no-op, então o caminho de DIGITAR nunca era
       exercido: o listener de `input` do app — propagação da série 1 e
       autosave — nunca rodava nos testes. Agora registra de verdade, e
       `digita(v)` faz o que o usuário faz: escreve e dispara o evento. */
    addEventListener(ev, fn) { (ouvintes[ev] = ouvintes[ev] || []).push(fn); },
    dispara(ev) { (ouvintes[ev] || []).forEach((f) => f({ target: this })); },
    digita(v) { this.value = v; this.dispara("input"); return this; },
    querySelector: () => criaElemento(),
    querySelectorAll: () => [],
    setAttribute() {},
    getAttribute: () => null,
    focus() {},
  };
}

/**
 * Extrai os <input> do HTML renderizado como elementos manipuláveis.
 * É o mínimo para exercitar o caminho de salvar: preencher campos,
 * disparar o handler e conferir o que foi gravado.
 */
/* Parseia os elementos da view que o app procura: <input>, <button> e
   <span>. Os botões faltavam, então `view.querySelectorAll("[data-cdel]")`
   devolvia vazio nos testes e os handlers de apagar nunca eram ligados — por
   isso os testes chamavam `remover()` direto e o bug do botão passou. O span
   entrou pela nuvem de "salvo", que o app acende por `[data-nv]`. */
function parseInputs(html) {
  const out = [];
  const tags = /<(input|button|select|span)\b([^>]*)>/gi;
  let m;
  while ((m = tags.exec(html))) {
    const attrs = {};
    const ra = /([\w-]+)\s*=\s*"([^"]*)"/g;
    let a;
    while ((a = ra.exec(m[2]))) attrs[a[1]] = a[2];
    const el = criaElemento(m[1].toLowerCase());
    el.tag = m[1].toLowerCase();
    el.value = attrs.value || "";
    el.id = attrs.id || "";
    el.placeholder = attrs.placeholder || "";
    /* O `style` inline é estado de verdade em dois lugares: o campo de
       "Outro", que aparece e desaparece, e a cor do chip do tipo de cardio.
       Sem parsear, uma mutação que apagasse o toggle passaria. */
    for (const d of (attrs.style || "").split(";")) {
      const i = d.indexOf(":");
      if (i < 0) continue;
      el.style[d.slice(0, i).trim().replace(/-(\w)/g, (_, c) => c.toUpperCase())] = d.slice(i + 1).trim();
    }
    for (const k of Object.keys(attrs)) {
      if (!k.startsWith("data-")) continue;
      el.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = attrs[k];
    }
    (attrs.class || "").split(/\s+/).filter(Boolean).forEach((c) => el.classList.add(c));
    out.push(el);
  }
  return out;
}

/** Casa um elemento com seletores simples: input[data-e="0"][data-f="r"], [data-bio], #id */
function casa(el, sel) {
  const s = String(sel).trim();
  const id = s.match(/^#([\w-]+)$/);
  if (id) return el.id === id[1];
  const tag = s.match(/^([a-z]+)/i);
  if (tag && tag[1].toLowerCase() !== (el.tag || "input")) return false;
  // Seletor de classe. Sem isto `input.herdado` casava com TODOS os inputs,
  // e o aviso de campos herdados disparava sempre — escondido porque o
  // harness antigo respondia true ao confirm().
  for (const c of s.match(/\.([\w-]+)/g) || []) {
    if (!el.classList.contains(c.slice(1))) return false;
  }
  const re = /\[([\w-]+)(?:=["']([^"']*)["'])?\]/g;
  let m;
  while ((m = re.exec(s))) {
    const k = m[1];
    if (!k.startsWith("data-")) continue;
    const chave = k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase());
    const v = el.dataset[chave];
    if (v === undefined) return false;
    if (m[2] !== undefined && String(v) !== m[2]) return false;
  }
  return true;
}

function criaDocumento() {
  const cache = new Map();
  const view = criaElemento("#view");
  let html = "";
  let inputs = [];
  Object.defineProperty(view, "innerHTML", {
    get: () => html,
    set(v) { html = String(v); inputs = parseInputs(html); },
  });
  view.querySelectorAll = (sel) => inputs.filter((e) => casa(e, sel));
  view.querySelector = (sel) => inputs.find((e) => casa(e, sel)) || null;
  cache.set("#view", view);

  return {
    _cache: cache,
    _view: view,
    // o app lê document.hidden ao voltar para a frente
    hidden: false,
    querySelector(sel) {
      // um input renderizado com esse id tem prioridade sobre o stub
      if (/^#[\w-]+$/.test(sel)) {
        const achado = view.querySelectorAll(sel)[0];
        if (achado) return achado;
      }
      if (!cache.has(sel)) cache.set(sel, criaElemento(sel));
      return cache.get(sel);
    },
    querySelectorAll: () => [],
    documentElement: criaElemento("html"),
    body: criaElemento("body"),
    fonts: { ready: Promise.resolve() },
  };
}

function criaLocalStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    clear: () => m.clear(),
  };
}

/** Lista de símbolos internos que os testes precisam enxergar. */
const EXPORTA = [
  "semana", "esc", "num", "fmtD", "hoje", "norm",
  "propagar", "segueSerie1", "linhasHist",
  "agregaCardio", "anel", "barraMeta", "semanasHistorico",
  "idDoc", "remover", "salvar", "limpaNavegacao", "norm", "idSeguro", "mescla", "ler",
  "validaBio", "fmtBio", "htmlBalanca", "htmlDiario",
  "temRegistro", "exComRegistro", "flushAuto", "camposTreino", "coletaTreino",
  "opcaoPadrao", "refDoDia", "marcasAfetadas",
  "dataBio", "viraDia",
  "basesBio", "baseBio", "serieBio", "graficoBio", "BIO_GRAF", "fmtDA",
  "CICLO", "listaPt", "fmtMil",
  "htmlPlano", "htmlDia", "resumoDieta",
  "diasDaSemana", "seletorSemana", "tiraSemana", "semVista", "DIAS_LETRA",
  "render", "viewHome", "viewTreino", "viewHist",
  "viewPeso", "viewCardio", "viewDieta", "viewDados",
  "TREINOS", "DIETA", "METAS_SEM", "REGIME", "INICIO",
  "META_CARDIO", "COR_TIPO", "SIGLA_CARDIO", "siglaCardio", "ATALHOS_MIN", "BIO_CAMPOS", "PROMPT_BIO",
];

/**
 * Carrega o app num contexto isolado.
 * @param {object} opts
 * @param {object} opts.dadosDb  coleções pré-carregadas: {treinos:[...], peso:[...]}
 * @returns API interna do app + utilitários do contexto
 */
export function carregaApp(opts = {}) {
  const html = readFileSync(join(raiz, "index.html"), "utf8");

  const mScript = html.match(/<script>\n([\s\S]*)\n<\/script>/);
  if (!mScript) throw new Error("bloco <script> não encontrado em index.html");
  const mStyle = html.match(/<style>([\s\S]*?)<\/style>/);

  const doc = criaDocumento();
  const ls = criaLocalStorage();

  // Listeners de janela e CSS.supports. `semDvh: true` finge um navegador
  // antigo (iOS até 15.3), onde o app precisa calcular a altura em pixels.
  // `innerHeight` é a área de fato visível; o 100vh do CSS seria maior.
  const ouvintes = {};
  const Relogio = criaDate(opts.agora || AGORA);
  let chamadasConfirm = 0;
  const ctx = vm.createContext({
    document: doc,
    localStorage: ls,
    innerHeight: opts.innerHeight || 744,
    CSS: { supports: () => !opts.semDvh },
    addEventListener: (ev, fn) => { (ouvintes[ev] = ouvintes[ev] || []).push(fn) },
    removeEventListener: () => {},
    /* O texto copiado é guardado: sem isso o único caminho de exportação do
       app não tinha como ser conferido, e mutação nele escapava. */
    navigator: { vibrate: () => true,
      clipboard: { writeText: async (t) => { ctx.__copiado = t } } },
    location: { href: "about:blank" },
    console,
    setTimeout, clearTimeout, setInterval, clearInterval,
    Promise, Math, JSON, Array, Object, String, Number, isFinite, parseFloat,
    Date: Relogio,
    // Reproduz o sandbox do iframe do Claude: sem allow-modals o confirm()
    // nativo é BLOQUEADO e devolve false sem lançar erro. Antes o harness
    // devolvia true, o que escondia o bug de "apagar não faz nada".
    // O contador deixa um teste provar que o app não chama mais o nativo.
    confirm: () => { chamadasConfirm++; return false },
    prompt: () => null,
    alert: () => {},
    // Por padrão nenhuma capability: exercita o caminho de fallback.
    claude: { use: async (nome) => (opts.caps && opts.caps[nome]) || null },
  });
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.self = ctx;
  // `emIframe: true` finge o app rodando embutido, que é como ele roda no
  // Claude: self !== top. Aí a altura do corpo tem que vir da caixa do
  // hospedeiro (CSS height:100%), nunca de dvh.
  ctx.top = opts.emIframe ? { _hospedeiro: true } : ctx;

  /* O estado de navegação do app. `setState` escreve, `state` lê — ler é o
     que permite provar que a virada de dia zerou o que tinha que zerar. */
  const ESTADO = ['aba', 'treinoAberto', 'histFiltro', 'histDoc', 'dietaSub',
    'cache', 'pesoSub', 'bioForm', 'bioMsg', 'bioBase', 'dietaDoc', 'dietaDia',
    'semanaVista', 'cardioEdit', 'cardioTipo'];

  /* Troca no bloco de constantes do plano, para exercitar um plano DIFERENTE
     do que está publicado — é o que acontece quando alguém adapta o app. O
     código da view continua sendo o real: só o dado muda, que é o ponto.
     Falha alto se o trecho não existir mais, em vez de testar o nada. */
  let corpo = mScript[1];
  for (const [de, para] of opts.trocaPlano || []) {
    if (!corpo.includes(de)) {
      throw new Error(`trocaPlano: não achei no index.html:\n${de}`);
    }
    corpo = corpo.replace(de, para);
  }

  const fonte = corpo + "\n;globalThis.__API__={" +
    EXPORTA.join(",") + ",setState:(o)=>{" +
    ESTADO.map((k) => `if("${k}" in o)${k}=o.${k};`).join("") +
    "},state:()=>({" + ESTADO.join(",") + "})" +
    ",getView:()=>view};";

  vm.runInContext(fonte, ctx, { filename: "index.html<script>" });

  const api = ctx.__API__;

  // Pré-carrega as coleções. O app grava sempre nos dois lugares, então o
  // fixture também: só com o espelho local populado é que `gravado()`
  // consegue provar que um registro foi apagado de verdade.
  if (opts.dadosDb) {
    api.setState({ cache: { ...opts.dadosDb } });
    for (const col of Object.keys(opts.dadosDb)) {
      const mapa = {};
      for (const d of opts.dadosDb[col] || []) {
        const id = d._id || api.idDoc(col, d);
        if (id) mapa[id] = { ...d, _id: id };
      }
      ls.setItem("f2_" + col, JSON.stringify(mapa));
    }
  }

  return {
    ...api,
    ctx,
    /** O último texto copiado para a área de transferência. */
    get copiado() { return ctx.__copiado; },
    doc,
    localStorage: ls,
    css: mStyle ? mStyle[1] : "",
    html,
    /** HTML atualmente renderizado em <main id="view">. */
    get viewHtml() { return api.getView().innerHTML; },
    /** Inputs renderizados, manipuláveis: preencha e dispare o handler. */
    inputs(sel = "input") { return doc._view.querySelectorAll(sel); },
    /** Dispara o onclick de um elemento por id (ex.: "#save"). */
    async clica(id) {
      const el = doc.querySelector(id);
      if (!el || typeof el.onclick !== "function") throw new Error(`sem handler em ${id}`);
      return el.onclick();
    },
    /** Clica um elemento da view por seletor (ex.: '[data-cdel="..."]').
     *  Para botões que não têm id — é o caminho de verdade do usuário.
     *  NÃO espera o handler terminar: se ele abrir um diálogo, fica pendurado
     *  até alguém responder. Devolve a promise para o teste esperar depois:
     *    const acao = a.clicaNa(sel); await a.responde(true); await acao;
     *  O diálogo já está montado quando esta função retorna, porque
     *  `pergunta()` preenche o modal de forma síncrona. */
    clicaNa(sel) {
      const el = doc._view.querySelectorAll(sel)[0];
      if (!el) throw new Error(`nenhum elemento casa com ${sel}`);
      if (typeof el.onclick !== "function") throw new Error(`sem handler em ${sel}`);
      return el.onclick();
    },
    /** Escolhe um valor num <select> e dispara o handler, como o usuário faz. */
    escolheNa(sel, valor) {
      const el = doc._view.querySelectorAll(sel)[0];
      if (!el) throw new Error(`nenhum elemento casa com ${sel}`);
      if (typeof el.onchange !== "function") throw new Error(`sem handler em ${sel}`);
      el.value = valor;
      return el.onchange();
    },
    /** Lê uma coleção do espelho localStorage. */
    gravado(col) { return JSON.parse(ls.getItem("f2_" + col) || "{}"); },
    /** Quantas vezes o app chamou o confirm() nativo. Tem que ser sempre 0:
     *  no iframe do Claude ele é bloqueado e devolve false em silêncio. */
    get confirmNativo() { return chamadasConfirm; },
    /** Responde o diálogo próprio. `true` confirma, `false` cancela.
     *  Lança se não houver diálogo aberto — assim um teste não "confirma"
     *  uma pergunta que o app nunca fez. */
    async responde(sim) {
      const m = doc.querySelector("#modal");
      if (!m.innerHTML) throw new Error("nenhum diálogo aberto para responder");
      const b = doc.querySelector(sim ? "#cfSim" : "#cfNao");
      if (typeof b.onclick !== "function") throw new Error("diálogo sem handler");
      b.onclick();
      await Promise.resolve();
    },
    /** Preenche os campos do diálogo de formulário e confirma.
     *  `valores` é {id: texto}, com os mesmos ids passados a pedeDados(). */
    async respondeDados(valores) {
      const m = doc.querySelector("#modal");
      if (!m.innerHTML) throw new Error("nenhum diálogo aberto para responder");
      for (const [k, v] of Object.entries(valores)) {
        if (!m.innerHTML.includes(`id="fx_${k}"`)) {
          throw new Error(`o diálogo não tem o campo ${k}`);
        }
        doc.querySelector("#fx_" + k).value = v;
      }
      doc.querySelector("#cfSim").onclick();
      await Promise.resolve();
    },
    /** O texto da pergunta aberta, ou "" se não houver diálogo. */
    get perguntaAberta() {
      const m = doc.querySelector("#modal");
      const t = (m.innerHTML || "").match(/<p>([\s\S]*?)<\/p>/);
      return t ? t[1] : "";
    },
    /** Dispara um evento de janela (ex.: "resize") nos listeners registrados. */
    dispara(ev) { (ouvintes[ev] || []).forEach((fn) => fn()) },
    /** Adianta o relógio sem tocar no app: é o que acontece enquanto o
     *  webview está suspenso. O app só descobre quando volta para a frente. */
    viajaPara(iso) { Relogio.viaja(iso); return this },
    /** O usuário volta ao app: iOS dispara visibilitychange com hidden false. */
    retoma() { doc.hidden = false; this.dispara("visibilitychange"); return this },
    oculta() { doc.hidden = true; this.dispara("visibilitychange"); return this },
    /** Quantos listeners um evento de janela tem. */
    ouvintesDe(ev) { return (ouvintes[ev] || []).length },
  };
}

/** Lê index.html cru, sem avaliar nada. */
export function leHtml() {
  return readFileSync(join(raiz, "index.html"), "utf8");
}

/**
 * Converte um valor vindo do vm.Context em valor nativo deste realm.
 *
 * Arrays e objetos criados dentro do contexto carregam o prototype do
 * realm de lá. `assert.deepEqual` em modo estrito compara prototype, então
 * sem isso toda comparação estrutural falha mesmo com o conteúdo idêntico.
 */
export function puro(v) {
  return JSON.parse(JSON.stringify(v));
}
