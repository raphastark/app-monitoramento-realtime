import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COR_VOLTA, MODOS, MODO_PADRAO, activeLine, arrowPoints, direcoesDoModo, directionText,
  hasItinerary, pathStyle, selectableLines,
} from '../src/components/itinerary.js';
import { LINE_COLORS, arrowAngle, pillHtml, pillWidth, lineStyle } from '../src/components/lines.js';
import { INDICE_ITINERARIOS, FONTE_ITINERARIOS } from '../shared/itinerariosIndice.js';
import { ITINERARIOS } from '../shared/itinerarios.js';

const opcoes = (...linhas) => linhas.map(value => ({ value, label: value }));

test('itinerário começa escondido e o modo diz quais sentidos desenhar', () => {
  assert.equal(MODO_PADRAO, 'nenhum');
  assert.equal(MODOS[0].value, MODO_PADRAO);
  assert.deepEqual(direcoesDoModo('nenhum'), []);
  assert.deepEqual(direcoesDoModo('ida'), [0]);
  assert.deepEqual(direcoesDoModo('volta'), [1]);
  assert.deepEqual(direcoesDoModo('ambos'), [0, 1]);
  assert.deepEqual(direcoesDoModo('qualquer'), []);
});

test('só linhas selecionadas com itinerário entram, uma vez cada, na ordem da seleção', () => {
  assert.deepEqual(selectableLines(null), []);
  assert.deepEqual(selectableLines(opcoes('624', '', 'GARAGEM', '999', 'SV624', '624')), ['624', 'SV624']);
  assert.ok(hasItinerary(' sv624 '));
  assert.equal(hasItinerary('999'), false);
});

test('linha ativa: a escolhida se continua selecionada, senão a primeira; nenhuma sem seleção', () => {
  assert.equal(activeLine(opcoes('371', '624'), '624'), '624');
  assert.equal(activeLine(opcoes('371', '624'), '917'), '371');
  assert.equal(activeLine(opcoes('371'), null), '371');
  assert.equal(activeLine(null, '371'), null);
  assert.equal(activeLine(opcoes('999'), '999'), null);
});

test('ida na cor da linha e traço cheio; volta em azul-escuro e tracejada', () => {
  const ida = pathStyle('371', 0);
  const volta = pathStyle('371', 1);
  assert.equal(ida.color, LINE_COLORS[371]);
  assert.equal(ida.dashArray, undefined);
  assert.equal(volta.color, COR_VOLTA);
  assert.ok(volta.dashArray);
  // Variante usa a cor da linha-mãe, como a pílula.
  assert.equal(pathStyle('SV624', 0).color, LINE_COLORS[624]);
  // Volta não pode se confundir com a cor de nenhuma linha.
  assert.ok(!Object.values(LINE_COLORS).map(c => c.toLowerCase()).includes(COR_VOLTA.toLowerCase()));
});

test('texto do sentido no popup e na dica', () => {
  assert.equal(directionText({ direcao: 0, destino: 'Castelo', rumo: 90 }), 'Ida, para Castelo');
  assert.equal(directionText({ direcao: 1, destino: ' Marechal Hermes ' }), 'Volta, para Marechal Hermes');
  assert.equal(directionText({ direcao: 1, destino: '' }), 'Volta');
  for (const invalido of [null, undefined, 'Ida', {}, { direcao: 2, destino: 'X' }, { direcao: '0' }]) {
    assert.equal(directionText(invalido), null);
  }
});

test('setas ao longo do traçado apontam no sentido do percurso', () => {
  const norte = [[-22.90, -43.3], [-22.88, -43.3]]; // ~2,2 km para o norte
  const setas = arrowPoints(norte, 900);
  // Meio intervalo antes da primeira: setas a 450 m e 1.350 m dos 2,2 km.
  assert.equal(setas.length, 2);
  assert.ok(setas.every(seta => seta.rumo === 0));
  assert.ok(setas[0].latLon[0] > -22.90 && setas[1].latLon[0] < -22.88 && setas[0].latLon[0] < setas[1].latLon[0]);
  assert.ok(arrowPoints(norte.slice().reverse(), 900).every(seta => seta.rumo === 180));
  assert.deepEqual(arrowPoints([[-22.9, -43.3]]), []);
});

test('pílula com seta: ângulo em passos de 15°, mais larga, e sem seta sem sentido', () => {
  assert.equal(arrowAngle(null), null);
  assert.equal(arrowAngle(NaN), null);
  assert.equal(arrowAngle(8), 15);
  assert.equal(arrowAngle(359), 0);
  const style = lineStyle('371');
  assert.ok(!pillHtml(style).includes('<svg'));
  assert.ok(!pillHtml(style, null).includes('<svg'));
  assert.match(pillHtml(style, 92), /rotate\(90deg\)/);
  assert.ok(pillWidth('371', true) > pillWidth('371'));
  // O serviço continua escapado com a seta.
  assert.ok(pillHtml(lineStyle('<b>'), 10).includes('&lt;B&gt;'));
});

test('371 termina na Praça da República, não na Praça Tiradentes (correção do responsável)', () => {
  assert.equal(INDICE_ITINERARIOS['371'].destinos[0], 'Praça da República');
  assert.equal(INDICE_ITINERARIOS['371'].nome, 'Praça Seca - Praça da República');
  // O ponto final da ida da 371 é o mesmo da SN624, que o GTFS chama de Praça da República.
  assert.deepEqual(ITINERARIOS['371'].sentidos[0].pontos.at(-1), ITINERARIOS.SN624.sentidos[0].pontos.at(-1));
  assert.equal(INDICE_ITINERARIOS.SN624.destinos[0], 'Praça da República');
  for (const { nome, destinos } of Object.values(INDICE_ITINERARIOS)) {
    assert.ok(![nome, ...Object.values(destinos)].some(texto => /Tiradentes/.test(texto)));
  }
});

test('índice leve e traçados completos descrevem as mesmas linhas e destinos', () => {
  assert.match(FONTE_ITINERARIOS.feedDe, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(Object.keys(INDICE_ITINERARIOS), Object.keys(ITINERARIOS));
  for (const [linha, { sentidos }] of Object.entries(ITINERARIOS)) {
    for (const { direcao, destino } of sentidos) assert.equal(INDICE_ITINERARIOS[linha].destinos[direcao], destino);
  }
});
