import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchNovacapPositions, normalizePositions } from '../server/novacap.js';
import handler from './rotaLocal.js';

const now = Date.parse('2026-11-24T15:50:00Z');
const point = {
  id_veiculo: 'VEICULO-EXEMPLO', servico: '',
  latitude: -22.90, longitude: -43.20, velocidade: 15,
  datetime: '2026-11-24T15:49:05Z',
  datetime_envio: '2026-11-24T15:49:07Z',
  datetime_servidor: '2026-11-24T15:49:10Z',
};

test('normaliza o contrato do manual sem depender de prefixo B51/C51', () => {
  assert.deepEqual(normalizePositions([point], now), [{
    ordem: 'VEICULO-EXEMPLO', linha: '', foraServico: true, latitude: -22.9, longitude: -43.2,
    velocidade: 15, datahora: Date.parse(point.datetime),
  }]);
});

test('deduplica pela hora do GPS mesmo quando o ponto antigo foi enviado depois', () => {
  const older = { ...point, datetime: '2026-11-24T15:48:00Z', datetime_envio: '2026-11-24T15:49:59Z', latitude: -23 };
  const result = normalizePositions([point, point, older], now);
  assert.equal(result.length, 1);
  assert.equal(result[0].latitude, point.latitude);
});

test('descarta posições sem identificação, inválidas, antigas ou futuras', () => {
  const invalid = [
    null, {}, { ...point, id_veiculo: ' ' }, { ...point, latitude: null },
    { ...point, longitude: null }, { ...point, latitude: ' ' },
    { ...point, latitude: 91 }, { ...point, longitude: Infinity },
    { ...point, latitude: 0, longitude: 0 }, { ...point, datetime: null },
    { ...point, datetime: 'invalid' }, { ...point, datetime: '2026-11-24T15:44:59Z' },
    { ...point, datetime: '2026-11-24T15:52:00Z' },
  ];
  assert.deepEqual(normalizePositions(invalid, now), []);
  assert.equal(normalizePositions([{ ...point, datetime: '2026-11-24T15:45:00Z' }], now).length, 1);
});

test('distingue velocidade zero de velocidade ausente e permite serviço vazio', () => {
  assert.equal(normalizePositions([{ ...point, velocidade: 0 }], now)[0].velocidade, 0);
  assert.equal(normalizePositions([{ ...point, velocidade: null }], now)[0].velocidade, null);
  assert.equal(normalizePositions([{ ...point, servico: null }], now)[0].linha, '');
});

test('consulta HTTPS, empresa 421 e UTC com token somente no cabeçalho', async () => {
  const signal = AbortSignal.timeout(1000);
  await fetchNovacapPositions({ token: 'TEST-ONLY', start: now - 300000, end: now, signal,
    fetchImpl: async (url, options) => {
      assert.equal(url.origin, 'https://apiproducao.ccomobility.com.br');
      assert.equal(url.pathname, '/api/v1/GpsRioonibus');
      assert.equal(url.searchParams.get('empresa'), '421');
      assert.equal(url.searchParams.get('dataInicial'), '2026-11-24T15:45:00.000Z');
      assert.equal(url.searchParams.get('dataFinal'), '2026-11-24T15:50:00.000Z');
      assert.ok(!url.toString().includes('TEST-ONLY'));
      assert.equal(options.headers.Authorization, 'Bearer TEST-ONLY');
      assert.equal(options.signal, signal);
      assert.equal(options.redirect, 'error');
      return Response.json([]);
    },
  });
});

test('divide janela em 413 e deduplica a fronteira inclusiva', async () => {
  const ranges = [];
  const signal = AbortSignal.timeout(1000);
  const data = await fetchNovacapPositions({ token: 'TEST-ONLY', start: now - 300000, end: now, signal,
    fetchImpl: async (url, options) => {
      assert.equal(options.signal, signal);
      ranges.push([Date.parse(url.searchParams.get('dataInicial')), Date.parse(url.searchParams.get('dataFinal'))]);
      return ranges.length === 1 ? new Response('', { status: 413 }) : Response.json([point]);
    },
  });
  assert.equal(ranges.length, 3);
  assert.equal(ranges[1][0], ranges[0][0]);
  assert.equal(ranges[1][1], ranges[2][0]);
  assert.equal(ranges[2][1], ranges[0][1]);
  assert.equal(normalizePositions(data, now).length, 1);
});

