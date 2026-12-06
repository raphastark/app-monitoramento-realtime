import test from 'node:test';
import assert from 'node:assert/strict';
import { inferirSentido, prepararTracado, projetar, rotuloSentido } from '../shared/direction.js';
import { addDirections } from '../server/direction.js';
import { ITINERARIOS } from '../shared/itinerarios.js';
import { LINE_COLORS, lineStyle } from '../src/components/lines.js';

// Rua fictícia de mão dupla no sentido norte-sul (~2,2 km), e uma paralela ~510 m a leste.
const LON = -43.3;
const ruaNorte = [[-22.90, LON], [-22.89, LON], [-22.88, LON]];
const ruaSul = ruaNorte.slice().reverse();
const paralelaSul = ruaSul.map(([lat, lon]) => [lat, lon + 0.005]);
const sentidos = (ida, volta) => [
  { direcao: 0, destino: 'Norte', tracado: prepararTracado(ida) },
  { direcao: 1, destino: 'Sul', tracado: prepararTracado(volta) },
];
const andando = (de, ate, passos = 5) => Array.from({ length: passos + 1 }, (_, i) => [de + (ate - de) * i / passos, LON + 0.0001]);

test('projeção dá distância, posição ao longo e rumo do trecho', () => {
  const tracado = prepararTracado(ruaNorte);
  const proj = projetar(tracado, [-22.89, LON + 0.0003]);
  assert.ok(Math.abs(proj.distancia - 31) < 2, `${proj.distancia}`);
  assert.ok(Math.abs(proj.ao_longo - 1112) < 5, `${proj.ao_longo}`);
  assert.equal(Math.round(proj.rumo), 0);
});

test('mesma rua nos dois sentidos: o avanço ao longo do traçado decide', () => {
  const dupla = sentidos(ruaNorte, ruaSul);
  assert.deepEqual(inferirSentido(andando(-22.897, -22.893), dupla), { direcao: 0, destino: 'Norte', rumo: 0 });
  assert.deepEqual(inferirSentido(andando(-22.893, -22.897), dupla), { direcao: 1, destino: 'Sul', rumo: 180 });
});

test('inversão na rua de mão dupla: vale o último trecho, não o avanço acumulado', () => {
  // Sobe ~900 m para o norte e volta ~220 m para o sul: o ônibus agora segue para o sul.
  const longa = sentidos([...ruaNorte, [-22.87, LON]], [[-22.87, LON], ...ruaSul]);
  const trajeto = [-22.888, -22.884, -22.880, -22.882].map(lat => [lat, LON]);
  assert.deepEqual(inferirSentido(trajeto, longa), { direcao: 1, destino: 'Sul', rumo: 180 });
});

test('inversão em passos curtos (trânsito lento ou GPS frequente) também interrompe o avanço', () => {
  const dupla = sentidos(ruaNorte, ruaSul);
  // Posição a `m` metros ao norte de -22.895 na rua de mão dupla.
  const em = metros => metros.map(m => [-22.895 + m / 110574, LON]);
  // Ida 400 m em passos longos, volta 120 m em seis passos de 20 m: agora vai para o sul.
  assert.equal(inferirSentido(em([0, 200, 400, 380, 360, 340, 320, 300, 280]), dupla)?.direcao, 1);
  // Volta 200 m devagar (dez passos de 20 m), depois ida 100 m num passo: agora vai para o norte.
  assert.equal(inferirSentido(em([400, 380, 360, 340, 320, 300, 280, 260, 240, 220, 200, 300]), dupla)?.direcao, 0);
  // Anda e para: pontos repetidos entre os passos curtos não apagam o recuo.
  const andaEPara = [400]; for (let m = 400; m > 200; m -= 20) andaEPara.push(m - 20, m - 20);
  assert.equal(inferirSentido(em([...andaEPara, 300]), dupla)?.direcao, 0);
  // Recuo lento com tremido de +2 m entre os passos também é recuo.
  const tremido = [400]; for (let m = 400; m > 220; m -= 18) tremido.push(m - 20, m - 18);
  assert.equal(inferirSentido(em([...tremido, 300]), dupla)?.direcao, 0);
  // Tremido de GPS (±10 m) no meio de um avanço não é inversão.
  assert.equal(inferirSentido(em([0, 100, 200, 190, 200, 300]), dupla)?.direcao, 0);
});

