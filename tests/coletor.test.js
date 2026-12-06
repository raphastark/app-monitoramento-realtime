import test from 'node:test';
import assert from 'node:assert/strict';
import { combinarSentido, prepararTracado } from '../shared/direction.js';
import { addDirections } from '../server/direction.js';
import { COLETOR_IDADE_MAX_MS, lerRespostaColetor, lerSentidosColetor, limparCacheColetor, numeroDoVeiculo } from '../server/coletor.js';

// Rua fictícia de mão dupla no sentido norte-sul (~2,2 km).
const LON = -43.3;
const ruaNorte = [[-22.90, LON], [-22.89, LON], [-22.88, LON]];
const ruaSul = ruaNorte.slice().reverse();
const sentidos = [
  { direcao: 0, destino: 'Norte', tracado: prepararTracado(ruaNorte) },
  { direcao: 1, destino: 'Sul', tracado: prepararTracado(ruaSul) },
];
const itinerarios = {
  '999': { nome: 'Teste', sentidos: [
    { direcao: 0, destino: 'Norte', pontos: ruaNorte },
    { direcao: 1, destino: 'Sul', pontos: ruaSul },
  ] },
};
const AGORA = Date.parse('2026-12-06T12:04:30Z');

test('combinação: concordam vale a estimativa, discordam fica sem sentido', () => {
  const ida = { direcao: 0, destino: 'Norte', rumo: 0 };
  assert.deepEqual(combinarSentido(ida, 0, sentidos, [-22.895, LON]), ida);
  assert.equal(combinarSentido(ida, 1, sentidos, [-22.895, LON]), null);
  // Só a estimativa: vale ela.
  assert.deepEqual(combinarSentido(ida, null, sentidos, [-22.895, LON]), ida);
  assert.equal(combinarSentido(null, null, sentidos, [-22.895, LON]), null);
});

test('combinação: só o informado vale, com destino e seta tirados do traçado', () => {
  assert.deepEqual(combinarSentido(null, 1, sentidos, [-22.895, LON]), { direcao: 1, destino: 'Sul', rumo: 180 });
  // Longe do traçado: sentido e destino sim, seta não.
  assert.deepEqual(combinarSentido(null, 0, sentidos, [-22.895, LON + 0.02]), { direcao: 0, destino: 'Norte', rumo: null });
  // Linha sem itinerário: só ida/volta.
  assert.deepEqual(combinarSentido(null, 0, [], [-22.895, LON]), { direcao: 0, destino: null, rumo: null });
});

const posicao = (numero, extra = {}) => ({
  id_veiculo: `B${numero}`, numero, servico: '999', sentido: 'volta', latitude: -22.895, longitude: LON,
  velocidade: 20, datetime: '2026-12-06T12:02:00Z', idade_segundos: 150, ...extra,
});
const resposta = positions => ({ schema: 'fleet-latest-v1', providers: { conecta: { positions }, zirix: { positions: [] } } });

test('coletor: lê o sentido da Conecta, o mais novo por carro, sem circular nem malformado', () => {
  const lido = lerRespostaColetor(resposta([
    posicao('51501'),
    posicao('51502', { sentido: 'circular' }),
    posicao('51503', { sentido: null }),
    posicao('51504', { servico: null }),
    posicao('51505', { datetime: 'ontem' }),
    posicao('51506', { sentido: 'Ida', datetime: '2026-12-06T12:03:00Z' }),
    posicao('51506', { sentido: 'volta', datetime: '2026-12-06T12:01:00Z' }),
  ]));
  assert.deepEqual([...lido.keys()], ['51501', '51506']);
  assert.deepEqual(lido.get('51506'), { linha: '999', sentido: 'ida', time: Date.parse('2026-12-06T12:03:00Z') });
  // Outro contrato ou resposta sem Conecta: nada.
  assert.equal(lerRespostaColetor({ ...resposta([posicao('51501')]), schema: 'outro' }).size, 0);
  assert.equal(lerRespostaColetor({ schema: 'fleet-latest-v1', providers: {} }).size, 0);
  assert.equal(lerRespostaColetor(null).size, 0);
});

test('coletor: número de ordem com ou sem prefixo', () => {
  assert.equal(numeroDoVeiculo('B51501'), '51501');
  assert.equal(numeroDoVeiculo('51501'), '51501');
  assert.equal(numeroDoVeiculo(' C51640 '), '51640');
  assert.equal(numeroDoVeiculo('515011'), null);
  assert.equal(numeroDoVeiculo(null), null);
});

