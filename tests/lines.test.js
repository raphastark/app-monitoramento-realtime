import test from 'node:test';
import assert from 'node:assert/strict';
import { LINE_COLORS, OTHER_LINE_COLOR, lineDescription, lineStyle, pillHtml, sortLines } from '../src/components/lines.js';

const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrastWithWhite = hex => 1.05 / (luminance(hex) + 0.05);

test('cor fixa por linha, independente de caixa, espaços ou ordem de chegada', () => {
  assert.deepEqual(lineStyle(' 371 '), { kind: 'base', label: '371', base: '371', color: LINE_COLORS[371] });
  const ordemA = ['624', '917', '371'].map(l => lineStyle(l).color);
  const ordemB = ['371', '624', '917'].map(l => lineStyle(l).color);
  assert.deepEqual(ordemA.slice().sort(), ordemB.slice().sort());
  assert.equal(lineStyle('917').color, LINE_COLORS[917]);
});

test('variante usa a cor da linha-mãe e continua identificada pelo nome', () => {
  assert.deepEqual(lineStyle('SV624'), { kind: 'variant', label: 'SV624', base: '624', color: LINE_COLORS[624] });
  assert.equal(lineStyle('sp265').color, LINE_COLORS[265]);
  assert.equal(lineStyle('SV917').base, '917');
});

test('garagem, serviço vazio e linha nova não inventam cor', () => {
  assert.deepEqual(lineStyle('GARAGEM'), { kind: 'garage', label: 'GAR', base: null, color: null });
  for (const vazio of ['', '  ', null, undefined, 42]) {
    assert.equal(lineStyle(vazio).kind, 'unknown');
    assert.equal(lineStyle(vazio).label, '—');
  }
  assert.deepEqual(lineStyle('999'), { kind: 'other', label: '999', base: '999', color: OTHER_LINE_COLOR });
  assert.equal(lineStyle('SV999').color, OTHER_LINE_COLOR);
  assert.equal(lineDescription(lineStyle('')), 'Linha não informada');
  assert.equal(lineDescription(lineStyle('GARAGEM')), 'Garagem');
  assert.equal(lineDescription(lineStyle('SV624')), 'Linha SV624');
});

test('paleta: cores distintas e texto branco legível (4,5:1)', () => {
  const cores = [...Object.values(LINE_COLORS), OTHER_LINE_COLOR];
  assert.equal(new Set(cores).size, cores.length);
  for (const cor of cores) assert.ok(contrastWithWhite(cor) >= 4.5, `${cor} ${contrastWithWhite(cor).toFixed(2)}`);
});

test('serviço vindo da API é escapado no HTML do ícone e truncado', () => {
  const html = pillHtml(lineStyle('<img src=x onerror=alert(1)>'));
  assert.ok(!html.includes('<img'));
  assert.match(html, />&lt;IMG SRC<\/span>$/);
  assert.equal(lineStyle('ABCDEFGHIJK').label, 'ABCDEFGH');
});

test('legenda: mais veículos primeiro, garagem e não informada por último', () => {
  const counts = { GARAGEM: 9, '': 5, 624: 13, 371: 24, SV624: 7, 650: 1, 607: 4, 917: 17 };
  assert.deepEqual(sortLines(counts), ['371', '917', '624', 'SV624', '607', '650', 'GARAGEM', '']);
});
