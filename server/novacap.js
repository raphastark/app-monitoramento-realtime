import { isOutOfService } from '../shared/service.js';

export const POSITION_MAX_AGE_MS = 5 * 60 * 1000;
const ENDPOINT = 'https://apiproducao.ccomobility.com.br/api/v1/GpsRioonibus';

export async function fetchNovacapPositions({ token, start, end, signal, dividir = true, fetchImpl = fetch }) {
  const url = new URL(ENDPOINT);
  url.searchParams.set('dataInicial', new Date(start).toISOString());
  url.searchParams.set('dataFinal', new Date(end).toISOString());
  url.searchParams.set('empresa', '421');
  const response = await fetchImpl(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal, redirect: 'error', cache: 'no-store',
  });
  // Dividir a janela em caso de limite de pontos preserva a cobertura.
  // Todas as chamadas compartilham o timeout; a fronteira será deduplicada.
  if (dividir && response.status === 413 && end - start > 30000) {
    await response.body?.cancel();
    const middle = Math.floor((start + end) / 2);
    const first = await fetchNovacapPositions({ token, start, end: middle, signal, fetchImpl });
    const second = await fetchNovacapPositions({ token, start: middle, end, signal, fetchImpl });
    return first.concat(second);
  }
  if (!response.ok) {
    await response.body?.cancel();
    const error = new Error('GPS upstream unavailable');
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error('Invalid GPS response');
  return data;
}

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function normalizePositions(positions, now) {
  const byVehicle = new Map();
  for (const point of positions) {
    if (!point || typeof point !== 'object') continue;
    const id = typeof point.id_veiculo === 'string' ? point.id_veiculo.trim() : '';
    const time = typeof point.datetime === 'string' ? Date.parse(point.datetime) : NaN;
    const { latitude, longitude } = point;
    if (!id || !Number.isFinite(time) || time < now - POSITION_MAX_AGE_MS || time > now + 60000) continue;
    if (!finiteNumber(latitude) || !finiteNumber(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
    if (latitude === 0 && longitude === 0) continue;
    const previous = byVehicle.get(id);
    // A resposta vem ordenada por envio, que pode diferir da hora da posição.
    if (previous && previous.datahora > time) continue;
    byVehicle.set(id, {
      ordem: id,
      linha: typeof point.servico === 'string' ? point.servico.trim() : '',
      foraServico: isOutOfService(point.servico),
      latitude, longitude,
      velocidade: finiteNumber(point.velocidade) && point.velocidade >= 0 ? point.velocidade : null,
      datahora: time,
    });
  }
  return [...byVehicle.values()];
}
