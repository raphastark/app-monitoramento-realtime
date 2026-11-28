function vehicleKey(value) {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

function text(value) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 160) : null;
}

export function readFleetCatalog(raw) {
  const empty = status => ({ status, referenceDate: null, vehicles: new Map() });
  if (!raw?.trim()) return empty('not_configured');
  try {
    const catalog = JSON.parse(raw);
    if (catalog.version !== 1 || !Array.isArray(catalog.vehicles)
      || !/^\d{4}-\d{2}-\d{2}$/.test(catalog.referenceDate)
      || new Date(catalog.referenceDate).toISOString().slice(0, 10) !== catalog.referenceDate) {
      return empty('invalid');
    }
    const vehicles = new Map();
    for (const entry of catalog.vehicles) {
      const key = vehicleKey(entry?.id);
      // Não adivinhar identidade removendo B/C ou resolvendo duplicatas pela ordem.
      if (!key || vehicles.has(key)) return empty('invalid');
      const emission = catalog.emissionStandard === 'Euro VI' ? 'Euro VI' : null;
      const chassis = text(entry.nome_chassi);
      vehicles.set(key, {
        nome_chassi: emission && chassis ? chassis.replace(/\bEURO\s+V\b/gi, 'EURO VI') : chassis,
        ano_fabricacao: /^\d{4}$/.test(String(entry.ano_fabricacao)) ? String(entry.ano_fabricacao) : null,
        carroceria: text(entry.carroceria),
        tipo_veiculo: text(entry.tipo_veiculo),
        padrao_emissao: emission,
        data_referencia: catalog.referenceDate,
      });
    }
    return { status: 'ready', referenceDate: catalog.referenceDate, vehicles };
  } catch {
    return empty('invalid');
  }
}

export function enrichPositions(positions, catalog) {
  return positions.map(position => ({
    ...position,
    cadastro: catalog.vehicles.get(vehicleKey(position.ordem)) ?? null,
  }));
}