test('limita a divisão de 413 e rejeita respostas que não sejam arrays', async () => {
  const args = { token: 'TEST-ONLY', start: now - 300000, end: now, signal: AbortSignal.timeout(1000) };
  let calls = 0;
  await assert.rejects(fetchNovacapPositions({ ...args, fetchImpl: async () => {
    calls++;
    return new Response('', { status: 413 });
  } }), { status: 413 });
  assert.equal(calls, 5);
  await assert.rejects(fetchNovacapPositions({ ...args, fetchImpl: async () => Response.json({ error: 'invalid' }) }));
});

function responseRecorder() {
  return {
    headers: {}, statusCode: null, body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; return this; },
  };
}

test('rota recusa método incorreto e credencial ausente ou mascarada', async t => {
  t.mock.method(globalThis, 'fetch', async () => assert.fail('Não deve consultar a fornecedora'));
  const saved = process.env.NOVACAP_GPS_TOKEN;
  t.after(() => saved === undefined ? delete process.env.NOVACAP_GPS_TOKEN : process.env.NOVACAP_GPS_TOKEN = saved);
  const post = responseRecorder();
  await handler({ method: 'POST' }, post);
  assert.equal(post.statusCode, 405);
  for (const token of ['', 'MASKED***']) {
    process.env.NOVACAP_GPS_TOKEN = token;
    const res = responseRecorder();
    await handler({ method: 'GET' }, res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['Cache-Control'], 'private, no-store');
  }
});

test('rota fixa janela/empresa, entrega dados normalizados e não expõe segredo', async t => {
  const saved = process.env.NOVACAP_GPS_TOKEN;
  process.env.NOVACAP_GPS_TOKEN = 'A'.repeat(64); // credencial sintética, nunca enviada à rede
  t.after(() => saved === undefined ? delete process.env.NOVACAP_GPS_TOKEN : process.env.NOVACAP_GPS_TOKEN = saved);
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.searchParams.get('empresa'), '421');
    assert.equal(url.searchParams.get('dataInicial'), '2026-11-24T15:45:00.000Z');
    return Response.json([{ ...point, Authorization: process.env.NOVACAP_GPS_TOKEN }]);
  });
  const res = responseRecorder();
  await handler({ method: 'GET', query: { empresa: '999', dataInicial: '2000-01-01', url: 'https://example.com' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.veiculos.length, 1);
  assert.equal(res.body.consultadoEm, '2026-11-24T15:50:00.000Z');
  assert.ok(!JSON.stringify(res.body).includes(process.env.NOVACAP_GPS_TOKEN));
  assert.equal(res.headers['Access-Control-Allow-Origin'], undefined);
});

test('erros de autenticação, limite, indisponibilidade e timeout não vazam corpo externo', async t => {
  const saved = process.env.NOVACAP_GPS_TOKEN;
  process.env.NOVACAP_GPS_TOKEN = 'A'.repeat(64);
  t.after(() => saved === undefined ? delete process.env.NOVACAP_GPS_TOKEN : process.env.NOVACAP_GPS_TOKEN = saved);
  for (const status of [400, 401, 403, 413, 429, 500, 503, 'timeout']) {
    const mock = t.mock.method(globalThis, 'fetch', async () => {
      if (status === 'timeout') throw new DOMException('private details', 'TimeoutError');
      return new Response('private details', { status });
    });
    const res = responseRecorder();
    await handler({ method: 'GET' }, res);
    assert.ok([502, 503].includes(res.statusCode));
    assert.equal(mock.mock.callCount(), 1, 'sem chamadas adicionais em caso de erro');
    assert.ok(!JSON.stringify(res.body).includes('private details'));
    mock.mock.restore();
  }
});
