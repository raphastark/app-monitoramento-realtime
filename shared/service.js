// Mesmos serviços não operacionais reconhecidos pelo monitoramento-frota.
// Na API privada da Conecta, vazio/nulo = fora de serviço foi confirmado
// pelo responsável da Novacap em 30/11/2026; o manual só permite campo vazio.
// null/vazio explícito é fora de serviço; campo ausente ou malformado é desconhecido.
export function isOutOfService(service) {
  if (service === null) return true;
  if (typeof service !== 'string') return false;
  const normalized = service.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .trim().replace(/\s+/g, ' ').toUpperCase();
  return !normalized || ['GARAGEM', 'MANUTENCAO', 'TREINO'].includes(normalized)
    || normalized.startsWith('FORA DE OP');
}
