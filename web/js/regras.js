// Regras puras do placar (sem DOM): dá pra testar no Node.

export const META_PADRAO = 3000;
export const METAS = [1500, 2000, 3000, 5000];
export const LIMITE_LANCAMENTO = 100000;

export function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Lê o que a pessoa digitou ("1.250", "-100", " 50 ") e devolve um inteiro, ou null. */
export function lerPontos(texto) {
  if (texto == null) return null;
  const limpo = String(texto).trim().replace(/[\s.]/g, '').replace(/^\+/, '').replace('−', '-');
  if (!/^-?\d+$/.test(limpo)) return null;
  const n = parseInt(limpo, 10);
  if (!Number.isFinite(n) || n === 0 || Math.abs(n) > LIMITE_LANCAMENTO) return null;
  return n;
}

export function criarJogo({ modo, meta, lados }) {
  if (modo !== 2 && modo !== 4) throw new Error('modo precisa ser 2 ou 4');
  const porLado = modo / 2;
  if (!Array.isArray(lados) || lados.length !== 2) throw new Error('precisa de 2 lados');
  lados.forEach((l, i) => {
    if (!l.jogadores || l.jogadores.length !== porLado) throw new Error(`lado ${i + 1} precisa de ${porLado} jogador(es)`);
  });
  const agora = Date.now();
  return {
    id: novoId(),
    modo,
    meta: Math.max(100, Math.round(meta || META_PADRAO)),
    lados: lados.map((l) => ({
      cor: l.cor,
      // cópia dos jogadores: o jogo continua legível mesmo se alguém for apagado depois
      jogadores: l.jogadores.map((j) => ({ id: j.id, nome: j.nome, ap: { ...j.ap } })),
    })),
    lancamentos: [],
    status: 'andamento',
    vencedor: null,
    criadoEm: agora,
    atualizadoEm: agora,
    terminadoEm: null,
  };
}

export function total(jogo, lado) {
  let s = 0;
  for (const l of jogo.lancamentos) if (l.lado === lado) s += l.valor;
  return s;
}

export function totais(jogo) {
  return [total(jogo, 0), total(jogo, 1)];
}

/** 0..1 para a barra (negativo fica vazio, acima da meta fica cheio). */
export function progresso(pontos, meta) {
  if (!(meta > 0)) return 0;
  return Math.min(1, Math.max(0, pontos / meta));
}

/** null = ninguém bateu; 0/1 = lado vencedor; 'empate' = os dois passaram com o mesmo total. */
export function quemBateu(jogo) {
  const [a, b] = totais(jogo);
  if (a < jogo.meta && b < jogo.meta) return null;
  if (a === b) return 'empate';
  return a > b ? 0 : 1;
}

export function lider(jogo) {
  const [a, b] = totais(jogo);
  if (a === b) return null;
  return a > b ? 0 : 1;
}

/** Marcos (múltiplos de `passo`) que o placar cruzou subindo. */
export function marcosCruzados(antes, depois, passo = 1000) {
  const r = [];
  if (depois <= antes) return r;
  for (let m = (Math.floor(antes / passo) + 1) * passo; m <= depois; m += passo) if (m > 0) r.push(m);
  return r;
}

/**
 * Lança pontos num lado e diz o que aconteceu (pra UI decidir a animação).
 * Muda o jogo no lugar.
 */
export function lancar(jogo, lado, valor, agora = Date.now()) {
  if (lado !== 0 && lado !== 1) throw new Error('lado inválido');
  if (!Number.isInteger(valor) || valor === 0) throw new Error('valor inválido');
  const antes = total(jogo, lado);
  const lanc = { id: novoId(), lado, valor, em: agora };
  jogo.lancamentos.push(lanc);
  jogo.atualizadoEm = agora;
  const depois = antes + valor;
  const bateu = atualizarStatus(jogo, agora);
  return { lanc, lado, antes, depois, valor, marcos: marcosCruzados(antes, depois), bateu };
}

/** Tira um lançamento (desfazer ou apagar da lista). */
export function removerLancamento(jogo, idLanc, agora = Date.now()) {
  const i = jogo.lancamentos.findIndex((l) => l.id === idLanc);
  if (i < 0) return null;
  const [lanc] = jogo.lancamentos.splice(i, 1);
  jogo.atualizadoEm = agora;
  atualizarStatus(jogo, agora);
  return lanc;
}

export function desfazer(jogo, agora = Date.now()) {
  const ult = jogo.lancamentos[jogo.lancamentos.length - 1];
  return ult ? removerLancamento(jogo, ult.id, agora) : null;
}

/**
 * Recalcula status/vencedor. Devolve true se o jogo ACABOU de terminar agora
 * (pra disparar a festa só uma vez).
 */
export function atualizarStatus(jogo, agora = Date.now()) {
  if (jogo.status === 'abandonado') return false;
  const q = quemBateu(jogo);
  if (q === 0 || q === 1) {
    const novo = jogo.status !== 'terminado' || jogo.vencedor !== q;
    jogo.status = 'terminado';
    jogo.vencedor = q;
    if (novo) jogo.terminadoEm = agora;
    return novo;
  }
  jogo.status = 'andamento';
  jogo.vencedor = null;
  jogo.terminadoEm = null;
  return false;
}

export function mudarMeta(jogo, meta, agora = Date.now()) {
  jogo.meta = Math.max(100, Math.round(meta));
  jogo.atualizadoEm = agora;
  return atualizarStatus(jogo, agora);
}

export function nomeLado(lado) {
  return lado.jogadores.map((j) => j.nome).join(' & ');
}

/** Totais acumulados depois de cada lançamento (para o gráfico do histórico). */
export function serie(jogo) {
  const s = [[0, 0]];
  let a = 0, b = 0;
  for (const l of jogo.lancamentos) {
    if (l.lado === 0) a += l.valor; else b += l.valor;
    s.push([a, b]);
  }
  return s;
}

export function duracao(ms) {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 1) return 'menos de 1 min';
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h ${String(m).padStart(2, '0')}min` : `${h}h`;
}

export function formatar(n) {
  const s = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '−' : '') + s;
}

/** Vitórias/jogos de cada jogador, a partir do histórico. */
export function estatisticas(jogos) {
  const r = {};
  for (const j of jogos) {
    if (j.status !== 'terminado') continue;
    j.lados.forEach((lado, i) => {
      for (const p of lado.jogadores) {
        const e = (r[p.id] ||= { jogos: 0, vitorias: 0 });
        e.jogos++;
        if (j.vencedor === i) e.vitorias++;
      }
    });
  }
  return r;
}
