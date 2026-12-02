// Tudo fica no localStorage do aparelho: jogadores, jogos em andamento e jogos passados.

// ?demo usa uma gaveta separada: dá pra mostrar o app sem mexer nos jogos de verdade
export const DEMO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
const CHAVE = DEMO ? 'bateu:demo' : 'bateu:v1';

function vazio() {
  return { versao: 1, jogadores: [], jogos: [], prefs: { som: true } };
}

export function carregar() {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (!bruto) return vazio();
    const d = JSON.parse(bruto);
    if (!d || typeof d !== 'object') return vazio();
    return {
      versao: 1,
      jogadores: Array.isArray(d.jogadores) ? d.jogadores : [],
      jogos: Array.isArray(d.jogos) ? d.jogos : [],
      prefs: { som: true, ...(d.prefs || {}) },
    };
  } catch {
    return vazio();
  }
}

let pendente = null;
export function salvar(dados) {
  // junta várias mudanças seguidas numa escrita só
  if (pendente) return;
  pendente = setTimeout(() => salvarJa(dados), 120);
}

export function salvarJa(dados) {
  clearTimeout(pendente);
  pendente = null;
  try {
    localStorage.setItem(CHAVE, JSON.stringify(dados));
    return true;
  } catch (e) {
    console.warn('não consegui salvar', e);
    return false;
  }
}

export function exportar(dados) {
  const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  const d = new Date();
  const dia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  a.href = URL.createObjectURL(blob);
  a.download = `bateu-backup-${dia}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const hora = (iso) => {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? t : Date.now();
};

/**
 * Converte o historico_buraco.json do placar antigo de terminal (buraco.py, 2 jogadores)
 * pro formato do Bateu!. Jogadores são casados pelo nome; quem não existe é criado.
 */
export function converterAntigo(d, jogadoresAtuais, { novaAparencia, cores }) {
  const jogadores = [];
  const porNome = new Map(jogadoresAtuais.map((p) => [p.nome.toLowerCase(), p]));
  const pessoa = (nome) => {
    const chave = String(nome).trim().toLowerCase();
    let p = porNome.get(chave);
    if (!p) {
      const bonito = String(nome).trim().replace(/^./, (c) => c.toUpperCase());
      p = { id: 'py-' + chave.replace(/[^a-z0-9]+/g, '-'), nome: bonito, ap: novaAparencia(), criadoEm: Date.now() };
      porNome.set(chave, p);
      jogadores.push(p);
    }
    return p;
  };
  const jogos = [];
  for (const j of d.jogos) {
    if (!j || !Array.isArray(j.jogadores) || j.jogadores.length !== 2 || !Array.isArray(j.rodadas)) continue;
    const ps = j.jogadores.map(pessoa);
    const ini = hora(j.iniciado_em), fim = hora(j.encerrado_em || j.atualizado_em);
    const lancamentos = [];
    j.rodadas.forEach((r, k) => {
      const em = Math.round(ini + ((fim - ini) * (k + 1)) / (j.rodadas.length + 1));
      j.jogadores.forEach((nome, lado) => {
        const v = Math.round(Number(r?.[nome]) || 0);
        if (v) lancamentos.push({ id: `py-${j.id}-${k}-${lado}`, lado, valor: v, em });
      });
    });
    const venc = j.vencedor == null ? null : j.jogadores.indexOf(j.vencedor);
    const status = j.status === 'em_andamento' ? 'andamento' : venc === 0 || venc === 1 ? 'terminado' : 'abandonado';
    jogos.push({
      id: 'py-' + j.id,
      nome: j.nome || '',
      modo: 2,
      meta: Math.max(100, Math.round(Number(j.meta) || 3000)),
      lados: ps.map((p, l) => ({ cor: cores[l], jogadores: [{ id: p.id, nome: p.nome, ap: { ...p.ap } }] })),
      lancamentos,
      status,
      vencedor: status === 'terminado' ? venc : null,
      criadoEm: ini,
      atualizadoEm: hora(j.atualizado_em || j.encerrado_em),
      terminadoEm: status === 'andamento' ? null : fim,
    });
  }
  return { jogadores, jogos };
}

/**
 * Junta um backup aos dados atuais (não apaga nada; ids repetidos ficam com a versão mais nova).
 * Aceita backup do Bateu! e o historico_buraco.json do placar antigo.
 */
export function importar(dados, texto, opcoes) {
  let d = JSON.parse(texto);
  if (d && Array.isArray(d.jogos) && !Array.isArray(d.jogadores) && d.jogos.some((j) => Array.isArray(j?.rodadas))) {
    d = converterAntigo(d, dados.jogadores, opcoes);
  }
  if (!d || !Array.isArray(d.jogadores) || !Array.isArray(d.jogos)) throw new Error('arquivo não é um backup do Bateu!');
  const junta = (atual, novos, campoData) => {
    const m = new Map(atual.map((x) => [x.id, x]));
    for (const n of novos) {
      if (!n || !n.id) continue;
      const v = m.get(n.id);
      if (!v || (n[campoData] || 0) > (v[campoData] || 0)) m.set(n.id, n);
    }
    return [...m.values()];
  };
  dados.jogadores = junta(dados.jogadores, d.jogadores, 'criadoEm');
  dados.jogos = junta(dados.jogos, d.jogos, 'atualizadoEm');
  salvarJa(dados);
  return { jogadores: d.jogadores.length, jogos: d.jogos.length };
}
