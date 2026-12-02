import * as R from './regras.js';
import * as A from './armazem.js';
import { tocar, somLigado } from './som.js';
import { ic, trocarIcones } from './icones.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const params = new URLSearchParams(location.search);
const dados = A.carregar();
somLigado(dados.prefs.som !== false);
const salvar = () => A.salvar(dados);

/* ------------------------------------------------------------- cores dos times */
// Papéis de "cor customizada" do M3 no tema escuro, harmonizadas com a semente do tema
// (material-color-utilities: Blend.harmonize + tons 80/20/30/90; trilho = croma 16, tom 30).
const PALETAS = {
  '#9bcbff': { nome: 'azul', sobre: '#003256', container: '#004a7a', sobreContainer: '#d0e4ff', trilho: '#3b4857' },
  '#ffb4ab': { nome: 'vermelho', sobre: '#690006', container: '#93000d', sobreContainer: '#ffdad6', trilho: '#5d3f3c' },
  '#ffb961': { nome: 'laranja', sobre: '#472a00', container: '#663e00', sobreContainer: '#ffddb8', trilho: '#57432b' },
  '#c1c1ff': { nome: 'roxo', sobre: '#1200a9', container: '#2c27c9', sobreContainer: '#e1e0ff', trilho: '#454559' },
  '#4cdad9': { nome: 'ciano', sobre: '#003736', container: '#00504f', sobreContainer: '#6ef7f5', trilho: '#324b4b' },
  '#d5cb22': { nome: 'amarelo', sobre: '#353200', container: '#4c4800', sobreContainer: '#f2e741', trilho: '#4a482c' },
};
const CORES_LADO = Object.keys(PALETAS);
// cores da primeira versão do app (jogos salvos antes continuam com cor certa)
const ANTIGAS = { '#3b82f6': '#9bcbff', '#ff4f7a': '#ffb4ab', '#22c55e': '#4cdad9', '#ff8a1f': '#ffb961', '#8b5cf6': '#c1c1ff', '#0bb5c9': '#4cdad9' };
const corLado = (cor) => (PALETAS[cor] ? cor : ANTIGAS[String(cor).toLowerCase()] || CORES_LADO[0]);
function estiloLado(cor) {
  const c = corLado(cor), p = PALETAS[c];
  return `--cor:${c};--sobre:${p.sobre};--container:${p.container};--sobre-container:${p.sobreContainer};--trilho:${p.trilho}`;
}

/* ------------------------------------------------------------- palco 3D */
// carrega o 3D à parte: se falhar (sem WebGL), o placar funciona igual
let cena = null;
let P = null; // paletas e aparência dos bonecos (vêm do cena.js)
const pronto3D = import('./cena.js')
  .then((m) => {
    P = m;
    cena = m.criarCena($('#palco'), { leve: params.get('modo') === 'leve' });
    if (!cena) document.body.classList.add('sem-3d');
    if (telaAtual === 'editor') pintarEditor();
    atualizarPalco();
  })
  .catch((e) => {
    console.warn('sem 3D', e);
    document.body.classList.add('sem-3d');
  });

function apAleatoria() {
  if (P) return P.aparenciaAleatoria();
  const um = (l) => l[Math.floor(Math.random() * l.length)];
  return { camisa: um(['#ff4f7a', '#ffd21f', '#3ddc84', '#3b82f6']), pele: um(['#ffe0cc', '#f6c9a0', '#e0ac69', '#c68642', '#8d5524']), cabelo: um(['curto', 'espetado', 'coque', 'longo', 'bone']), corCabelo: um(['#2b1d14', '#5a3825', '#e8c07a']) };
}

if (params.has('fps')) {
  const m = $('#medidor');
  m.hidden = false;
  setInterval(() => { if (cena) m.textContent = `${cena.fps.toFixed(0)} fps · ${cena.escala.toFixed(2)}x`; }, 500);
}

/* ------------------------------------------------------------- navegação */
let telaAtual = 'inicio';
let jogo = null;
const PAIS = { jogadores: 'inicio', novo: 'inicio', historico: 'inicio', detalhe: 'historico', placar: 'inicio' };
let origemEditor = 'jogadores';

function mostrar(nome, { historico = true } = {}) {
  if (nome !== 'placar') fecharVitoria(false);
  telaAtual = nome;
  document.body.dataset.tela = nome;
  for (const t of $$('.tela')) {
    const ativa = t.id === 'tela-' + nome;
    t.hidden = !ativa;
    if (ativa) {
      t.classList.remove('entrando');
      void t.offsetWidth;
      t.classList.add('entrando');
    }
  }
  $('#gaveta').hidden = true;
  if (historico) history.pushState({ tela: nome, jogo: jogo?.id || null }, '');
  RENDER[nome]?.();
  atualizarPalco();
}

window.addEventListener('popstate', (e) => {
  const s = e.state;
  if (dlg.open) dlg.close();
  if (!s) return mostrar('inicio', { historico: false });
  if (s.tela === 'placar') {
    const j = dados.jogos.find((x) => x.id === s.jogo);
    if (j && j.status === 'andamento') { jogo = j; montarArena(); return mostrar('placar', { historico: false }); }
    return mostrar('inicio', { historico: false });
  }
  if (s.tela === 'editor') return mostrar(origemEditor, { historico: false });
  mostrar(s.tela, { historico: false });
});

function voltar() {
  if (telaAtual === 'editor') return mostrar(origemEditor);
  mostrar(PAIS[telaAtual] || 'inicio');
}

