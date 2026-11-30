import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePositions } from '../server/novacap.js';
import { isOutOfService } from '../shared/service.js';
import { selectMapPositions } from '../src/hooks/mapPositions.js';
import { expirePositions, mergePositions } from '../src/hooks/positions.js';

const now = Date.parse('2026-11-29T23:50:00Z');
const raw = (id, servico, age = 30_000, extra = {}) => ({
  id_veiculo: id, servico, datetime: new Date(now - age).toISOString(),
  latitude: -22.9, longitude: -43.2, velocidade: 0, ...extra,
});
const normalized = (...records) => normalizePositions(records, now);

test('serviços não operacionais: nulo/vazio, garagem, manutenção, treino e fora de operação', () => {
  for (const service of [null, '', '  ', 'GARAGEM', ' garagem ', 'Manutenção', 'MANUTENCAO',
    'TREINO', 'FORA DE OP', 'Fora de Operação', ' FORA  DE  OPERACAO ', 'FORA DE OP.']) {
    assert.equal(isOutOfService(service), true, String(service));
    const positions = normalized(raw('TESTE', service));
    assert.equal(positions.length, 1, 'A API conserva o registro que substitui a linha anterior');
    assert.equal(positions[0].foraServico, true);
    assert.deepEqual(selectMapPositions(positions), [], String(service));
  }
});

test('campo ausente ou malformado continua desconhecido; não equivale a nulo explícito', () => {
  for (const service of [undefined, false, 371, [], {}]) {
    const positions = normalized(raw('TESTE', service));
    assert.equal(positions[0].linha, '');
    assert.equal(positions[0].foraServico, false);
    assert.equal(selectMapPositions(positions).length, 1);
  }
});

test('linha normal, variante, noturna e linha nova continuam no mapa mesmo paradas', () => {
  for (const service of ['371', 'SV624', 'SP265', 'SN624', '999']) {
    const positions = normalized(raw('TESTE', service));
    assert.equal(positions[0].foraServico, false);
    assert.deepEqual(selectMapPositions(positions), positions);
    assert.equal(positions[0].velocidade, 0);
  }
  assert.equal(selectMapPositions(normalized(raw('TESTE', '371', 30_000, { velocidade: null }))).length, 1);
  assert.equal(selectMapPositions(normalized(raw('TESTE', 'GARAGEM', 30_000, { velocidade: 25 }))).length, 0);
});

test('áreas de garagem da Novacap excluem o carro mesmo quando ele ainda informa linha', () => {
  const positions = normalized(
    raw('PATIO-1', '371', 30_000, { latitude: -22.8765, longitude: -43.3684 }),
    raw('PATIO-2', 'SV624', 30_000, { latitude: -22.8775, longitude: -43.3685 }),
    // Estrada Intendente Magalhães, entre os pátios: sem raio que corte a via.
    raw('VIA-PUBLICA', '917', 30_000, { latitude: -22.8771, longitude: -43.3684 }),
    raw('EM-LINHA', '371'),
    raw('FORA-DO-RIO', '371', 30_000, { latitude: -23.55, longitude: -46.63 }),
  );
  assert.deepEqual(selectMapPositions(positions).map(v => v.ordem), ['VIA-PUBLICA', 'EM-LINHA']);
});

test('último registro fora de serviço vence a linha no mesmo lote, independentemente da ordem', () => {
  const before = raw('TESTE', '371', 120_000);
  const after = raw('TESTE', 'GARAGEM');
  for (const batch of [[before, after], [after, before]]) {
    const positions = normalizePositions(batch, now);
    assert.equal(positions.length, 1);
    assert.equal(positions[0].linha, 'GARAGEM');
    assert.deepEqual(selectMapPositions(positions), []);
  }
});

