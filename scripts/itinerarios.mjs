// Gera shared/itinerarios.js (traçados) e shared/itinerariosIndice.js (linhas e destinos) a partir do GTFS público da SMTR.
//
// Uso: node scripts/itinerarios.mjs <pasta-com-routes.txt-trips.txt-shapes.txt-feed_info.txt>
//
// Fonte preferida: o feed vigente em `rj-smtr.gtfs` no BigQuery, exportado em CSV com os nomes
// de coluna do GTFS (ver README). O zip de https://dados.mobilidade.rio/gtfs/schedule também
// serve, mas pode estar meses atrás do feed vigente.
//
// Entram todas as linhas e variantes (SV624, SP265…) cuja linha-base está em LINE_COLORS:
// para cada sentido (direction_id 0 = ida, 1 = volta), o shape usado pela maioria das viagens.
// Itinerário é dado público; refaça quando a SMTR mudar o trajeto ou a Novacap ganhar linha.
import { createReadStream, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { LINE_COLORS, lineStyle } from '../src/components/lines.js';

const dir = process.argv[2];
if (!dir) {
  console.error('Uso: node scripts/itinerarios.mjs <pasta-do-gtfs-descompactado>');
  process.exit(1);
}

// CSV do GTFS: vírgula, aspas duplas opcionais, aspas escapadas como "".
function parseLine(line) {
  const fields = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { fields.push(field); field = ''; }
    else field += char;
  }
  fields.push(field);
  return fields;
}

async function* rows(file) {
  const lines = createInterface({ input: createReadStream(join(dir, file), 'utf8'), crlfDelay: Infinity });
  let header;
  for await (const raw of lines) {
    const line = raw.replace(/^﻿/, '');
    if (!line.trim()) continue;
    const fields = parseLine(line);
    if (!header) { header = fields; continue; }
    yield Object.fromEntries(header.map((name, i) => [name, fields[i] ?? '']));
  }
}

const routes = new Map();
for await (const route of rows('routes.txt')) {
  const linha = route.route_short_name.trim().toUpperCase();
  const { base } = lineStyle(linha);
  if (base && LINE_COLORS[base]) routes.set(route.route_id, { linha, nome: route.route_long_name.trim() });
}

// Só shapes regulares. Os alternativos (desvio, obras, feira, eventos climáticos,
// excepcionalidade…) vêm com o marcador entre colchetes no destino, como
// "Padre Miguel [desvio_feira]", e servem à apuração por segmentos do subsídio.
const ALTERNATIVO = /\[[^\]]*\]/;

// linha → direção → contagem de shapes e de destinos
const uso = new Map();
for await (const trip of rows('trips.txt')) {
  const route = routes.get(trip.route_id);
  if (!route || !['0', '1'].includes(trip.direction_id) || !trip.shape_id) continue;
  if (ALTERNATIVO.test(trip.trip_headsign)) continue;
  const porLinha = uso.get(route.linha) ?? new Map();
  uso.set(route.linha, porLinha);
  const direcao = Number(trip.direction_id);
  const porDirecao = porLinha.get(direcao) ?? { shapes: new Map(), destinos: new Map() };
  porLinha.set(direcao, porDirecao);
  porDirecao.shapes.set(trip.shape_id, (porDirecao.shapes.get(trip.shape_id) ?? 0) + 1);
  const destino = trip.trip_headsign.trim();
  if (destino) porDirecao.destinos.set(destino, (porDirecao.destinos.get(destino) ?? 0) + 1);
}

// Correções de nomes informadas pelo responsável da Novacap. Só nomes: o traçado do GTFS fica como está.
// 371: o ponto final é na Praça da República há muito tempo (informado em 05/12/2026); o feed de
// 05/12/2026 voltou a chamá-lo de Praça Tiradentes, mas o shape regular termina no mesmo ponto que a
// SN624, que o próprio GTFS chama de Praça da República.
const CORRECOES = {
  371: { nome: 'Praça Seca - Praça da República', destinos: { 0: 'Praça da República' } },
};
const corrigido = (linha, campo, valor, direcao) => {
  const correcao = CORRECOES[linha];
  if (!correcao) return valor;
  return campo === 'nome' ? correcao.nome ?? valor : correcao.destinos?.[direcao] ?? valor;
};

const maisUsado = counts => [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];

const escolhidos = new Map();
for (const [linha, porLinha] of uso) {
  for (const [direcao, { shapes, destinos }] of porLinha) {
    escolhidos.set(`${linha}|${direcao}`, { linha, direcao, shape: maisUsado(shapes), destino: corrigido(linha, 'destino', maisUsado(destinos) ?? '', direcao) });
  }
}
const shapeIds = new Set([...escolhidos.values()].map(item => item.shape));