/** retângulo do palco da tela visível (onde os bonecos aparecem) */
function areaDoPalco() {
  const el = $(`#tela-${telaAtual} .palco-area`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { x: r.left, y: r.top, w: r.width, h: r.height, propria: true };
}

/** no placar o 3D começa um pouco acima das colunas e vai até embaixo, na largura toda */
function areaDoPlacar() {
  const t = $$('#arena .trilho').map((el) => el.getBoundingClientRect().top);
  const y = t.length ? Math.max(0, Math.min(...t) - 90) : 0;
  return { x: 0, y, w: window.innerWidth, h: window.innerHeight - y, propria: false };
}

function atualizarPalco() {
  if (!cena) return;
  const daqui = (lista) => lista.map((p) => ({ id: p.id, ap: p.ap }));
  if (telaAtual === 'editor') cena.editor(rascunho.ap, areaDoPalco);
  else if (telaAtual === 'placar' && jogo) cena.placar(jogo.lados.map((l) => l.jogadores), ancorasPlacar, areaDoPlacar);
  else if (telaAtual === 'novo') {
    const escolhidos = setup.vagas.flatMap((l) => l.slice(0, porLado())).filter(Boolean).map((id) => dados.jogadores.find((p) => p.id === id)).filter(Boolean);
    cena.praca(daqui(escolhidos.length ? escolhidos : dados.jogadores), areaDoPalco, !escolhidos.length);
  } else if (telaAtual === 'detalhe') {
    const j = dados.jogos.find((x) => x.id === detalheId);
    cena.praca(daqui(j ? j.lados.flatMap((l) => l.jogadores) : dados.jogadores), areaDoPalco, !j);
  } else cena.praca(daqui(dados.jogadores), areaDoPalco);
  requestAnimationFrame(() => cena?.reposicionar());
}
window.addEventListener('resize', () => cena?.reposicionar());

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-acao]');
  if (!b) return;
  tocar('clique');
  switch (b.dataset.acao) {
    case 'voltar': return voltar();
    case 'novo': return mostrar('novo');
    case 'historico': return mostrar('historico');
    case 'jogadores': return mostrar('jogadores');
    case 'novo-jogador': return abrirEditor(null, 'jogadores');
    case 'sair-placar': A.salvarJa(dados); return mostrar('inicio');
  }
});

/* ------------------------------------------------------------- snackbar e diálogo */
let tAviso = 0;
function avisar(texto) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.add('mostra');
  clearTimeout(tAviso);
  tAviso = setTimeout(() => a.classList.remove('mostra'), 3000);
}

const dlg = $('#dialogo');
function perguntar({ titulo, texto = '', html = '', botoes }) {
  $('#dlg-titulo').textContent = titulo;
  $('#dlg-corpo').innerHTML = html || (texto ? `<p>${esc(texto)}</p>` : '');
  $('#dlg-botoes').innerHTML = botoes.map((b, i) => `<button class="btn btn-text ${b.classe || ''}" value="${i}">${esc(b.rotulo)}</button>`).join('');
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise((ok) => {
    dlg.addEventListener('close', () => {
      const i = dlg.returnValue === '' ? -1 : Number(dlg.returnValue);
      ok(i >= 0 ? botoes[i].valor : null);
    }, { once: true });
  });
}

/* ------------------------------------------------------------- avatar 2D */
function avatar(ap, mini = false) {
  const cab = { careca: '0px', bone: mini ? '6px' : '11px', espetado: mini ? '6px' : '11px', longo: mini ? '5px' : '9px' }[ap.cabelo] ?? (mini ? '5px' : '9px');
  const corCab = ap.cabelo === 'bone' ? ap.camisa : ap.corCabelo;
  return `<span class="avatar${mini ? ' mini' : ''}" style="--camisa:${ap.camisa};--pele:${ap.pele};--cabelo:${corCab};--cab:${cab}"></span>`;
}

/* ------------------------------------------------------------- início */
const jogosAndamento = () => dados.jogos.filter((j) => j.status === 'andamento').sort((a, b) => b.atualizadoEm - a.atualizadoEm);
const jogosPassados = () => dados.jogos.filter((j) => j.status !== 'andamento').sort((a, b) => (b.terminadoEm || b.atualizadoEm) - (a.terminadoEm || a.atualizadoEm));

const RENDER = {};
RENDER.inicio = () => {
  const andando = jogosAndamento(), h = jogosPassados().length, p = dados.jogadores.length;
  $('#inicio-andamento-bloco').hidden = !andando.length;
  $('#inicio-andamento').innerHTML = andando.map((j) => `<li>${cartaoJogo(j, true)}</li>`).join('');
  $('#qtd-historico').textContent = h ? (h === 1 ? '1 jogo' : `${h} jogos`) : 'nenhum ainda';
  $('#qtd-jogadores').textContent = p ? (p === 1 ? '1 na turma' : `${p} na turma`) : 'monte a turma e os bonecos';
};

$('#inicio-andamento').addEventListener('click', async (e) => {
  const enc = e.target.closest('[data-encerrar]');
  const exc = e.target.closest('[data-excluir]');
  const card = e.target.closest('[data-jogo]');
  if (enc) {
    const j = dados.jogos.find((x) => x.id === enc.dataset.encerrar);
    const ok = await perguntar({ titulo: 'Encerrar sem vencedor?', texto: 'O jogo vai pros jogos passados do jeito que está.', botoes: [{ rotulo: 'Cancelar', valor: false }, { rotulo: 'Encerrar', valor: true }] });
    if (!ok || !j) return;
    j.status = 'abandonado';
    j.vencedor = null;
    j.terminadoEm = Date.now();
    A.salvarJa(dados);
    return RENDER.inicio();
  }
  if (exc) return excluirJogo(exc.dataset.excluir, RENDER.inicio);
  if (card) abrirPlacar(card.dataset.jogo);
});

/* ------------------------------------------------------------- jogadores */
RENDER.jogadores = () => {
  const est = R.estatisticas(dados.jogos);
  const lista = [...dados.jogadores].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  $('#jogadores-vazio').hidden = lista.length > 0;
  $('#lista-jogadores').innerHTML = lista.map((p) => {
    const e = est[p.id];
    const info = e ? `${e.jogos} ${e.jogos === 1 ? 'jogo' : 'jogos'} · ${e.vitorias} ${e.vitorias === 1 ? 'vitória' : 'vitórias'}` : 'ainda não jogou';
    return `<li><button class="item" data-jogador="${p.id}">${avatar(p.ap)}<span class="item-texto"><span class="t-body-large">${esc(p.nome)}</span><span class="t-body-medium sutil">${info}</span></span>${ic('edit')}</button></li>`;
  }).join('');
};
$('#lista-jogadores').addEventListener('click', (e) => {
  const b = e.target.closest('[data-jogador]');
  if (b) abrirEditor(b.dataset.jogador, 'jogadores');
});

