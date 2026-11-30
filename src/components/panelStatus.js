// Textos e estados do painel no padrão do design system Novacap:
// datas "28/11/2026 20:56", recência "há 2 min", selos ok/atenção/crítico/sem dados,
// avisos que dizem o que falhou e o que continua funcionando.
const TIME_ZONE = 'America/Sao_Paulo';
const parts = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function pieces(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return Object.fromEntries(parts.formatToParts(date).map(p => [p.type, p.value]));
}

export function formatDateTime(value) {
  const p = pieces(value);
  return p ? `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}` : '—';
}

export function formatTime(value) {
  const p = pieces(value);
  return p ? `${p.hour}:${p.minute}` : '—';
}

// Datas de referência chegam como AAAA-MM-DD, sem fuso.
export function formatReferenceDate(isoDate, { withYear = true } = {}) {
  const match = typeof isoDate === 'string' && isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '—';
  return withYear ? `${match[3]}/${match[2]}/${match[1]}` : `${match[3]}/${match[2]}`;
}

export function formatRecency(timestamp, now) {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 60) return `há ${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `há ${minutes} min`;
  return `há ${Math.floor(minutes / 60)} h`;
}

export function gpsSeal({ status, lastUpdated }) {
  if (status === 'success') {
    return { tone: 'ok', line1: 'GPS Conecta · Operacional', line2: `consulta ${formatTime(lastUpdated)}` };
  }
  if (status === 'error') {
    return {
      tone: 'critico', line1: 'GPS Conecta · Indisponível',
      line2: lastUpdated ? `última consulta ${formatDateTime(lastUpdated)}` : 'nenhuma consulta concluída',
    };
  }
  return { tone: 'sem-dados', line1: 'GPS Conecta · Carregando', line2: 'primeira consulta' };
}

export function fleetSeal({ fleetStatus, fleetTotal, fleetReferenceDate }) {
  if (fleetStatus === 'ready') {
    return {
      tone: 'ok', line1: 'Cadastro da frota · Operacional',
      line2: `ref. ${formatReferenceDate(fleetReferenceDate, { withYear: false })} · ${fleetTotal ?? '—'} veículos`,
    };
  }
  if (fleetStatus) {
    return { tone: 'atencao', line1: 'Cadastro da frota · Indisponível', line2: 'posições seguem sem dados cadastrais' };
  }
  return { tone: 'sem-dados', line1: 'Cadastro da frota · Carregando', line2: '—' };
}

export function panelNotices({ status, positions, tracked }) {
  if (status === 'error') {
    return [{
      tone: 'critico', title: 'GPS indisponível.',
      text: 'O mapa mantém as últimas posições por até 5 min e tenta de novo a cada minuto.',
    }];
  }
  if (status === 'success' && positions === 0) {
    return [{
      tone: 'sem-dados', title: 'Nenhuma posição nos últimos 5 minutos.',
      text: 'Ausência no mapa não significa que o veículo esteja fora de operação.',
    }];
  }
  if (status === 'success' && tracked === 0) {
    return [{
      tone: 'sem-dados', title: 'Nenhum ônibus para exibir no mapa.',
      text: 'Os registros recentes indicam serviço não operacional ou estão fora da área exibida, incluindo garagens.',
    }];
  }
  return [];
}

// Número-manchete: veículos no mapa, com a fração que dá sentido a ele.
export function headline({ visible, tracked, fleetTotal, selectedCount }) {
  if (selectedCount > 0) {
    return { value: visible, of: `de ${tracked}`, rest: 'no mapa', note: selectedCount === 1 ? 'Na linha selecionada' : `Nas ${selectedCount} linhas selecionadas` };
  }
  if (fleetTotal !== null && fleetTotal !== undefined) {
    return { value: visible, of: `de ${fleetTotal}`, rest: 'ônibus da frota', note: 'Com GPS de até 5 min' };
  }
  return { value: visible, of: null, rest: 'ônibus com GPS', note: 'De até 5 min' };
}