test('coletor: falha vira Map vazio, a chave só vai no cabeçalho e a leitura é reaproveitada', async () => {
  limparCacheColetor();
  assert.equal((await lerSentidosColetor({ secret: '', fetchImpl: () => assert.fail('sem chave não consulta') })).size, 0);
  const chamadas = [];
  const ok = async (url, init) => {
    chamadas.push({ url: String(url), init });
    return new Response(JSON.stringify(resposta([posicao('51501')])), { status: 200 });
  };
  const lido = await lerSentidosColetor({ secret: 's'.repeat(64), now: AGORA, fetchImpl: ok });
  assert.equal(lido.get('51501').sentido, 'volta');
  assert.equal(chamadas.length, 1);
  assert.ok(!chamadas[0].url.includes('s'.repeat(64)));
  assert.equal(chamadas[0].init.headers.Authorization, `Bearer ${'s'.repeat(64)}`);
  // Dentro de 30 s, a mesma leitura serve; depois, consulta de novo.
  await lerSentidosColetor({ secret: 's'.repeat(64), now: AGORA + 20000, fetchImpl: ok });
  assert.equal(chamadas.length, 1);
  await lerSentidosColetor({ secret: 's'.repeat(64), now: AGORA + 31000, fetchImpl: ok });
  assert.equal(chamadas.length, 2);
  limparCacheColetor();
  const recusado = async () => new Response('{"error":"unauthorized"}', { status: 401 });
  assert.equal((await lerSentidosColetor({ secret: 'x'.repeat(64), now: AGORA, fetchImpl: recusado })).size, 0);
  limparCacheColetor();
  const caiu = async () => { throw new Error('rede'); };
  assert.equal((await lerSentidosColetor({ secret: 'x'.repeat(64), now: AGORA, fetchImpl: caiu })).size, 0);
  limparCacheColetor();
});

const ponto = (minuto, lat, servico = '999') => ({
  id_veiculo: 'B51501', servico, latitude: lat, longitude: LON, datetime: `2026-12-06T12:0${minuto}:00Z`,
});
const veiculo = (lat, linha = '999') => ({
  ordem: 'B51501', linha, foraServico: false, latitude: lat, longitude: LON, velocidade: 20,
  datahora: Date.parse('2026-12-06T12:04:00Z'),
});
const coletor = (sentido, extra = {}) => new Map([['51501', { linha: '999', sentido, time: Date.parse('2026-12-06T12:02:00Z'), ...extra }]]);
const sentidoDe = (brutos, mapa, v = veiculo(-22.894)) => addDirections([v], brutos, { now: AGORA, itinerarios, coletor: mapa })[0].sentido;

test('API: coletor e estimativa juntos, regra conservadora', () => {
  const subindo = [ponto(1, -22.897), ponto(2, -22.896), ponto(3, -22.895), ponto(4, -22.894)];
  // Concordam: ida, com a seta da estimativa.
  assert.deepEqual(sentidoDe(subindo, coletor('ida')), { direcao: 0, destino: 'Norte', rumo: 0 });
  // Discordam (ex.: o coletor ainda não viu o retorno no ponto final): sem sentido.
  assert.equal(sentidoDe(subindo, coletor('volta')), null);
  // Parado na rua de mão dupla, a estimativa não decide; vale o coletor.
  assert.deepEqual(sentidoDe([ponto(4, -22.894)], coletor('volta')), { direcao: 1, destino: 'Sul', rumo: 180 });
});

test('API: sentido do coletor só vale recente e na mesma linha da Conecta privada', () => {
  const parado = [ponto(4, -22.894)];
  // Outra linha (o carro trocou de serviço): ignorado.
  assert.equal(sentidoDe(parado, coletor('volta', { linha: '888' })), null);
  // Mesma linha com caixa/espaços diferentes ainda vale.
  assert.equal(sentidoDe(parado, coletor('volta', { linha: ' 999 ' })).direcao, 1);
  // Velho demais: ignorado.
  assert.equal(sentidoDe(parado, coletor('volta', { time: AGORA - COLETOR_IDADE_MAX_MS - 1000 })), null);
  // Fora de serviço não ganha sentido do coletor.
  assert.equal(addDirections([{ ...veiculo(-22.894, 'GARAGEM'), foraServico: true }], parado,
    { now: AGORA, itinerarios, coletor: coletor('volta', { linha: 'GARAGEM' }) })[0].sentido, null);
  // Sem coletor, o comportamento é o da estimativa.
  assert.equal(sentidoDe(parado, new Map()), null);
});
