import { QueueClient } from '@vercel/queue';
import { getCache } from '@vercel/functions';
import { assinarPedido, atualizar } from '../server/coleta.js';

// Somente o consumidor privado pode fazer uma consulta externa em produção.
const fila = new QueueClient();
export default fila.handleNodeCallback(async ({ pedido, assinatura }, metadata) => {
  if (metadata.deliveryCount > 1 || !Number.isFinite(pedido) || assinatura !== assinarPedido(pedido)) return;
  await atualizar(getCache(), pedido);
});
