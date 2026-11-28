import test from 'node:test';
import assert from 'node:assert/strict';
import { expirePositions, mergePositions } from '../src/hooks/positions.js';

const now = Date.parse('2026-11-24T15:50:00Z');
const at = time => Date.parse(`2026-11-24T${time}Z`);
const vehicle = (ordem, time, extra = {}) => ({ ordem, linha: '101', latitude: -22.9, longitude: -43.2, datahora: at(time), ...extra });

test('resposta posterior com ponto atrasado não faz o marcador retroceder', () => {
  const previous = [vehicle('A', '15:49:50', { latitude: -22.91 })];
  const result = mergePositions(previous, [vehicle('A', '15:49:20', { latitude: -22.95 })], now);
  assert.equal(result.length, 1);
  assert.equal(result[0].datahora, at('15:49:50'));
  assert.equal(result[0].latitude, -22.91);
});

test('posição mais nova substitui a anterior; empate fica com a resposta nova', () => {
  const previous = [vehicle('A', '15:48:00'), vehicle('B', '15:49:00', { cadastro: null })];
  const incoming = [vehicle('A', '15:49:30', { latitude: -23 }), vehicle('B', '15:49:00', { cadastro: { ano_fabricacao: '2024' } })];
  const result = new Map(mergePositions(previous, incoming, now).map(item => [item.ordem, item]));
  assert.equal(result.get('A').latitude, -23);
  assert.deepEqual(result.get('B').cadastro, { ano_fabricacao: '2024' });
});

test('veículo ausente na resposta continua até vencer os 5 minutos', () => {
  const previous = [vehicle('A', '15:46:00'), vehicle('B', '15:44:59')];
  const result = mergePositions(previous, [vehicle('C', '15:49:00')], now);
  assert.deepEqual(result.map(item => item.ordem).sort(), ['A', 'C']);
  assert.deepEqual(mergePositions([], [vehicle('D', '15:44:59')], now), []);
});

test('expiração devolve o mesmo array quando nada venceu', () => {
  const items = [vehicle('A', '15:49:00')];
  assert.equal(expirePositions(items, now), items);
  assert.deepEqual(expirePositions([...items, vehicle('B', '15:44:00')], now), items);
});