/* ------------------------------------------------------------- editor */
let rascunho = { id: null, nome: '', ap: apAleatoria() };

function abrirEditor(id, origem) {
  origemEditor = origem;
  const p = id && dados.jogadores.find((x) => x.id === id);
  rascunho = p ? { id: p.id, nome: p.nome, ap: { ...p.ap } } : { id: null, nome: '', ap: apAleatoria() };
  mostrar('editor');
  if (!p) setTimeout(() => $('#ed-nome').focus(), 350);
}

const ESCURAS = new Set(['#2d2d3a', '#151515', '#2b1d14', '#5a3825', '#5c3a21', '#8d5524', '#6c4bd8', '#a0522d']);
function amostras(el, cores, atual, campo) {
  el.innerHTML = cores.map((c) => `<button class="amostra${ESCURAS.has(c) ? ' escura' : ''}" style="--c:${c}" data-campo="${campo}" data-valor="${c}" aria-pressed="${c === atual}" aria-label="${c}">${ic('check')}</button>`).join('');
}

RENDER.editor = () => {
  $('#ed-titulo').textContent = rascunho.id ? 'Editar jogador' : 'Novo jogador';
  $('#ed-nome').value = rascunho.nome;
  $('#ed-excluir').hidden = !rascunho.id;
  pintarEditor();
};
function pintarEditor() {
  const ap = rascunho.ap;
  amostras($('#ed-camisa'), P?.CORES_CAMISA || ['#ff4f7a', '#ffd21f', '#3ddc84', '#3b82f6'], ap.camisa, 'camisa');
  amostras($('#ed-pele'), P?.PELES || ['#ffe0cc', '#f6c9a0', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'], ap.pele, 'pele');
  amostras($('#ed-cor-cabelo'), P?.CORES_CABELO || ['#2b1d14', '#5a3825', '#e8c07a'], ap.corCabelo, 'corCabelo');
  const cabelos = P?.CABELOS || [{ id: 'curto', nome: 'Curto' }, { id: 'espetado', nome: 'Espetado' }, { id: 'coque', nome: 'Coque' }, { id: 'longo', nome: 'Longo' }, { id: 'bone', nome: 'Boné' }, { id: 'careca', nome: 'Careca' }];
  $('#ed-cabelo').innerHTML = cabelos.map((c) => `<button class="chip" data-campo="cabelo" data-valor="${c.id}" aria-pressed="${c.id === ap.cabelo}">${c.id === ap.cabelo ? ic('check') : ''}${c.nome}</button>`).join('');
}
$('#tela-editor').addEventListener('click', (e) => {
  const b = e.target.closest('[data-campo]');
  if (!b) return;
  rascunho.ap = { ...rascunho.ap, [b.dataset.campo]: b.dataset.valor };
  tocar('clique');
  pintarEditor();
  cena?.editor(rascunho.ap, areaDoPalco);
});
$('#ed-nome').addEventListener('input', (e) => { rascunho.nome = e.target.value; });
$('#ed-nome').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#ed-salvar').click(); });
$('#ed-sortear').addEventListener('click', () => {
  rascunho.ap = apAleatoria();
  tocar('sobe');
  pintarEditor();
  cena?.editor(rascunho.ap, areaDoPalco);
});
$('#ed-salvar').addEventListener('click', () => {
  const nome = rascunho.nome.trim().replace(/\s+/g, ' ');
  if (!nome) { avisar('Põe um nome'); $('#ed-nome').focus(); return; }
  const repetido = dados.jogadores.find((p) => p.id !== rascunho.id && p.nome.toLowerCase() === nome.toLowerCase());
  if (repetido) { avisar(`Já tem alguém chamado ${repetido.nome}`); return; }
  let p = rascunho.id && dados.jogadores.find((x) => x.id === rascunho.id);
  if (p) {
    p.nome = nome;
    p.ap = { ...rascunho.ap };
  } else {
    p = { id: R.novoId(), nome, ap: { ...rascunho.ap }, criadoEm: Date.now() };
    dados.jogadores.push(p);
    if (origemEditor === 'novo') porNaVaga(p.id);
  }
  salvar();
  tocar('sobe');
  avisar(`${nome} salvo`);
  mostrar(origemEditor);
});
$('#ed-excluir').addEventListener('click', async () => {
  const p = dados.jogadores.find((x) => x.id === rascunho.id);
  if (!p) return;
  const ok = await perguntar({ titulo: `Excluir ${p.nome}?`, texto: 'Os jogos passados continuam guardados com o nome.', botoes: [{ rotulo: 'Cancelar', valor: false }, { rotulo: 'Excluir', valor: true, classe: 'erro' }] });
  if (!ok) return;
  dados.jogadores = dados.jogadores.filter((x) => x.id !== p.id);
  setup.vagas = setup.vagas.map((l) => l.map((id) => (id === p.id ? null : id)));
  salvar();
  mostrar(origemEditor);
});

/* ------------------------------------------------------------- novo jogo */
// a última escalação (quem joga, duplas, cores e meta) fica salva e volta preenchida
const setup = (() => {
  const s = dados.prefs.setup || {};
  const existe = (id) => dados.jogadores.some((p) => p.id === id);
  const vagas = Array.isArray(s.vagas) && s.vagas.length === 2
    ? s.vagas.map((l) => [0, 1].map((k) => (existe(l?.[k]) ? l[k] : null)))
    : [[null, null], [null, null]];
  const cores = Array.isArray(s.cores) && s.cores.length === 2 ? s.cores.map(corLado) : [CORES_LADO[0], CORES_LADO[1]];
  return { modo: s.modo === 2 ? 2 : 4, meta: Number(s.meta) >= 100 ? Number(s.meta) : R.META_PADRAO, vagas, cores, ativa: [0, 0] };
})();
const porLado = () => setup.modo / 2;
function lembrarSetup() {
  dados.prefs.setup = { modo: setup.modo, meta: setup.meta, vagas: setup.vagas, cores: setup.cores };
  salvar();
}

function proximaVagaLivre() {
  for (let l = 0; l < 2; l++) for (let k = 0; k < porLado(); k++) if (!setup.vagas[l][k]) return [l, k]; // completa a dupla 1 primeiro
  return null;
}
function porNaVaga(id) {
  setup.vagas = setup.vagas.map((l) => l.map((x) => (x === id ? null : x)));
  let [l, k] = setup.ativa;
  if (k >= porLado() || setup.vagas[l][k]) {
    const livre = proximaVagaLivre();
    if (!livre) { avisar('As vagas estão cheias: toque numa pra trocar'); return; }
    [l, k] = livre;
  }
  setup.vagas[l][k] = id;
  setup.ativa = proximaVagaLivre() || [l, k];
  lembrarSetup();
}

RENDER.novo = () => {
  const n = porLado();
  $$('#nv-modo button').forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.modo) === setup.modo)));
  const usados = new Set(setup.vagas.flatMap((l) => l.slice(0, n)).filter(Boolean));
  $$('.lado-setup').forEach((el) => {
    const l = Number(el.dataset.lado);
    el.setAttribute('style', estiloLado(setup.cores[l]));
    $('.rotulo-lado', el).textContent = n === 1 ? `Jogador ${l + 1}` : `Dupla ${l + 1}`;
    $('.vagas', el).innerHTML = Array.from({ length: n }, (_, k) => {
      const id = setup.vagas[l][k];
      const p = id && dados.jogadores.find((x) => x.id === id);
      const ativa = setup.ativa[0] === l && setup.ativa[1] === k ? ' ativa' : '';
      if (!p) return `<button class="vaga livre${ativa}" data-vaga="${l}:${k}">Escolher</button>`;
      return `<button class="vaga${ativa}" data-vaga="${l}:${k}">${avatar(p.ap, true)}<span class="nome">${esc(p.nome)}</span><span class="tira" data-tira="${l}:${k}" aria-label="Tirar">${ic('close')}</span></button>`;
    }).join('');
    $('.cores-lado', el).innerHTML = CORES_LADO.map((c) => `<button class="amostra" style="--c:${c}" data-cor-lado="${l}" data-valor="${c}" aria-pressed="${setup.cores[l] === c}" aria-label="cor ${PALETAS[c].nome}">${ic('check')}</button>`).join('');
  });
  const lista = [...dados.jogadores].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  $('#nv-elenco').innerHTML = lista.map((p) => `<button class="chip" data-ficha="${p.id}" aria-pressed="${usados.has(p.id)}">${avatar(p.ap, true)}${esc(p.nome)}</button>`).join('')
    + `<button class="chip chip-assist" data-acao-local="criar">${ic('person_add')}Criar com boneco</button>`;
  $('#nv-dica').hidden = !lista.length;
  const custom = !R.METAS.includes(setup.meta);
  $('#nv-meta').innerHTML = R.METAS.map((m) => `<button class="chip" data-meta="${m}" aria-pressed="${setup.meta === m}">${setup.meta === m ? ic('check') : ''}${R.formatar(m)}</button>`).join('')
    + `<label class="chip" aria-pressed="${custom}">${custom ? ic('check') : ''}<input id="nv-meta-outra" inputmode="numeric" placeholder="outra" value="${custom ? setup.meta : ''}" aria-label="Outra meta"></label>`;
};

