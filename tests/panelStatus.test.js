import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fleetSeal, formatDateTime, formatRecency, formatReferenceDate, formatTime, gpsSeal, headline, panelNotices,
} from '../src/components/panelStatus.js';

const consulta = '2026-11-28T23:56:02.000Z'; // 20:56 em Brasília

test('datas no formato do design system, em horário de Brasília', () => {
  assert.equal(formatDateTime(consulta), '28/11/2026 20:56');
  assert.equal(formatDateTime(Date.parse(consulta)), '28/11/2026 20:56');
  assert.equal(formatTime(consulta), '20:56');
  assert.equal(formatDateTime('inválida'), '—');
  assert.equal(formatReferenceDate('2026-11-24'), '24/11/2026');
  assert.equal(formatReferenceDate('2026-11-24', { withYear: false }), '24/11');
  assert.equal(formatReferenceDate(null), '—');
});

test('recência em segundos, minutos e horas', () => {
  const now = Date.parse(consulta);
  assert.equal(formatRecency(now - 40_000, now), 'há 40 s');
  assert.equal(formatRecency(now - 125_000, now), 'há 2 min');
  assert.equal(formatRecency(now - 2 * 3600_000, now), 'há 2 h');
  assert.equal(formatRecency(now + 5000, now), 'há 0 s');
});

test('selo do GPS: operacional, fonte principal fora (crítico) e carregando', () => {
  assert.deepEqual(gpsSeal({ status: 'success', lastUpdated: consulta }),
    { tone: 'ok', line1: 'GPS Conecta · Operacional', line2: 'consulta 20:56' });
  assert.equal(gpsSeal({ status: 'error', lastUpdated: consulta }).tone, 'critico');
  assert.equal(gpsSeal({ status: 'error', lastUpdated: consulta }).line2, 'última consulta 28/11/2026 20:56');
  assert.equal(gpsSeal({ status: 'error', lastUpdated: null }).line2, 'nenhuma consulta concluída');
  assert.equal(gpsSeal({ status: 'loading', lastUpdated: null }).tone, 'sem-dados');
});

test('selo do cadastro: fonte auxiliar fora é atenção, não crítico', () => {
  assert.deepEqual(fleetSeal({ fleetStatus: 'ready', fleetTotal: 140, fleetReferenceDate: '2026-11-24' }),
    { tone: 'ok', line1: 'Cadastro da frota · Operacional', line2: 'ref. 24/11 · 140 veículos' });
  for (const fleetStatus of ['not_configured', 'invalid']) {
    assert.equal(fleetSeal({ fleetStatus, fleetTotal: null, fleetReferenceDate: null }).tone, 'atencao');
  }
  assert.equal(fleetSeal({ fleetStatus: null }).tone, 'sem-dados');
});

test('avisos dizem o que falhou e o que continua; sem aviso quando está tudo certo', () => {
  assert.equal(panelNotices({ status: 'error', positions: 30 })[0].tone, 'critico');
  assert.match(panelNotices({ status: 'error', positions: 30 })[0].text, /últimas posições/);
  assert.equal(panelNotices({ status: 'success', positions: 0 })[0].tone, 'sem-dados');
  assert.deepEqual(panelNotices({ status: 'success', positions: 12 }), []);
  assert.deepEqual(panelNotices({ status: 'loading', positions: 0 }), []);
});

test('manchete: fração da frota, das linhas filtradas ou só o número', () => {
  assert.deepEqual(headline({ visible: 69, tracked: 69, fleetTotal: 140, selectedCount: 0 }),
    { value: 69, of: 'de 140', rest: 'ônibus da frota', note: 'Com GPS de até 5 min' });
  assert.deepEqual(headline({ visible: 14, tracked: 69, fleetTotal: 140, selectedCount: 1 }),
    { value: 14, of: 'de 69', rest: 'no mapa', note: 'Na linha selecionada' });
  assert.equal(headline({ visible: 30, tracked: 69, fleetTotal: null, selectedCount: 2 }).note, 'Nas 2 linhas selecionadas');
  assert.equal(headline({ visible: 69, tracked: 69, fleetTotal: null, selectedCount: 0 }).of, null);
});

test('distingue ausência de GPS de posições excluídas por serviço ou área', () => {
  const notices = panelNotices({ status: 'success', positions: 12, tracked: 0 });
  assert.equal(notices[0].title, 'Nenhum ônibus para exibir no mapa.');
  assert.match(notices[0].text, /serviço não operacional/);
  assert.deepEqual(panelNotices({ status: 'success', positions: 12, tracked: 2 }), []);
  assert.equal(panelNotices({ status: 'success', positions: 0, tracked: 0 })[0].title,
    'Nenhuma posição nos últimos 5 minutos.');
  assert.equal(panelNotices({ status: 'error', positions: 12, tracked: 0 })[0].tone, 'critico');
});