test('parado ou quase parado na rua de mão dupla fica sem sentido', () => {
  const dupla = sentidos(ruaNorte, ruaSul);
  assert.equal(inferirSentido([[-22.895, LON]], dupla), null);
  assert.equal(inferirSentido(andando(-22.8950, -22.8948), dupla), null);
});

test('ruas diferentes: parado perto de um traçado e longe do outro basta', () => {
  const binario = sentidos(ruaNorte, paralelaSul);
  assert.equal(inferirSentido([[-22.895, LON]], binario).direcao, 0);
  assert.equal(inferirSentido([[-22.895, LON + 0.005]], binario).direcao, 1);
  // Andando para trás no único traçado próximo: contradiz o sentido, não afirma nada.
  assert.equal(inferirSentido(andando(-22.893, -22.897), binario), null);
});

test('fora do itinerário não há sentido', () => {
  assert.equal(inferirSentido([[-22.895, LON + 0.02]], sentidos(ruaNorte, ruaSul)), null);
  assert.equal(inferirSentido([], sentidos(ruaNorte, ruaSul)), null);
  assert.equal(inferirSentido([[-22.895, LON]], []), null);
});

test('rótulo de ida e volta segue o direction_id do GTFS', () => {
  assert.equal(rotuloSentido(0), 'Ida');
  assert.equal(rotuloSentido(1), 'Volta');
  assert.equal(rotuloSentido(null), null);
});

const itinerarios = {
  '999': { nome: 'Teste', sentidos: [
    { direcao: 0, destino: 'Norte', pontos: ruaNorte },
    { direcao: 1, destino: 'Sul', pontos: ruaSul },
  ] },
};
const AGORA = Date.parse('2026-12-05T12:04:30Z');
const ponto = (minuto, lat, servico = '999') => ({
  id_veiculo: 'B1', servico, latitude: lat, longitude: LON, datetime: `2026-12-05T12:0${minuto}:00Z`,
});
const veiculo = (lat, linha = '999', extra = {}) => ({
  ordem: 'B1', linha, foraServico: false, latitude: lat, longitude: LON, velocidade: 20,
  datahora: Date.parse('2026-12-05T12:04:00Z'), ...extra,
});

test('API: usa os pontos da janela na mesma linha, até a posição atual', () => {
  const brutos = [ponto(1, -22.897), ponto(2, -22.896), ponto(3, -22.895), ponto(4, -22.894)];
  assert.equal(addDirections([veiculo(-22.894)], brutos, { now: AGORA, itinerarios })[0].sentido.direcao, 0);
  // Pontos de outra linha (antes de trocar de serviço) não entram no trajeto.
  const trocou = [ponto(1, -22.890, '888'), ponto(2, -22.891, '888'), ponto(4, -22.894)];
  assert.equal(addDirections([veiculo(-22.894)], trocou, { now: AGORA, itinerarios })[0].sentido, null);
  // Linha com caixa/espaços diferentes ainda é a mesma.
  assert.equal(addDirections([veiculo(-22.894, ' 999 ')], brutos.map(p => ({ ...p, servico: '999 ' })), { now: AGORA, itinerarios })[0].sentido.direcao, 0);
});

test('API: fora de serviço, linha vazia ou sem itinerário ficam sem sentido', () => {
  const brutos = [ponto(1, -22.897), ponto(4, -22.894)];
  assert.equal(addDirections([veiculo(-22.894, 'GARAGEM', { foraServico: true })], brutos, { now: AGORA, itinerarios })[0].sentido, null);
  assert.equal(addDirections([veiculo(-22.894, '')], brutos, { now: AGORA, itinerarios })[0].sentido, null);
  assert.equal(addDirections([veiculo(-22.894, '777')], brutos, { now: AGORA, itinerarios })[0].sentido, null);
});