$('#tela-novo').addEventListener('click', (e) => {
  const t = e.target;
  const modo = t.closest('[data-modo]');
  if (modo) { setup.modo = Number(modo.dataset.modo); setup.ativa = proximaVagaLivre() || [0, 0]; lembrarSetup(); tocar('clique'); RENDER.novo(); return atualizarPalco(); }
  const tira = t.closest('[data-tira]');
  if (tira) {
    const [l, k] = tira.dataset.tira.split(':').map(Number);
    setup.vagas[l][k] = null;
    setup.ativa = [l, k];
    lembrarSetup();
    tocar('clique');
    RENDER.novo();
    return atualizarPalco();
  }
  const vaga = t.closest('[data-vaga]');
  if (vaga) { setup.ativa = vaga.dataset.vaga.split(':').map(Number); tocar('clique'); return RENDER.novo(); }
  const ficha = t.closest('[data-ficha]');
  if (ficha) {
    const id = ficha.dataset.ficha;
    if (ficha.getAttribute('aria-pressed') === 'true') setup.vagas = setup.vagas.map((l) => l.map((x) => (x === id ? null : x)));
    else porNaVaga(id);
    lembrarSetup();
    tocar('clique');
    RENDER.novo();
    return atualizarPalco();
  }
  if (t.closest('[data-acao-local="criar"]')) return abrirEditor(null, 'novo');
  const cor = t.closest('[data-cor-lado]');
  if (cor) {
    const l = Number(cor.dataset.corLado);
    if (setup.cores[1 - l] === cor.dataset.valor) setup.cores[1 - l] = setup.cores[l]; // troca, pra não ficarem iguais
    setup.cores[l] = cor.dataset.valor;
    lembrarSetup();
    tocar('clique');
    return RENDER.novo();
  }
  const meta = t.closest('[data-meta]');
  if (meta) { setup.meta = Number(meta.dataset.meta); lembrarSetup(); tocar('clique'); return RENDER.novo(); }
});
$('#tela-novo').addEventListener('change', (e) => {
  if (e.target.id !== 'nv-meta-outra') return;
  const v = R.lerPontos(e.target.value);
  if (v && v >= 100) { setup.meta = v; lembrarSetup(); RENDER.novo(); } else if (e.target.value) avisar('A meta precisa ser 100 ou mais');
});
$('#nv-rapido').addEventListener('submit', (e) => {
  e.preventDefault();
  const nome = $('#nv-nome').value.trim().replace(/\s+/g, ' ');
  if (!nome) return;
  let p = dados.jogadores.find((x) => x.nome.toLowerCase() === nome.toLowerCase());
  if (!p) {
    p = { id: R.novoId(), nome, ap: apAleatoria(), criadoEm: Date.now() };
    dados.jogadores.push(p);
    salvar();
  }
  porNaVaga(p.id);
  $('#nv-nome').value = '';
  tocar('sobe');
  RENDER.novo();
  atualizarPalco();
});
$('#nv-comecar').addEventListener('click', () => {
  const n = porLado();
  const lados = [0, 1].map((l) => ({
    cor: setup.cores[l],
    jogadores: setup.vagas[l].slice(0, n).map((id) => dados.jogadores.find((p) => p.id === id)).filter(Boolean),
  }));
  if (lados.some((l) => l.jogadores.length !== n)) {
    avisar(n === 1 ? 'Escolha os 2 jogadores' : 'Escolha os 4 jogadores (2 duplas)');
    return;
  }
  lembrarSetup();
  const j = R.criarJogo({ modo: setup.modo, meta: setup.meta, lados });
  dados.jogos.push(j);
  A.salvarJa(dados);
  tocar('sobe');
  abrirPlacar(j.id);
});

