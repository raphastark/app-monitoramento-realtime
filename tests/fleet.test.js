import test from 'node:test';
import assert from 'node:assert/strict';
import { enrichPositions, readFleetCatalog } from '../server/fleet.js';
import handler from '../api/sppo.js';

const entry = {
  id: 'B51000', nome_chassi: 'MODELO EXEMPLO EURO V', ano_fabricacao: '2025',
  carroceria: 'CARROCERIA EXEMPLO', tipo_veiculo: 'Ônibus urbano',
  placa: 'PRIVADO', status: 'PRIVADO', permission: 'PRIVADO', token: 'PRIVADO',
};
const snapshot = {
  version: 1, referenceDate: '2026-11-24', emissionStandard: 'Euro VI',
  sourceUrl: 'https://example.com/private-sheet', vehicles: [entry],
};

test('vincula o ID exato, corrigindo Euro V para VI conforme o cadastro autorizado', () => {
  const catalog = readFleetCatalog(JSON.stringify(snapshot));
  const [vehicle] = enrichPositions([{ ordem: ' b51000 ', linha: 'EXEMPLO' }], catalog);
  assert.equal(catalog.status, 'ready');
  assert.deepEqual(vehicle.cadastro, {
    nome_chassi: 'MODELO EXEMPLO EURO VI', ano_fabricacao: '2025',
    carroceria: 'CARROCERIA EXEMPLO', tipo_veiculo: 'Ônibus urbano',
    padrao_emissao: 'Euro VI', data_referencia: '2026-11-24',
  });
  assert.ok(!JSON.stringify(vehicle).includes('PRIVADO'));
  assert.ok(!JSON.stringify(vehicle).includes('private-sheet'));
});

test('não mistura B/C, não remove veículos sem cadastro e não muda Euro VI já correto', () => {
  const catalog = readFleetCatalog(JSON.stringify({ ...snapshot, vehicles: [{ ...entry, nome_chassi: 'MODELO L EURO VI' }] }));
  const result = enrichPositions([{ ordem: 'B51000' }, { ordem: 'C51000' }, { ordem: '51000' }], catalog);
  assert.equal(result.length, 3);
  assert.equal(result[0].cadastro.nome_chassi, 'MODELO L EURO VI');
  assert.equal(result[1].cadastro, null);
  assert.equal(result[2].cadastro, null);
});

test('cadastro ausente ou inválido não impede o GPS e duplicatas são rejeitadas', () => {
  assert.equal(readFleetCatalog().status, 'not_configured');
  for (const raw of ['{', 'null', '{}', JSON.stringify({ ...snapshot, referenceDate: '2026-02-30' }),
    JSON.stringify({ ...snapshot, vehicles: [entry, { ...entry, id: ' b51000 ' }] }),
    JSON.stringify({ ...snapshot, vehicles: [null] })]) {
    const catalog = readFleetCatalog(raw);
    assert.equal(catalog.status, 'invalid');
    assert.deepEqual(enrichPositions([{ ordem: 'B51000' }], catalog), [{ ordem: 'B51000', cadastro: null }]);
  }
});

test('campos cadastrais vazios continuam desconhecidos', () => {
  const catalog = readFleetCatalog(JSON.stringify({ ...snapshot, vehicles: [{ id: 'TESTE' }] }));
  const [vehicle] = enrichPositions([{ ordem: 'TESTE' }], catalog);
  assert.equal(vehicle.cadastro.nome_chassi, null);
  assert.equal(vehicle.cadastro.ano_fabricacao, null);
  assert.equal(vehicle.cadastro.carroceria, null);
});

test('rota combina GPS e cadastro sem vazar outros campos e preserva GPS se cadastro quebrar', async t => {
  const saved = { token: process.env.NOVACAP_GPS_TOKEN, fleet: process.env.NOVACAP_FLEET_JSON };
  t.after(() => {
    for (const [key, value] of [['NOVACAP_GPS_TOKEN', saved.token], ['NOVACAP_FLEET_JSON', saved.fleet]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  process.env.NOVACAP_GPS_TOKEN = 'A'.repeat(64);
  t.mock.method(globalThis, 'fetch', async () => Response.json([{
    id_veiculo: 'B51000', servico: 'TESTE', latitude: -22.9, longitude: -43.2,
    datetime: new Date().toISOString(), velocidade: 0,
  }]));
  for (const [raw, expectedStatus] of [[JSON.stringify(snapshot), 'ready'], ['{', 'invalid']]) {
    process.env.NOVACAP_FLEET_JSON = raw;
    const response = {
      setHeader() {}, status(code) { this.code = code; return this; },
      json(body) { this.body = body; return this; },
    };
    await handler({ method: 'GET' }, response);
    assert.equal(response.code, 200);
    assert.equal(response.body.veiculos.length, 1);
    assert.equal(response.body.cadastroFrota.status, expectedStatus);
    assert.equal(response.body.cadastroFrota.totalVeiculos, expectedStatus === 'ready' ? 1 : null);
    assert.ok(!JSON.stringify(response.body).includes('PRIVADO'));
    assert.equal(response.body.veiculos[0].cadastro?.padrao_emissao ?? null, expectedStatus === 'ready' ? 'Euro VI' : null);
  }
});
