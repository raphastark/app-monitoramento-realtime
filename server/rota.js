import { POSITION_MAX_AGE_MS } from './novacap.js';

export function criarRota(ler) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'Método não permitido.' });
    }
    if (!/^[A-Z0-9]{64}$/.test(process.env.NOVACAP_GPS_TOKEN?.trim() || '')) {
      return res.status(503).json({ error: 'Integração GPS ainda não configurada.' });
    }
    let status = 503;
    try {
      const item = await ler();
      const agora = Date.now();
      if (item.proxima > agora && !item.pendente) {
        // Intervalo relativo para não depender do relógio do celular.
        res.setHeader('X-GPS-Proxima-Ms', String(item.proxima - agora));
        if (item.dados) {
          const { veiculos, ...resto } = item.dados;
          return res.status(200).json({
            ...resto, veiculos: veiculos.filter(v => v.datahora >= agora - POSITION_MAX_AGE_MS),
          });
        }
        status = item.status;
      }
    } catch {
      // Sem consulta direta se a fila ou o armazenamento estiverem indisponíveis.
    }
    return res.status(status).json({
      error: 'Não foi possível atualizar as posições. Nova tentativa em um minuto.',
    });
  };
}
