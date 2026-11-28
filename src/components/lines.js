// Cor fixa por linha-base: a cor acompanha a linha, nunca a contagem ou a ordem.
// Paleta escolhida dentro do design system Novacap: sem o laranja da marca e sem
// as cores de status (ok, atenção, crítico, sem dados); texto branco a 4,5:1 ou mais.
// A identidade vem do número escrito na pílula; a cor só agrupa.
export const LINE_COLORS = {
  371: '#1c5cab', // azul
  917: '#157a82', // petróleo (color-pilot-2 do design system)
  624: '#b8416f', // magenta
  607: '#6d28d9', // violeta
  265: '#73456e', // ameixa (color-pilot-1 do design system)
  650: '#a21caf', // fúcsia
};
// Linha nova ainda sem cor própria: neutra, com o número escrito, até entrar na tabela acima.
export const OTHER_LINE_COLOR = '#475569';

const VARIANT = /^S[A-Z]{1,2}(\d{2,4}[A-Z]?)$/;
const MAX_LABEL = 8;

export function lineStyle(linha) {
  const label = typeof linha === 'string' ? linha.trim().toUpperCase().slice(0, MAX_LABEL) : '';
  if (!label) return { kind: 'unknown', label: '—', base: null, color: null };
  if (label === 'GARAGEM') return { kind: 'garage', label: 'GAR', base: null, color: null };
  const variant = label.match(VARIANT);
  const base = variant ? variant[1] : label;
  const color = LINE_COLORS[base] ?? OTHER_LINE_COLOR;
  if (variant) return { kind: 'variant', label, base, color };
  return { kind: LINE_COLORS[base] ? 'base' : 'other', label, base, color };
}

export function lineDescription(style) {
  if (style.kind === 'garage') return 'Garagem';
  if (style.kind === 'unknown') return 'Linha não informada';
  return `Linha ${style.label}`;
}

export function pillWidth(label) {
  return Math.max(22, 10 + 6 * label.length);
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = text => text.replace(/[&<>"']/g, char => HTML_ESCAPES[char]);

// HTML do ícone do Leaflet. O serviço vem da API externa: sempre escapado.
export function pillHtml(style) {
  const color = style.color ?? 'transparent';
  return `<span class="nv-pilula nv-pilula--${style.kind}" style="--cor-linha:${color}">${escapeHtml(style.label)}</span>`;
}

// Mais veículos primeiro; garagem e linha não informada sempre por último.
export function sortLines(counts) {
  const last = linha => ['garage', 'unknown'].includes(lineStyle(linha).kind);
  return Object.keys(counts).sort((a, b) => last(a) - last(b)
    || counts[b] - counts[a]
    || a.localeCompare(b, 'pt-BR', { numeric: true }));
}
