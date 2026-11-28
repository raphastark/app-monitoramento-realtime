export const MAX_AGE_MS = 5 * 60 * 1000;

// O servidor só deduplica dentro de uma resposta. Entre consultas, uma resposta
// pode trazer um ponto mais antigo de um veículo (ou omiti-lo); a posição mais
// nova pela hora do GPS prevalece até vencer.
export function mergePositions(previous, incoming, now) {
  const cutoff = now - MAX_AGE_MS;
  const byVehicle = new Map();
  for (const item of previous) {
    if (item.datahora >= cutoff) byVehicle.set(item.ordem, item);
  }
  for (const item of incoming) {
    if (item.datahora < cutoff) continue;
    const current = byVehicle.get(item.ordem);
    // Empate fica com a resposta nova, que traz linha e cadastro atuais.
    if (!current || item.datahora >= current.datahora) byVehicle.set(item.ordem, item);
  }
  return [...byVehicle.values()];
}

export function expirePositions(items, now) {
  const cutoff = now - MAX_AGE_MS;
  return items.every(item => item.datahora >= cutoff)
    ? items
    : items.filter(item => item.datahora >= cutoff);
}