test('transferência G1 → rua → G2 fica oculta e retorno em linha à via reaparece no mapa', () => {
  // Pontos representativos dos pátios e da via entre eles; não são um trajeto medido.
  const path = [
    { latitude: -22.8765, longitude: -43.3684 }, // G1
    { latitude: -22.8771, longitude: -43.3684 }, // via pública, fora dos pátios
    { latitude: -22.8775, longitude: -43.3685 }, // G2
  ];
  let retained = normalized(raw('MANOBRA', '371', 240_000));
  for (const [index, coordinates] of path.entries()) {
    const incoming = normalized(raw('MANOBRA', 'GARAGEM', 180_000 - index * 60_000,
      { ...coordinates, velocidade: 10 }));
    retained = mergePositions(retained, incoming, now);
    assert.equal(retained[0].linha, 'GARAGEM');
    assert.deepEqual(selectMapPositions(retained), []);
  }

  // A linha pode ser alocada ainda em G2: o pátio continua ocultando o carro.
  const allocatedInDepot = normalized(raw('MANOBRA', '371', 30_000, path[2]));
  retained = mergePositions(retained, allocatedInDepot, now);
  assert.equal(retained[0].foraServico, false);
  assert.deepEqual(selectMapPositions(retained), []);

  // Um GPS mais recente em linha na mesma via da manobra deve voltar ao mapa.
  const backInService = normalized(raw('MANOBRA', '371', 0,
    { ...path[1], velocidade: 10 }));
  retained = mergePositions(retained, backInService, now);
  assert.deepEqual(selectMapPositions(retained), backInService);
});

test('ônibus em linha na mesma via da manobra continua visível', () => {
  const coordinates = { latitude: -22.8771, longitude: -43.3684, velocidade: 10 };
  const positions = normalized(
    raw('MANOBRA', 'GARAGEM', 30_000, coordinates),
    raw('ATENDIMENTO', '917', 30_000, coordinates),
  );
  assert.deepEqual(selectMapPositions(positions).map(v => v.ordem), ['ATENDIMENTO']);
});

test('entrada na garagem elimina marcador anterior e posição atrasada não o ressuscita', () => {
  const before = normalized(raw('TESTE', '371', 120_000));
  const after = normalized(raw('TESTE', 'GARAGEM'));
  let retained = mergePositions(before, after, now);
  assert.deepEqual(selectMapPositions(retained), []);
  retained = mergePositions(retained, before, now);
  assert.equal(retained[0].linha, 'GARAGEM');
  assert.deepEqual(selectMapPositions(retained), []);
  // Ausência na resposta/falha de consulta conserva o estado novo até expirar.
  retained = mergePositions(retained, [], now + 60_000);
  assert.deepEqual(selectMapPositions(expirePositions(retained, now + 60_000)), []);
  // Saída da garagem com GPS novo torna o veículo visível novamente.
  retained = mergePositions(retained, normalized(raw('TESTE', '371', 0)), now);
  assert.equal(selectMapPositions(retained).length, 1);
});

test('entrada geográfica no pátio substitui a posição em linha e bloqueia regressão', () => {
  const before = normalized(raw('TESTE', 'SV624', 120_000));
  const after = normalized(raw('TESTE', 'SV624', 30_000, { latitude: -22.8765, longitude: -43.3684 }));
  const retained = mergePositions(mergePositions(before, after, now), before, now);
  assert.equal(retained.length, 1);
  assert.deepEqual(selectMapPositions(retained), []);
});

test('mesmo horário permite atualizar estado e garagem antiga não apaga posição nova em linha', () => {
  const inService = normalized(raw('TESTE', '371'));
  const outOfService = normalized(raw('TESTE', 'GARAGEM'));
  assert.deepEqual(selectMapPositions(mergePositions(inService, outOfService, now)), []);
  const older = normalized(raw('TESTE', 'GARAGEM', 120_000));
  assert.deepEqual(selectMapPositions(mergePositions(inService, older, now)), inService);
});

test('resposta anterior à atualização do servidor também filtra garagem por serviço', () => {
  const legacy = [{ ordem: 'TESTE', linha: 'GARAGEM', latitude: -22.9, longitude: -43.2, datahora: now }];
  assert.deepEqual(selectMapPositions(legacy), []);
});