/* ------------------------------------------------------------- placar */
const mostrado = [0, 0];
const animNum = [0, 0];

function abrirPlacar(id) {
  jogo = dados.jogos.find((x) => x.id === id) || null;
  if (!jogo) return mostrar('inicio');
  montarArena();
  mostrar('placar');
  const [a, b] = R.totais(jogo);
  mostrado[0] = a; mostrado[1] = b;
  renderPlacar(true);
}

function montarArena() {
  $('#arena').innerHTML = jogo.lados.map((lado, l) => `
    <div class="lado" data-lado="${l}" style="${estiloLado(lado.cor)}">
      <div class="cab-lado">
        <span class="avatares">${lado.jogadores.map((p) => avatar(p.ap, true)).join('')}</span>
        <span class="nomes t-title-medium">${esc(R.nomeLado(lado))}</span>${ic('trophy', 'lider-ic')}
      </div>
      <div class="pontos"><span class="num">0</span><span class="falta t-body-medium"></span></div>
      <div class="coluna">
        <div class="trilho"><div class="enchimento"></div><span class="parada"></span>${ic('trophy', 'trofeu')}</div>
        <div class="marcas"></div>
      </div>
      <form class="entrada" data-lado="${l}" autocomplete="off">
        <button type="button" class="botao-pts menos" aria-label="Tirar pontos">${ic('remove')}</button>
        <label class="campo"><span class="campo-rotulo">Pontos</span><input inputmode="numeric" enterkeyhint="done" aria-label="Pontos de ${esc(R.nomeLado(lado))}"></label>
        <button type="submit" class="botao-pts mais" aria-label="Somar pontos">${ic('add')}</button>
      </form>
    </div>`).join('');
}

function renderPlacar(inicial = false) {
  if (!jogo) return;
  const tot = R.totais(jogo);
  const lid = R.lider(jogo);
  $('#pl-meta-num').textContent = R.formatar(jogo.meta);
  const qtd = $('#pl-qtd');
  qtd.textContent = jogo.lancamentos.length;
  qtd.toggleAttribute('data-zero', !jogo.lancamentos.length);
  $('#pl-desfazer').disabled = !jogo.lancamentos.length;
  $('#pl-som').innerHTML = ic(somLigado() ? 'volume' : 'volume_off');
  const passo = jogo.meta <= 2000 ? 500 : 1000;
  $$('#arena .lado').forEach((el) => {
    const l = Number(el.dataset.lado);
    const p = R.progresso(tot[l], jogo.meta);
    $('.enchimento', el).style.transform = `translateY(${((1 - p) * 100) / 1.2}%)`;
    el.classList.toggle('cheio', p >= 1);
    el.classList.toggle('vazio-pts', p <= 0);
    el.classList.toggle('lider', lid === l && tot[l] > 0);
    const falta = jogo.meta - tot[l];
    $('.falta', el).textContent = falta > 0 ? `faltam ${R.formatar(falta)}` : 'bateu a meta';
    if (inicial) {
      const marcas = [];
      for (let m = passo; m < jogo.meta; m += passo) marcas.push(`<i style="bottom:${(m / jogo.meta) * 100}%"><b>${m % 1000 === 0 ? m / 1000 + 'k' : R.formatar(m)}</b></i>`);
      $('.marcas', el).innerHTML = marcas.join('');
    }
    rolarNumero(l, tot[l], inicial);
  });
}

function rolarNumero(l, alvo, ja = false) {
  const el = $(`#arena .lado[data-lado="${l}"] .num`);
  if (!el) return;
  cancelAnimationFrame(animNum[l]);
  const de = mostrado[l];
  const pinta = (v) => {
    el.textContent = R.formatar(v);
    el.classList.toggle('negativo', v < 0);
  };
  if (ja || de === alvo) { mostrado[l] = alvo; pinta(alvo); return; }
  const t0 = performance.now(), dur = Math.min(900, 380 + Math.abs(alvo - de) * 0.6);
  const passo = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    mostrado[l] = Math.round(de + (alvo - de) * e);
    pinta(mostrado[l]);
    if (k < 1) animNum[l] = requestAnimationFrame(passo);
  };
  animNum[l] = requestAnimationFrame(passo);
}

function ancorasPlacar() {
  const W = window.innerWidth;
  return [0, 1].map((l) => {
    const trilho = $(`#arena .lado[data-lado="${l}"] .trilho`);
    if (!trilho) return null;
    const rt = trilho.getBoundingClientRect();
    const x = l === 0 ? Math.max(rt.left / 2, 24) : Math.min((rt.right + W) / 2, W - 24);
    return { x, y: rt.bottom - 4 };
  });
}

function reanimar(el, classe) {
  el.classList.remove('sobe', 'desce');
  void el.offsetWidth;
  el.classList.add(classe);
  setTimeout(() => el.classList.remove(classe), 900);
}

function voador(l, valor) {
  const lado = $(`#arena .lado[data-lado="${l}"]`);
  const r = $('.num', lado).getBoundingClientRect();
  const v = document.createElement('div');
  v.className = 'voador' + (valor < 0 ? ' neg' : '');
  v.setAttribute('style', estiloLado(jogo.lados[l].cor));
  v.textContent = (valor > 0 ? '+' : '') + R.formatar(valor);
  v.style.left = r.left + r.width / 2 + 'px';
  v.style.top = r.top - 12 + 'px';
  document.body.appendChild(v);
  setTimeout(() => v.remove(), 1200);
}

