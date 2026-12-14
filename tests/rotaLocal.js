import { atualizar } from '../server/coleta.js';
import { criarRota } from '../server/rota.js';

// Cada cenário de integração começa com uma rodada sem dados anteriores.
export default criarRota(async () => {
  let valor;
  const cache = {
    async get() { return valor; },
    async set(_, item) { valor = item; },
  };
  const inicio = Date.now();
  await atualizar(cache, inicio);
  return valor;
});
