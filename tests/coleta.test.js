import test from 'node:test';
import assert from 'node:assert/strict';
import { criarRota } from '../server/rota.js';
import { atualizar, criarLeitor, INTERVALO, FILA } from '../server/coleta.js';

function ambiente() {
  let hora = 120_000;
  let valor;
  let chamadas = 0;
  const chaves = new Set();
  const cache = {
    async get() { return valor; },
    async set(_, item) { valor = item; },
  };
  async function coletar(inicio) {
    chamadas++;
    return { consultadoEm: inicio };
  }
  const enviar = async (fila, { pedido }, { idempotencyKey }) => {
    assert.equal(fila, FILA);
    if (chaves.has(idempotencyKey)) return;
    chaves.add(idempotencyKey);
    await atualizar(cache, pedido, coletar, hora);
  };
  const leitor = () => criarLeitor({ cache, enviar, agora: () => hora,
    esperar: () => new Promise(resolve => setTimeout(resolve, 1)) });
  return { cache, leitor, coletar, agora: () => hora, passar: ms => { hora += ms; }, chamadas: () => chamadas };
}

test('500 passageiros em 10 instâncias compartilham uma única coleta por rodada', async () => {
  assert.equal(INTERVALO, 60000);
  const a = ambiente();
  const instancias = Array.from({ length: 10 }, a.leitor);
  async function pico() {
    const itens = await Promise.all(Array.from({ length: 500 }, (_, i) => instancias[i % 10]()));
    assert.equal(new Set(itens.map(i => i.dados.consultadoEm)).size, 1);
  }
  await pico();
  a.passar(INTERVALO - 1);
  await pico();
  assert.equal(a.chamadas(), 1);
  a.passar(1);
  await pico();
  assert.equal(a.chamadas(), 2);
  a.passar(10 * INTERVALO);
  assert.equal(a.chamadas(), 2, 'sem usuários, sem consulta');
  await pico();
  assert.equal(a.chamadas(), 3);
});

test('reserva antes da consulta, falha compartilhada e descarte de comandos atrasados', async () => {
  const a = ambiente();
  const t = a.agora();
  await atualizar(a.cache, t, async () => {
    assert.equal((await a.cache.get()).pendente, true);
    throw Error('detalhe sensível');
  }, t);
  await atualizar(a.cache, t, a.coletar, t + 1);
  assert.equal((await a.leitor()()).dados, null);
  assert.ok(!JSON.stringify(await a.cache.get()).includes('sensível'));
  a.passar(INTERVALO);
  await atualizar(a.cache, t, a.coletar, a.agora());
  assert.equal(a.chamadas(), 0);
  await a.leitor()();
  assert.equal(a.chamadas(), 1);
});

test('processos que atravessam a virada do minuto pedem a mesma rodada vencida', async () => {
  let concluida = false;
  const chaves = new Set();
  const cache = { get: async () => concluida
    ? { proxima: 180010, dados: { consultadoEm: 120010 } }
    : { proxima: 119900, dados: { consultadoEm: 59900 } } };
  const enviar = async (_, __, { idempotencyKey }) => { chaves.add(idempotencyKey); concluida = true; };
  const processos = [119990, 120010].map(t => criarLeitor({
    cache, enviar, agora: () => t, esperar: async () => {},
  }));
  const respostas = await Promise.all(processos.map(ler => ler()));
  assert.equal(chaves.size, 1);
  assert.equal(respostas[0].dados.consultadoEm, respostas[1].dados.consultadoEm);
});

test('fila indisponível não libera consulta direta por navegador', async () => {
  const cache = { get: async () => null };
  const ler = criarLeitor({ cache, enviar: async () => { throw Error('indisponível'); } });
  await assert.rejects(ler());
});

test('não consulta se o cache falhar ao gravar a reserva', async () => {
  const cache = { get: async () => null, set: async () => {} };
  let consultas = 0;
  await atualizar(cache, 1000, async () => { consultas++; }, 1000);
  assert.equal(consultas, 0);
});

test('uma resposta compartilhada preserva o horário original, o cadastro e expira pontos individualmente', async t => {
  const salvo = process.env.NOVACAP_GPS_TOKEN;
  t.after(() => {
    if (salvo === undefined) delete process.env.NOVACAP_GPS_TOKEN;
    else process.env.NOVACAP_GPS_TOKEN = salvo;
  });
  process.env.NOVACAP_GPS_TOKEN = 'A'.repeat(64);
  const inicio = 1_000_000;
  t.mock.method(Date, 'now', () => inicio + 45000);
  const dados = {
    consultadoEm: new Date(inicio).toISOString(), cadastroFrota: { status: 'ready' },
    veiculos: [{ ordem: 'A', datahora: inicio }, { ordem: 'B', datahora: inicio - 270000 }],
  };
  const rota = criarRota(async () => ({ dados, proxima: inicio + INTERVALO }));
  const res = {
    setHeader(k, v) { this[k] = v; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
  await rota({ method: 'GET' }, res);
  assert.equal(res.code, 200);
  assert.equal(res['X-GPS-Proxima-Ms'], '15000');
  assert.equal(res['Cache-Control'], 'private, no-store');
  assert.deepEqual(res.body, { ...dados, veiculos: [dados.veiculos[0]] });
  assert.equal(dados.veiculos.length, 2);
});
