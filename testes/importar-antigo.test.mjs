// node testes/importar-antigo.test.mjs  (usa o historico_buraco.json do placar antigo, se existir)
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { converterAntigo } from '../web/js/armazem.js';
import * as R from '../web/js/regras.js';

const exemplo = { jogos: [{ id: 'x1', nome: 'teste', status: 'encerrado', iniciado_em: '2026-05-05T00:38:16', encerrado_em: '2026-05-05T01:38:16', meta: 500, jogadores: ['ana', 'bia'], vencedor: 'ana', rodadas: [{ ana: 510, bia: 5 }, { ana: 0, bia: -100 }] }] };
const op = { novaAparencia: () => ({ camisa: '#fff', pele: '#fff', cabelo: 'curto', corCabelo: '#000' }), cores: ['#00f', '#f00'] };
const r = converterAntigo(exemplo, [{ id: 'ja', nome: 'Ana', ap: {} }], op);
assert.equal(r.jogadores.length, 1, 'ana já existia, só bia é nova');
assert.equal(r.jogadores[0].nome, 'Bia');
const j = r.jogos[0];
assert.deepEqual(R.totais(j), [510, -95]);
assert.equal(j.status, 'terminado');
assert.equal(j.vencedor, 0);
assert.equal(j.lados[0].jogadores[0].id, 'ja');
console.log('ok - exemplo convertido');

const real = '../Buraco/historico_buraco.json';
if (existsSync(real)) {
  const d = JSON.parse(readFileSync(real, 'utf8'));
  const c = converterAntigo(d, [], op);
  for (const [i, jg] of c.jogos.entries()) {
    const orig = d.jogos.filter((x) => x.jogadores?.length === 2)[i];
    if (orig.placar_final) assert.deepEqual(R.totais(jg), orig.jogadores.map((n) => orig.placar_final[n]), 'placar final bate com o antigo');
  }
  console.log(`ok - histórico real: ${c.jogos.length} jogos, ${c.jogadores.length} jogadores, placares conferem`);
}
