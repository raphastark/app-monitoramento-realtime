import { combinarSentido, inferirSentido, prepararTracado } from '../shared/direction.js';
import { ITINERARIOS } from '../shared/itinerarios.js';
import { COLETOR_IDADE_MAX_MS, numeroDoVeiculo } from './coletor.js';
import { POSITION_MAX_AGE_MS } from './novacap.js';

const preparados = new Map();
function sentidosDaLinha(linha, itinerarios) {
  const chave = linha.trim().toUpperCase();
  const itinerario = itinerarios[chave];
  if (!itinerario) return [];
  let lista = itinerarios === ITINERARIOS ? preparados.get(chave) : undefined;
  if (!lista) {
    lista = itinerario.sentidos.map(({ direcao, destino, pontos }) => ({
      direcao, destino, tracado: prepararTracado(pontos),
    }));
    if (itinerarios === ITINERARIOS) preparados.set(chave, lista);
  }
  return lista;
}

const mesmaLinha = (servico, linha) => typeof servico === 'string'
  && servico.trim().toUpperCase() === linha.trim().toUpperCase();

// Sentido do coletor (0 = ida, 1 = volta) só quando é recente e da mesma linha que a Conecta
// privada dá agora: depois de uma troca de linha, o sentido antigo não vale.
function sentidoInformado(vehicle, coletor, now) {
  const info = coletor.get(numeroDoVeiculo(vehicle.ordem));
  if (!info || !mesmaLinha(info.linha, vehicle.linha)) return null;
  if (info.time < now - COLETOR_IDADE_MAX_MS || info.time > now + 60000) return null;
  return info.sentido === 'ida' ? 0 : 1;
}

// Acrescenta `sentido` ({ direcao, destino, rumo } ou null) às posições normalizadas.
// A estimativa usa os pontos de GPS de cada veículo na mesma linha da posição atual. A consulta
// à fornecedora é por hora de envio e pode trazer posições antigas entregues com atraso:
// como em normalizePositions, só valem pontos com hora do GPS nos últimos cinco minutos
// antes de `now`, com até um minuto de relógio adiantado (os mesmos limites da normalização).
// `coletor` (de lerSentidosColetor) traz o sentido que a Conecta publica no gateway da SMTR;
// os dois se combinam em combinarSentido.
export function addDirections(vehicles, rawPositions, { now, itinerarios = ITINERARIOS, coletor = new Map() } = {}) {
  if (!Number.isFinite(now)) throw new TypeError('addDirections precisa de now');
  const corte = now - POSITION_MAX_AGE_MS;
  const trajetos = new Map();
  for (const point of rawPositions) {
    if (!point || typeof point !== 'object' || typeof point.id_veiculo !== 'string') continue;
    const { latitude, longitude } = point;
    const time = typeof point.datetime === 'string' ? Date.parse(point.datetime) : NaN;
    if (!Number.isFinite(time) || time < corte || time > now + 60000) continue;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    const id = point.id_veiculo.trim();
    const lista = trajetos.get(id) ?? [];
    trajetos.set(id, lista);
    lista.push({ time, servico: point.servico, latLon: [latitude, longitude] });
  }
  return vehicles.map(vehicle => {
    if (vehicle.foraServico || !vehicle.linha) return { ...vehicle, sentido: null };
    const sentidos = sentidosDaLinha(vehicle.linha, itinerarios);
    const posicao = [vehicle.latitude, vehicle.longitude];
    let estimado = null;
    if (sentidos.length) {
      const porHora = new Map();
      for (const ponto of trajetos.get(vehicle.ordem) ?? []) {
        if (ponto.time <= vehicle.datahora && mesmaLinha(ponto.servico, vehicle.linha)) porHora.set(ponto.time, ponto.latLon);
      }
      porHora.set(vehicle.datahora, posicao);
      const trajeto = [...porHora].sort((a, b) => a[0] - b[0]).map(([, latLon]) => latLon);
      estimado = inferirSentido(trajeto, sentidos);
    }
    const informado = sentidoInformado(vehicle, coletor, now);
    return { ...vehicle, sentido: combinarSentido(estimado, informado, sentidos, posicao) };
  });
}
