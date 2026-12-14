import { createHmac } from 'node:crypto';
import { fetchNovacapPositions, normalizePositions, POSITION_MAX_AGE_MS } from './novacap.js';
import { enrichPositions, readFleetCatalog } from './fleet.js';
import { addDirections } from './direction.js';
import { lerSentidosColetor } from './coletor.js';

export const INTERVALO = 60_000;
export const CHAVE = 'gps-2d:posicoes:v1';
export const FILA = 'posicoes-2d';

// Apenas pedidos gerados pela rota do mapa podem acionar o consumidor.
export function assinarPedido(pedido) {
  const chave = process.env.NOVACAP_GPS_TOKEN?.trim();
  if (!chave) throw new Error('GPS indisponível');
  return createHmac('sha256', chave).update(FILA + ':' + pedido).digest('hex');
}

export async function coletar(end) {
  const token = process.env.NOVACAP_GPS_TOKEN?.trim();
  if (!token || !/^[A-Z0-9]{64}$/.test(token)) throw new Error('GPS indisponível');
  // O sentido do coletor é auxiliar: sem chave, lento ou fora do ar, vira um Map vazio.
  const [positions, coletor] = await Promise.all([
    fetchNovacapPositions({
      token, start: end - POSITION_MAX_AGE_MS, end,
      signal: AbortSignal.timeout(15000), dividir: false,
    }),
    lerSentidosColetor({ secret: process.env.FLEET_READ_SECRET?.trim(), signal: AbortSignal.timeout(4000) }),
  ]);
  const fleet = readFleetCatalog(process.env.NOVACAP_FLEET_JSON);
  let veiculos = normalizePositions(positions, end);
  try {
    veiculos = addDirections(veiculos, positions, { now: end, coletor });
  } catch {
    // Sentido é auxiliar: uma falha nele não pode derrubar o GPS.
    veiculos = veiculos.map(veiculo => ({ ...veiculo, sentido: null }));
  }
  return {
    veiculos: enrichPositions(veiculos, fleet),
    consultadoEm: new Date(end).toISOString(),
    cadastroFrota: {
      status: fleet.status,
      dataReferencia: fleet.referenceDate,
      totalVeiculos: fleet.status === 'ready' ? fleet.vehicles.size : null,
    },
  };
}

// A fila serializa todas as instâncias. Reservar antes da chamada evita repetições
// até se o processo cair ou o fornecedor devolver erro. Nunca gravar o token.
export async function atualizar(cache, pedido, buscar = coletar, agora = Date.now()) {
  if (!Number.isFinite(pedido) || agora - pedido >= INTERVALO || pedido > agora + 1000) return;
  const anterior = await cache.get(CHAVE);
  if (anterior && agora < anterior.proxima) return;
  const reserva = { inicio: agora, proxima: agora + INTERVALO, pendente: true };
  await cache.set(CHAVE, reserva, { ttl: 180 });
  // Se a reserva não persistiu, falhar sem tocar na fornecedora.
  const gravada = await cache.get(CHAVE);
  if (!gravada?.pendente || gravada.inicio !== agora) return;
  let dados = null;
  let status = 200;
  try {
    dados = await buscar(agora);
  } catch (erro) {
    // Compartilhar o estado da falha, nunca o corpo ou a credencial.
    status = [401, 403, 429, 503].includes(erro?.status) ? 503 : 502;
  }
  await cache.set(CHAVE, { ...reserva, pendente: false, status, dados }, { ttl: 180 });
}

const dormir = ms => new Promise(resolve => setTimeout(resolve, ms));

// Uma promessa por processo evita que um pico de clientes também multiplique as leituras.
export function criarLeitor({ cache, enviar, esperar = dormir, agora = Date.now }) {
  let emCurso;
  let recente;
  async function ler() {
    const inicio = agora();
    let item = await cache.get(CHAVE);
    if (!item || inicio >= item.proxima) {
      // Uma rodada é a validade da última leitura. Um pico que atravessa :00
      // continua tendo a mesma chave, inclusive em máquinas distintas.
      const rodada = item ? 'apos-' + item.proxima : 'inicio-' + Math.floor(inicio / INTERVALO);
      await enviar(FILA, { pedido: inicio }, {
        idempotencyKey: 'gps-2d-' + rodada, retentionSeconds: 60,
      });
    }
    for (let pausa = 120; !item || item.pendente || item.proxima <= inicio; pausa = Math.min(650, pausa * 1.5)) {
      if (agora() - inicio > 21000) throw new Error('Tempo esgotado');
      await esperar(pausa);
      item = await cache.get(CHAVE);
    }
    recente = item;
    return item;
  }
  return () => {
    if (recente && agora() < recente.proxima) return Promise.resolve(recente);
    emCurso ??= ler().finally(() => { emCurso = null; });
    return emCurso;
  };
}