function topoDoEnchimento(l) {
  const rt = $(`#arena .lado[data-lado="${l}"] .trilho`).getBoundingClientRect();
  const p = R.progresso(R.total(jogo, l), jogo.meta);
  return { x: rt.left + rt.width / 2, y: rt.bottom - rt.height * p };
}

function lancar(l, sinal) {
  const form = $(`#arena .entrada[data-lado="${l}"]`);
  const input = $('input', form);
  const campo = $('.campo', form);
  const v = R.lerPontos(input.value);
  if (v === null) {
    campo.classList.remove('erro'); void campo.offsetWidth; campo.classList.add('erro');
    setTimeout(() => campo.classList.remove('erro'), 900);
    avisar(input.value.trim() ? 'Não entendi esse número' : 'Digite os pontos primeiro');
    input.focus();
    return;
  }
  const valor = sinal < 0 ? -Math.abs(v) : v;
  const ev = R.lancar(jogo, l, valor);
  A.salvarJa(dados);
  input.value = '';
  animarLancamento(ev);
}

function animarLancamento(ev) {
  const l = ev.lado;
  const lado = $(`#arena .lado[data-lado="${l}"]`);
  renderPlacar();
  voador(l, ev.valor);
  const cores = [corLado(jogo.lados[l].cor), '#6fdba8', '#ffffff', PALETAS[corLado(jogo.lados[l].cor)].sobreContainer];
  if (ev.valor > 0) {
    reanimar(lado, 'sobe');
    const forte = ev.marcos.length > 0;
    tocar(forte ? 'marco' : 'sobe');
    cena?.comemorar(l, forte);
    setTimeout(() => {
      if (!jogo) return;
      const t = topoDoEnchimento(l);
      cena?.rajada(t.x, t.y, forte ? 70 : 28, cores);
    }, 380);
    if (forte && !ev.bateu) avisar(`${R.nomeLado(jogo.lados[l])} passou de ${R.formatar(ev.marcos[ev.marcos.length - 1])}`);
    navigator.vibrate?.(forte ? [30, 40, 60] : 25);
  } else {
    reanimar(lado, 'desce');
    tocar('desce');
    cena?.lamentar(l);
    navigator.vibrate?.([60, 30, 60]);
  }
  if (ev.bateu) setTimeout(abrirVitoria, 1000);
}

$('#arena').addEventListener('submit', (e) => {
  e.preventDefault();
  lancar(Number(e.target.dataset.lado), 1);
});
$('#arena').addEventListener('click', (e) => {
  const b = e.target.closest('.menos');
  if (b) lancar(Number(b.closest('.entrada').dataset.lado), -1);
});

$('#pl-desfazer').addEventListener('click', () => {
  if (!jogo) return;
  const lanc = R.desfazer(jogo);
  if (!lanc) return;
  A.salvarJa(dados);
  tocar('desce');
  renderPlacar();
  renderGaveta();
  avisar(`Desfeito: ${R.nomeLado(jogo.lados[lanc.lado])} ${lanc.valor > 0 ? '+' : ''}${R.formatar(lanc.valor)}`);
});

$('#pl-som').addEventListener('click', () => {
  dados.prefs.som = !somLigado();
  somLigado(dados.prefs.som);
  salvar();
  renderPlacar();
  if (dados.prefs.som) tocar('sobe');
});

