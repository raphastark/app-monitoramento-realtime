import { getCache } from '@vercel/functions';
import { send } from '@vercel/queue';
import { assinarPedido, criarLeitor } from '../server/coleta.js';
import { criarRota } from '../server/rota.js';

let leitor;
export default criarRota(() => {
  leitor ??= criarLeitor({
    cache: getCache(),
    enviar: (fila, { pedido }, opcoes) => send(fila, { pedido, assinatura: assinarPedido(pedido) }, opcoes),
  });
  return leitor();
});
