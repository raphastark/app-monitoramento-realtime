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

// A seta de sentido ocupa 11 px a mais na pílula.
export const ARROW_WIDTH = 11;
export function pillWidth(label, withArrow = false) {
  return Math.max(22, 10 + 6 * label.length) + (withArrow ? ARROW_WIDTH : 0);
}

// Rumo (graus, 0 = norte) arredondado a 15°: poucos ícones distintos para reaproveitar.
export function arrowAngle(rumo) {
  return Number.isFinite(rumo) ? (Math.round(rumo / 15) * 15) % 360 : null;
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = text => text.replace(/[&<>"']/g, char => HTML_ESCAPES[char]);

// HTML do ícone do Leaflet. O serviço vem da API externa: sempre escapado.
// Com sentido identificado, uma seta aponta para onde o ônibus segue no itinerário.
export function pillHtml(style, rumo = null) {
  const color = style.color ?? 'transparent';
  const angle = arrowAngle(rumo);
  const arrow = angle === null ? ''
    : `<svg class="nv-pilula__seta" viewBox="0 0 10 10" aria-hidden="true" style="transform:rotate(${angle}deg)"><path d="M5 0.5 9 9.5 5 7.2 1 9.5Z"/></svg>`;
  return `<span class="nv-pilula nv-pilula--${style.kind}" style="--cor-linha:${color}">${escapeHtml(style.label)}${arrow}</span>`;
}

// Mais veículos primeiro; garagem e linha não informada sempre por último.
export function sortLines(counts) {
  const last = linha => ['garage', 'unknown'].includes(lineStyle(linha).kind);
  return Object.keys(counts).sort((a, b) => last(a) - last(b)
    || counts[b] - counts[a]
    || a.localeCompare(b, 'pt-BR', { numeric: true }));
}