$('#pl-meta').addEventListener('click', async () => {
  if (!jogo) return;
  const html = `<p>Hoje vai até quanto?</p>
    <div class="chips">${R.METAS.map((m) => `<button type="button" class="chip" data-dlg-meta="${m}" aria-pressed="${jogo.meta === m}">${R.formatar(m)}</button>`).join('')}</div>
    <label class="campo"><span class="campo-rotulo">Meta</span><input id="dlg-meta" inputmode="numeric" value="${jogo.meta}"></label>`;
  const p = perguntar({ titulo: 'Meta', html, botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: 'Salvar', valor: 'ok' }] });
  const entrada = $('#dlg-meta');
  $$('[data-dlg-meta]').forEach((b) => b.addEventListener('click', () => {
    entrada.value = b.dataset.dlgMeta;
    $$('[data-dlg-meta]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  if ((await p) !== 'ok') return;
  const v = R.lerPontos(entrada.value);
  if (!v || v < 100) { avisar('A meta precisa ser 100 ou mais'); return; }
  const bateu = R.mudarMeta(jogo, v);
  A.salvarJa(dados);
  renderPlacar(true);
  requestAnimationFrame(() => cena?.reposicionar());
  if (bateu) setTimeout(abrirVitoria, 500);
});

/* gaveta de lançamentos (folha lateral) */
$('#pl-lista').addEventListener('click', () => {
  const g = $('#gaveta');
  g.hidden = !g.hidden;
  if (!g.hidden) renderGaveta();
});
$('#gaveta-fechar').addEventListener('click', () => { $('#gaveta').hidden = true; });

function renderGaveta() {
  if (!jogo || $('#gaveta').hidden) return;
  const tot = [0, 0];
  const itens = jogo.lancamentos.map((x) => {
    tot[x.lado] += x.valor;
    return { ...x, acumulado: tot[x.lado] };
  }).reverse();
  $('#lancamentos-vazio').hidden = itens.length > 0;
  $('#lista-lancamentos').innerHTML = itens.map((x) => {
    const lado = jogo.lados[x.lado];
    const hora = new Date(x.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `<li class="lanc" style="${estiloLado(lado.cor)}">
      <span class="item-texto"><span class="t-body-large">${esc(R.nomeLado(lado))}</span><span class="t-body-medium sutil">${hora} · ficou ${R.formatar(x.acumulado)}</span></span>
      <span class="val${x.valor < 0 ? ' neg' : ''}">${x.valor > 0 ? '+' : ''}${R.formatar(x.valor)}</span>
      <button class="icon-btn" data-apagar="${x.id}" aria-label="Apagar este lançamento">${ic('delete')}</button></li>`;
  }).join('');
}
$('#lista-lancamentos').addEventListener('click', (e) => {
  const b = e.target.closest('[data-apagar]');
  if (!b || !jogo) return;
  const antes = jogo.status;
  const lanc = R.removerLancamento(jogo, b.dataset.apagar);
  if (!lanc) return;
  A.salvarJa(dados);
  tocar('desce');
  renderPlacar();
  renderGaveta();
  if (antes !== 'terminado' && jogo.status === 'terminado') setTimeout(abrirVitoria, 400);
});

/* ------------------------------------------------------------- vitória */
function abrirVitoria() {
  if (!jogo || jogo.status !== 'terminado' || telaAtual !== 'placar') return;
  const l = jogo.vencedor;
  const lado = jogo.lados[l];
  const tot = R.totais(jogo);
  $('#gaveta').hidden = true;
  document.activeElement?.blur?.();
  $('#vit-titulo').innerHTML = [...'Bateu!'].map((c, i) => `<span style="animation-delay:${i * 0.06}s">${c}</span>`).join('');
  $('#vit-nomes').textContent = `${R.nomeLado(lado)} ${jogo.modo === 4 ? 'venceram' : 'venceu'}`;
  $('#vit-placar').innerHTML = `<span class="c" style="--c:${corLado(jogo.lados[0].cor)}">${R.formatar(tot[0])}</span> <span class="x">×</span> <span class="c" style="--c:${corLado(jogo.lados[1].cor)}">${R.formatar(tot[1])}</span>`;
  $('#vit-info').textContent = `meta ${R.formatar(jogo.meta)} · ${R.duracao((jogo.terminadoEm || Date.now()) - jogo.criadoEm)} · ${jogo.lancamentos.length} lançamentos`;
  $('#vitoria').hidden = false;
  document.body.classList.add('em-vitoria');
  tocar('vitoria');
  navigator.vibrate?.([80, 60, 80, 60, 200]);
  const c = corLado(lado.cor);
  cena?.vitoria(l, [c, PALETAS[c].sobreContainer, '#6fdba8', '#ffffff', '#ffb961', '#c1c1ff']);
}

function fecharVitoria(reanimarCena = true) {
  if ($('#vitoria').hidden) return;
  $('#vitoria').hidden = true;
  document.body.classList.remove('em-vitoria');
  if (reanimarCena) cena?.fimVitoria();
}

$('#vit-engano').addEventListener('click', () => {
  if (!jogo) return;
  R.desfazer(jogo);
  A.salvarJa(dados);
  fecharVitoria();
  renderPlacar();
  avisar('Último lançamento desfeito: o jogo continua');
});
$('#vit-inicio').addEventListener('click', () => { fecharVitoria(); mostrar('inicio'); });
$('#vit-revanche').addEventListener('click', () => revanche(jogo));

function revanche(base) {
  if (!base) return;
  const j = R.criarJogo({ modo: base.modo, meta: base.meta, lados: base.lados });
  dados.jogos.push(j);
  A.salvarJa(dados);
  fecharVitoria();
  tocar('sobe');
  abrirPlacar(j.id);
}

/* ------------------------------------------------------------- cartões de jogo, histórico */
function cartaoJogo(j, emAndamento = false) {
  const tot = R.totais(j);
  const data = new Date(j.terminadoEm || j.atualizadoEm);
  const quando = data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) + ', ' + data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const times = j.lados.map((lado, l) => `<span class="time${j.vencedor === l ? ' ganhou' : ''}" style="--c:${corLado(lado.cor)}"><span class="n">${esc(R.nomeLado(lado))}</span><span class="p">${R.formatar(tot[l])}</span></span>`);
  const barras = j.lados.map((lado, l) => {
    const c = corLado(lado.cor);
    return `<span class="barrinha" style="--c:${c};--t:${PALETAS[c].trilho}"><i style="width:${R.progresso(tot[l], j.meta) * 100}%"></i></span>`;
  }).join('');
  const estado = j.status === 'abandonado' ? 'encerrado sem vencedor' : j.status === 'terminado' ? R.duracao(j.terminadoEm - j.criadoEm) : `${j.lancamentos.length} lançamentos`;
  const acoes = emAndamento ? `<span class="cartao-acoes">
      <button class="btn btn-text erro" data-excluir="${j.id}">Excluir</button>
      <button class="btn btn-text" data-encerrar="${j.id}">Encerrar</button>
      <button class="btn btn-tonal" data-jogo="${j.id}">${ic('play')}Continuar</button></span>` : '';
  const tag = emAndamento ? 'div' : 'button';
  return `<${tag} class="cartao-jogo" data-jogo="${j.id}"><span class="confronto">${times[0]}<span class="x">×</span>${times[1]}</span>
    <span class="barrinhas">${barras}</span>
    <span class="rodape-cartao"><span>${quando}</span><span>meta ${R.formatar(j.meta)} · ${estado}</span></span>${acoes}</${tag}>`;
}

async function excluirJogo(id, depois) {
  const ok = await perguntar({ titulo: 'Excluir este jogo?', texto: 'Não dá pra desfazer.', botoes: [{ rotulo: 'Cancelar', valor: false }, { rotulo: 'Excluir', valor: true, classe: 'erro' }] });
  if (!ok) return;
  dados.jogos = dados.jogos.filter((x) => x.id !== id);
  A.salvarJa(dados);
  depois?.();
}

RENDER.historico = () => {
  const lista = jogosPassados();
  $('#historico-vazio').hidden = lista.length > 0;
  $('#lista-historico').innerHTML = lista.map((j) => `<li>${cartaoJogo(j)}</li>`).join('');
};
let detalheId = null;
$('#lista-historico').addEventListener('click', (e) => {
  const b = e.target.closest('[data-jogo]');
  if (!b) return;
  detalheId = b.dataset.jogo;
  mostrar('detalhe');
});

$('#bk-exportar').addEventListener('click', () => { A.exportar(dados); avisar('Backup baixado'); });
$('#bk-importar').addEventListener('change', async (e) => {
  const arq = e.target.files?.[0];
  if (!arq) return;
  try {
    const r = A.importar(dados, await arq.text(), { novaAparencia: apAleatoria, cores: CORES_LADO });
    avisar(`Backup aberto: ${r.jogos} jogos, ${r.jogadores} jogadores`);
    RENDER.historico();
    atualizarPalco();
  } catch (err) {
    avisar(err.message || 'Arquivo inválido');
  }
  e.target.value = '';
});

/* ------------------------------------------------------------- detalhe com gráfico */
function grafico(j) {
  const s = R.serie(j);
  const W = 520, H = 220, m = { e: 44, d: 14, t: 14, b: 22 };
  const valores = s.flat().concat([j.meta, 0]);
  const min = Math.min(...valores), max = Math.max(...valores);
  const x = (i) => m.e + (i / Math.max(1, s.length - 1)) * (W - m.e - m.d);
  const y = (v) => m.t + (1 - (v - min) / (max - min || 1)) * (H - m.t - m.b);
  const linha = (l) => s.map((p, i) => `${x(i).toFixed(1)},${y(p[l]).toFixed(1)}`).join(' ');
  const fim = s[s.length - 1];
  const metaTxt = j.meta >= 1000 ? (j.meta / 1000).toString().replace('.', ',') + 'k' : j.meta;
  return `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pontos ao longo do jogo">
    <line x1="${m.e}" x2="${W - m.d}" y1="${y(0)}" y2="${y(0)}" stroke="#404943" stroke-width="1"/>
    <line x1="${m.e}" x2="${W - m.d}" y1="${y(j.meta)}" y2="${y(j.meta)}" stroke="#8a938c" stroke-width="1" stroke-dasharray="4 4"/>
    <text x="${m.e - 8}" y="${y(j.meta) + 4}" text-anchor="end">meta ${metaTxt}</text>
    <text x="${m.e - 8}" y="${y(0) + 4}" text-anchor="end">0</text>
    ${[0, 1].map((l) => `<polyline points="${linha(l)}" fill="none" stroke="${corLado(j.lados[l].cor)}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${x(s.length - 1)}" cy="${y(fim[l])}" r="4.5" fill="${corLado(j.lados[l].cor)}"/>`).join('')}
  </svg>`;
}

RENDER.detalhe = () => {
  const j = dados.jogos.find((x) => x.id === detalheId);
  if (!j) return mostrar('historico', { historico: false });
  const fim = j.terminadoEm || j.atualizadoEm;
  const data = new Date(j.criadoEm).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  const acum = [0, 0];
  const linhas = j.lancamentos.map((x) => {
    acum[x.lado] += x.valor;
    return `<li class="lanc" style="${estiloLado(j.lados[x.lado].cor)}">
      <span class="item-texto"><span class="t-body-large">${esc(R.nomeLado(j.lados[x.lado]))}</span><span class="t-body-medium sutil">${new Date(x.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${R.formatar(acum[0])} × ${R.formatar(acum[1])}</span></span>
      <span class="val${x.valor < 0 ? ' neg' : ''}">${x.valor > 0 ? '+' : ''}${R.formatar(x.valor)}</span></li>`;
  }).join('');
  const venc = j.vencedor === 0 || j.vencedor === 1 ? `${ic('trophy')}${esc(R.nomeLado(j.lados[j.vencedor]))}` : 'sem vencedor';
  $('#detalhe').innerHTML = `
    ${cartaoJogo(j).replace(/^<button/, '<div').replace(/<\/button>$/, '</div>')}
    <div class="chips resumo"><span class="chip">${venc}</span><span class="chip">${data}</span><span class="chip">${R.duracao(fim - j.criadoEm)}</span><span class="chip">${j.modo} jogadores</span></div>
    ${grafico(j)}
    <ol class="lista">${linhas || '<li class="vazio">sem lançamentos</li>'}</ol>
    <div class="acoes"><button class="btn btn-text erro" id="dt-excluir">${ic('delete')}Excluir</button><span class="espaco"></span><button class="btn btn-filled" id="dt-revanche">${ic('replay')}Jogar de novo</button></div>`;
  $('#dt-excluir').onclick = () => excluirJogo(j.id, () => mostrar('historico'));
  $('#dt-revanche').onclick = () => revanche(j);
};

/* ------------------------------------------------------------- demonstração */
// ?demo: turma e jogo de exemplo (gaveta separada no armazém, os dados reais ficam intactos)
function semearDemo() {
  if (!dados.jogadores.length) {
    const turma = [
      ['Vó Cida', { camisa: '#ff4f7a', pele: '#f6c9a0', cabelo: 'coque', corCabelo: '#9aa3ad' }],
      ['Tio Zé', { camisa: '#ffd21f', pele: '#c68642', cabelo: 'bone', corCabelo: '#151515' }],
      ['Bia', { camisa: '#8b5cf6', pele: '#8d5524', cabelo: 'longo', corCabelo: '#2b1d14' }],
      ['Caio', { camisa: '#3ddc84', pele: '#e0ac69', cabelo: 'espetado', corCabelo: '#2b1d14' }],
    ];
    turma.forEach(([nome, ap], i) => dados.jogadores.push({ id: 'demo' + i, nome, ap, criadoEm: Date.now() }));
  }
  let j = jogosAndamento()[0];
  if (!j) {
    const p = dados.jogadores;
    j = R.criarJogo({ modo: 4, meta: 3000, lados: [{ cor: CORES_LADO[0], jogadores: [p[0], p[1]] }, { cor: CORES_LADO[2], jogadores: [p[2], p[3]] }] });
    const t0 = Date.now() - 50 * 60000;
    [[0, 520], [1, 310], [0, 735], [1, 455], [0, -100], [1, 280], [0, 610]].forEach(([l, v], k) => R.lancar(j, l, v, t0 + k * 7 * 60000));
    dados.jogos.push(j);
    A.salvarJa(dados);
  }
  return j;
}

/* ------------------------------------------------------------- partida */
trocarIcones(document);
history.replaceState({ tela: 'inicio' }, '');
mostrar('inicio', { historico: false });
if (A.DEMO) abrirPlacar(semearDemo().id);
window.addEventListener('pagehide', () => A.salvarJa(dados));
document.addEventListener('visibilitychange', () => { if (document.hidden) A.salvarJa(dados); });

// gancho pra testes automatizados (não muda nada no app)
window.__bateu = { dados, pronto3D, get cena() { return cena; }, get jogo() { return jogo; }, abrirPlacar, lancar };