test('itinerários gerados: toda linha colorida tem ida e volta', () => {
  for (const base of Object.keys(LINE_COLORS)) assert.ok(ITINERARIOS[base], `linha ${base} sem itinerário`);
  for (const [linha, { sentidos: lista }] of Object.entries(ITINERARIOS)) {
    assert.ok(LINE_COLORS[lineStyle(linha).base], `${linha} fora da tabela de cores`);
    assert.deepEqual(lista.map(s => s.direcao), [0, 1], linha);
    for (const s of lista) {
      assert.ok(s.destino, `${linha} sem destino`);
      assert.ok(!/[[\]]/.test(s.destino), `${linha}: shape alternativo (${s.destino}) no lugar do regular`);
      assert.ok(s.pontos.length >= 2);
      assert.ok(s.pontos.every(([lat, lon]) => lat > -23.1 && lat < -22.7 && lon > -43.8 && lon < -43.1), linha);
    }
  }
});

// Ponto a `s` metros do início de um traçado real.
function pontoAoLongo(pontos, s) {
  const { acumulado } = prepararTracado(pontos);
  let i = 1;
  while (i < acumulado.length - 1 && acumulado[i] < s) i++;
  const t = Math.max(0, Math.min(1, (s - acumulado[i - 1]) / ((acumulado[i] - acumulado[i - 1]) || 1)));
  const [a, b] = [pontos[i - 1], pontos[i]];
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

test('retorno no ponto final: vale o movimento mais recente, não a viagem anterior', () => {
  // 650: últimos 1.500 m da ida e, depois do retorno, os primeiros 500 m da volta.
  const [ida, volta] = ITINERARIOS['650'].sentidos;
  const fimIda = prepararTracado(ida.pontos).acumulado.at(-1);
  const trajeto = [
    ...[1500, 1200, 900, 600, 300, 0].map(falta => pontoAoLongo(ida.pontos, fimIda - falta)),
    ...[250, 500].map(s => pontoAoLongo(volta.pontos, s)),
  ];
  const lista = ITINERARIOS['650'].sentidos.map(({ direcao, destino, pontos }) => ({ direcao, destino, tracado: prepararTracado(pontos) }));
  const sentido = inferirSentido(trajeto, lista);
  assert.notEqual(sentido?.direcao, 0, 'manteve a ida depois do retorno');
  // Seguindo na volta, o sentido passa a ser a volta.
  const depois = [...trajeto, ...[800, 1100].map(s => pontoAoLongo(volta.pontos, s))];
  assert.equal(inferirSentido(depois, lista)?.direcao, 1);
});

test('API: pontos de GPS antigos (atrasados na entrega) não entram como movimento', () => {
  const agora = Date.parse('2026-12-05T12:04:00Z');
  // Posição atual parada na rua de mão dupla e um ponto de 30 min antes, ao sul.
  const brutos = [
    { id_veiculo: 'B1', servico: '999', latitude: -22.898, longitude: LON, datetime: '2026-12-05T11:34:00Z' },
    ponto(4, -22.894),
  ];
  assert.equal(addDirections([veiculo(-22.894)], brutos, { now: agora, itinerarios })[0].sentido, null);
  // Relógio adiantado além de um minuto também fica fora, como na normalização. (Proteção:
  // a posição atual já passou pela normalização, então o caso exige um veículo fora dela.)
  const futuro = [ponto(4, -22.894), { ...brutos[0], datetime: '2026-12-05T12:05:40Z' }];
  const adiantado = veiculo(-22.894, '999', { datahora: Date.parse('2026-12-05T12:06:00Z') });
  assert.equal(addDirections([adiantado], futuro, { now: agora, itinerarios })[0].sentido, null);
  // Sem o limite, o ponto adiantado (ao sul) viraria um avanço de ~440 m para o norte.
  assert.equal(addDirections([adiantado], futuro, { now: agora + 60000, itinerarios })[0].sentido.direcao, 0);
  // Dentro da janela de cinco minutos o mesmo deslocamento vale.
  const recentes = [{ ...brutos[0], datetime: '2026-12-05T12:00:00Z' }, ponto(4, -22.894)];
  assert.equal(addDirections([veiculo(-22.894)], recentes, { now: agora, itinerarios })[0].sentido.direcao, 0);
});
