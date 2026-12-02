// node testes/regras.test.mjs
import assert from 'node:assert/strict';
import * as R from '../web/js/regras.js';

const ana = { id: 'a', nome: 'Ana', ap: {} }, bia = { id: 'b', nome: 'Bia', ap: {} };
const caio = { id: 'c', nome: 'Caio', ap: {} }, duda = { id: 'd', nome: 'Duda', ap: {} };
let ok = 0;
const t = (nome, fn) => { fn(); ok++; console.log('ok -', nome); };

t('lerPontos aceita formatos comuns', () => {
  assert.equal(R.lerPontos('1250'), 1250);
  assert.equal(R.lerPontos('1.250'), 1250);
  assert.equal(R.lerPontos(' -100 '), -100);
  assert.equal(R.lerPontos('+50'), 50);
  assert.equal(R.lerPontos('−30'), -30);
  assert.equal(R.lerPontos(''), null);
  assert.equal(R.lerPontos('0'), null);
  assert.equal(R.lerPontos('abc'), null);
  assert.equal(R.lerPontos('12,5'), null);
  assert.equal(R.lerPontos('999999'), null);
});

t('criarJogo valida jogadores por modo', () => {
  assert.throws(() => R.criarJogo({ modo: 4, meta: 3000, lados: [{ jogadores: [ana] }, { jogadores: [bia] }] }));
  assert.throws(() => R.criarJogo({ modo: 3, meta: 3000, lados: [] }));
  const j = R.criarJogo({ modo: 2, meta: 3000, lados: [{ cor: '#f00', jogadores: [ana] }, { cor: '#00f', jogadores: [bia] }] });
  assert.equal(j.status, 'andamento');
  assert.equal(R.nomeLado(j.lados[0]), 'Ana');
});

t('lançar soma, tira e detecta a batida uma vez só', () => {
  const j = R.criarJogo({ modo: 4, meta: 3000, lados: [{ jogadores: [ana, bia] }, { jogadores: [caio, duda] }] });
  assert.equal(R.nomeLado(j.lados[0]), 'Ana & Bia');
  let e = R.lancar(j, 0, 1200);
  assert.deepEqual([e.antes, e.depois, e.bateu], [0, 1200, false]);
  assert.deepEqual(e.marcos, [1000]);
  e = R.lancar(j, 1, -150);
  assert.deepEqual(R.totais(j), [1200, -150]);
  assert.equal(R.lider(j), 0);
  e = R.lancar(j, 0, 1900);
  assert.equal(e.bateu, true);
  assert.deepEqual(e.marcos, [2000, 3000]);
  assert.equal(j.status, 'terminado');
  assert.equal(j.vencedor, 0);
  e = R.lancar(j, 0, 10); // já tinha batido: não festeja de novo
  assert.equal(e.bateu, false);
});

t('desfazer reabre o jogo', () => {
  const j = R.criarJogo({ modo: 2, meta: 1000, lados: [{ jogadores: [ana] }, { jogadores: [bia] }] });
  R.lancar(j, 1, 1100);
  assert.equal(j.vencedor, 1);
  R.desfazer(j);
  assert.equal(j.status, 'andamento');
  assert.equal(j.vencedor, null);
  assert.equal(R.desfazer(j), null);
});

t('empate acima da meta não define vencedor', () => {
  const j = R.criarJogo({ modo: 2, meta: 1000, lados: [{ jogadores: [ana] }, { jogadores: [bia] }] });
  R.lancar(j, 0, 1200); // bateu
  R.lancar(j, 1, 1200); // empatou acima da meta
  assert.equal(R.quemBateu(j), 'empate');
  assert.equal(j.status, 'andamento');
});

t('mudar a meta pode fazer alguém bater', () => {
  const j = R.criarJogo({ modo: 2, meta: 3000, lados: [{ jogadores: [ana] }, { jogadores: [bia] }] });
  R.lancar(j, 0, 1600);
  assert.equal(R.mudarMeta(j, 1500), true);
  assert.equal(j.vencedor, 0);
});

t('progresso, série, formatação e estatísticas', () => {
  assert.equal(R.progresso(-50, 3000), 0);
  assert.equal(R.progresso(1500, 3000), 0.5);
  assert.equal(R.progresso(4000, 3000), 1);
  assert.equal(R.formatar(-12500), '−12.500');
  assert.equal(R.duracao(75 * 60000), '1h 15min');
  const j = R.criarJogo({ modo: 2, meta: 500, lados: [{ jogadores: [ana] }, { jogadores: [bia] }] });
  R.lancar(j, 0, 200); R.lancar(j, 1, 600);
  assert.deepEqual(R.serie(j), [[0, 0], [200, 0], [200, 600]]);
  const est = R.estatisticas([j]);
  assert.deepEqual(est.b, { jogos: 1, vitorias: 1 });
  assert.deepEqual(est.a, { jogos: 1, vitorias: 0 });
});

console.log(`\n${ok} testes passaram`);