const pontosPorShape = new Map();
for await (const ponto of rows('shapes.txt')) {
  if (!shapeIds.has(ponto.shape_id)) continue;
  const lista = pontosPorShape.get(ponto.shape_id) ?? [];
  pontosPorShape.set(ponto.shape_id, lista);
  lista.push([Number(ponto.shape_pt_sequence), Number(ponto.shape_pt_lat), Number(ponto.shape_pt_lon)]);
}

// Douglas-Peucker em metros (projeção local): tira pontos colineares sem mudar o traçado.
const TOLERANCIA_M = 2;
function simplificar(pontos) {
  const lat0 = pontos[0][0] * Math.PI / 180;
  const xy = pontos.map(([lat, lon]) => [lon * 111320 * Math.cos(lat0), lat * 110540]);
  const manter = new Uint8Array(pontos.length);
  manter[0] = manter[pontos.length - 1] = 1;
  const pilha = [[0, pontos.length - 1]];
  while (pilha.length) {
    const [ini, fim] = pilha.pop();
    const [ax, ay] = xy[ini];
    const [bx, by] = xy[fim];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maior = -1, indice = -1;
    for (let i = ini + 1; i < fim; i++) {
      const [px, py] = xy[i];
      const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
      const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
      if (d > maior) { maior = d; indice = i; }
    }
    if (maior > TOLERANCIA_M) {
      manter[indice] = 1;
      pilha.push([ini, indice], [indice, fim]);
    }
  }
  return pontos.filter((_, i) => manter[i]);
}

const nomes = new Map([...routes.values()].map(route => [route.linha, route.nome]));
const itinerarios = {};
let total = 0;
for (const item of [...escolhidos.values()].sort((a, b) => a.linha.localeCompare(b.linha, 'pt-BR', { numeric: true }) || a.direcao - b.direcao)) {
  const brutos = (pontosPorShape.get(item.shape) ?? []).sort((a, b) => a[0] - b[0]).map(([, lat, lon]) => [lat, lon]);
  if (brutos.length < 2) throw new Error(`Shape ${item.shape} da linha ${item.linha} sem pontos`);
  const pontos = simplificar(brutos).map(([lat, lon]) => [Number(lat.toFixed(5)), Number(lon.toFixed(5))]);
  total += pontos.length;
  itinerarios[item.linha] ??= { nome: corrigido(item.linha, 'nome', nomes.get(item.linha) ?? ''), sentidos: [] };
  itinerarios[item.linha].sentidos.push({ direcao: item.direcao, destino: item.destino, shape: item.shape, pontos });
}
for (const [linha, { sentidos }] of Object.entries(itinerarios)) {
  if (sentidos.length !== 2) console.warn(`Aviso: linha ${linha} com ${sentidos.length} sentido(s) no GTFS.`);
}

const feed = readFileSync(join(dir, 'feed_info.txt'), 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).map(parseLine);
const campoFeed = nome => feed[1]?.[feed[0].indexOf(nome)] || null;
const editor = campoFeed('feed_publisher_name') ?? 'SMTR';
// Início de vigência do feed; sem ele (zip antigo), a data do arquivo de shapes.
const publicado = campoFeed('feed_start_date')?.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')
  ?? statSync(join(dir, 'shapes.txt')).mtime.toISOString().slice(0, 10);

const corpo = `// Gerado por scripts/itinerarios.mjs a partir do GTFS público da SMTR. Não editar à mão.
// Pontos [latitude, longitude]; direcao 0 = ida e 1 = volta, como no direction_id do GTFS.
export const ITINERARIOS = ${JSON.stringify(itinerarios)};
`;
writeFileSync(new URL('../shared/itinerarios.js', import.meta.url), corpo);

// Índice leve para o painel: o traçado completo só é baixado quando alguém pede para vê-lo.
const indice = Object.fromEntries(Object.entries(itinerarios).map(([linha, { nome, sentidos }]) => [
  linha, { nome, destinos: Object.fromEntries(sentidos.map(s => [s.direcao, s.destino])) },
]));
writeFileSync(new URL('../shared/itinerariosIndice.js', import.meta.url), `// Gerado por scripts/itinerarios.mjs junto com itinerarios.js. Não editar à mão.
export const FONTE_ITINERARIOS = ${JSON.stringify({ editor, fonte: 'GTFS da SMTR', feedDe: publicado, versao: campoFeed('feed_version') })};

export const INDICE_ITINERARIOS = ${JSON.stringify(indice, null, 2)};
`);
console.log(`${Object.keys(itinerarios).length} linhas, ${total} pontos, ${(corpo.length / 1024).toFixed(0)} KB.`);
