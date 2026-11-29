import test from 'node:test';
import assert from 'node:assert/strict';
import { AREA_DAS_LINHAS, FOLGA, FOLGA_BASE, margensDoEnquadramento } from '../src/components/mapView.js';

const retangulo = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const OCULTO = retangulo(0, 0, 0, 0); // getBoundingClientRect de display: none

test('área das linhas fica na Zona Norte e no Centro, sem a Zona Oeste', () => {
  const [[sul, oeste], [norte, leste]] = AREA_DAS_LINHAS;
  assert.ok(sul < norte && oeste < leste);
  // Ponto final da 917 em Padre Miguel e a 371 na Avenida Passos, vistos no GPS.
  assert.ok(oeste <= -43.4464 && oeste > -43.5, 'não chega a Bangu/Campo Grande');
  assert.ok(leste >= -43.1825);
  assert.ok(norte >= -22.829 && sul <= -22.9316);
});

test('tela larga (2560×1600 a 125%, ~2008×1135 de janela) abre no zoom 13 ao lado do painel', () => {
  const mapa = retangulo(0, 0, 2008, 1135);
  const cabecalho = retangulo(12, 12, 1984, 88);
  const painel = retangulo(2008 - 12 - 340, 114, 340, 548);
  const { paddingTopLeft, paddingBottomRight } = margensDoEnquadramento(mapa, cabecalho, painel);
  const livre = mapa.width - paddingTopLeft[0] - paddingBottomRight[0];
  const [[, oeste], [, leste]] = AREA_DAS_LINHAS;
  const larguraNoZoom13 = (leste - oeste) / 360 * 256 * 2 ** 13; // Web Mercator: x é linear na longitude
  assert.ok(larguraNoZoom13 <= livre - 16, `${larguraNoZoom13.toFixed(0)} px > ${livre} px livres`);
});

test('desktop: desconta o cabeçalho em cima e a coluna do painel à direita', () => {
  const mapa = retangulo(0, 0, 1960, 1108);
  const cabecalho = retangulo(12, 12, 1936, 84);
  const painel = retangulo(1608, 113, 340, 533);
  assert.deepEqual(margensDoEnquadramento(mapa, cabecalho, painel), {
    paddingTopLeft: [FOLGA, 96 + FOLGA],
    paddingBottomRight: [352 + FOLGA, FOLGA_BASE],
  });
});

test('celular: painel fechado não ocupa a direita', () => {
  const mapa = retangulo(0, 0, 390, 844);
  const cabecalho = retangulo(8, 8, 374, 98);
  const margens = margensDoEnquadramento(mapa, cabecalho, OCULTO);
  assert.deepEqual(margens.paddingTopLeft, [FOLGA, 106 + FOLGA]);
  assert.deepEqual(margens.paddingBottomRight, [FOLGA, FOLGA_BASE]);
});

test('sem cabeçalho nem painel, só as folgas', () => {
  assert.deepEqual(margensDoEnquadramento(retangulo(0, 0, 800, 600), undefined, undefined), {
    paddingTopLeft: [FOLGA, FOLGA],
    paddingBottomRight: [FOLGA, FOLGA_BASE],
  });
});

test('tela pequena demais para descontar a sobreposição: enquadra no mapa inteiro', () => {
  // Celular deitado: o painel lateral aparece e o cabeçalho toma quase toda a altura.
  const mapa = retangulo(0, 0, 500, 300);
  const cabecalho = retangulo(12, 12, 476, 120);
  const painel = retangulo(148, 140, 340, 140);
  assert.deepEqual(margensDoEnquadramento(mapa, cabecalho, painel), {
    paddingTopLeft: [FOLGA, FOLGA],
    paddingBottomRight: [FOLGA, FOLGA_BASE],
  });
});
