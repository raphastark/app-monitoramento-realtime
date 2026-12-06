// Itinerário de uma linha por vez, sob demanda: nada aparece até o usuário escolher.
import { prepararTracado, rotuloSentido } from '../../shared/direction.js';
import { INDICE_ITINERARIOS } from '../../shared/itinerariosIndice.js';
import { lineStyle } from './lines.js';

export const MODOS = [
  { value: 'nenhum', label: 'Não mostrar' },
  { value: 'ida', label: 'Ida' },
  { value: 'volta', label: 'Volta' },
  { value: 'ambos', label: 'Ida e volta' },
];
export const MODO_PADRAO = 'nenhum';

const DIRECOES = { nenhum: [], ida: [0], volta: [1], ambos: [0, 1] };
export function direcoesDoModo(modo) {
  return DIRECOES[modo] ?? [];
}

export const itineraryKey = linha => (typeof linha === 'string' ? linha.trim().toUpperCase() : '');

export function hasItinerary(linha) {
  return Object.hasOwn(INDICE_ITINERARIOS, itineraryKey(linha));
}

export function itineraryInfo(linha) {
  return INDICE_ITINERARIOS[itineraryKey(linha)] ?? null;
}

// Linhas selecionadas no filtro que têm itinerário, na ordem da seleção, sem repetir.
export function selectableLines(selected) {
  const vistas = new Set();
  return (selected ?? []).map(item => item.value).filter(linha => {
    const key = itineraryKey(linha);
    if (!hasItinerary(linha) || vistas.has(key)) return false;
    vistas.add(key);
    return true;
  });
}

// Linha cujo itinerário o painel oferece: a escolhida, se ainda selecionada; senão a primeira.
export function activeLine(selected, escolhida) {
  const linhas = selectableLines(selected);
  return linhas.find(linha => itineraryKey(linha) === itineraryKey(escolhida)) ?? linhas[0] ?? null;
}

// Ida na cor da linha, traço cheio; volta em azul-escuro e tracejada.
// Cor e traço juntos: o sentido não depende só da cor.
export const COR_VOLTA = '#2B3245'; // --color-brand-blue
export function pathStyle(linha, direcao) {
  if (direcao === 0) {
    return { color: lineStyle(linha).color ?? COR_VOLTA, weight: 5, opacity: 0.85, lineCap: 'round', lineJoin: 'round' };
  }
  return { color: COR_VOLTA, weight: 3, opacity: 0.9, dashArray: '8 7', lineCap: 'butt', lineJoin: 'round' };
}

// "Ida, para Castelo"; null quando o sentido não foi identificado ou veio malformado.
export function directionText(sentido) {
  if (!sentido || typeof sentido !== 'object') return null;
  const rotulo = rotuloSentido(sentido.direcao);
  if (!rotulo) return null;
  const destino = typeof sentido.destino === 'string' ? sentido.destino.trim() : '';
  return destino ? `${rotulo}, para ${destino}` : rotulo;
}

// Setas ao longo do traçado, a cada `intervalo` metros, apontando para onde o ônibus segue.
export function arrowPoints(pontos, intervalo = 900) {
  if (!Array.isArray(pontos) || pontos.length < 2) return [];
  const { acumulado } = prepararTracado(pontos);
  const total = acumulado[acumulado.length - 1];
  const setas = [];
  let i = 1;
  for (let s = intervalo / 2; s < total; s += intervalo) {
    while (i < acumulado.length - 1 && acumulado[i] < s) i++;
    const [a, b] = [pontos[i - 1], pontos[i]];
    const t = (s - acumulado[i - 1]) / ((acumulado[i] - acumulado[i - 1]) || 1);
    const latLon = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    const dy = b[0] - a[0];
    const dx = (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180);
    setas.push({ latLon, rumo: Math.round((Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360) });
  }
  return setas;
}
