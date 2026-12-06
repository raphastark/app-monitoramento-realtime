import { fetchNovacapPositions, normalizePositions, POSITION_MAX_AGE_MS } from '../server/novacap.js';
import { enrichPositions, readFleetCatalog } from '../server/fleet.js';
import { addDirections } from '../server/direction.js';
import { lerSentidosColetor } from '../server/coletor.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método não permitido.' });
  }
  const token = process.env.NOVACAP_GPS_TOKEN?.trim();
  if (!token || !/^[A-Z0-9]{64}$/.test(token)) {
    return res.status(503).json({ error: 'Integração GPS ainda não configurada.' });
  }
  // O cliente não escolhe empresa, URL ou janela: esta rota só serve o mapa atual.
  const end = Date.now();
  try {
    // O sentido do coletor é auxiliar: sem chave, lento ou fora do ar, vira um Map vazio.
    const [positions, coletor] = await Promise.all([
      fetchNovacapPositions({
        token, start: end - POSITION_MAX_AGE_MS, end,
        signal: AbortSignal.timeout(15000),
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
    return res.status(200).json({
      veiculos: enrichPositions(veiculos, fleet),
      consultadoEm: new Date(end).toISOString(),
      cadastroFrota: {
        status: fleet.status,
        dataReferencia: fleet.referenceDate,
        totalVeiculos: fleet.status === 'ready' ? fleet.vehicles.size : null,
      },
    });
  } catch (error) {
    // Nunca retornar/logar corpo de erro da fornecedora, request ou credencial.
    const unavailable = [401, 403, 429, 503].includes(error.status);
    return res.status(unavailable ? 503 : 502).json({
      error: 'Não foi possível atualizar as posições. Nova tentativa em um minuto.',
    });
  }
}
