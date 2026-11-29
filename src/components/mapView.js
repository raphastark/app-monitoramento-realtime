// Enquadramento inicial do mapa: abre na área atendida pelas linhas da Novacap
// (Zona Norte e Centro), não no município inteiro.

// Retângulo [sul, oeste] → [norte, leste] que cobre as linhas:
// oeste no ponto final da 917 em Padre Miguel (-43.4464), leste na Avenida Passos,
// ponto mais a leste da 371, que tem ponto final na Praça da República (-43.1825),
// norte em Anchieta (624) e sul no Andaraí (607). Refazer se o itinerário mudar.
// A folga a leste e a oeste é curta de propósito (~500 m): com ela, uma tela larga
// (2560×1600 a 125%) abre no zoom 13 ao lado do painel.
export const AREA_DAS_LINHAS = [
  [-22.94, -43.451],
  [-22.82, -43.177],
];

// Folga entre a área e as bordas visíveis do mapa (e o que fica por cima dele).
export const FOLGA = 16;
// Embaixo fica a atribuição do mapa.
export const FOLGA_BASE = 36;
// Abaixo disso a sobreposição toma o mapa quase todo; enquadra como se ela não existisse.
export const MINIMO_LIVRE = 160;

// Margens para o fitBounds do Leaflet, descontando o cabeçalho (em cima) e o
// painel lateral (à direita, quando visível). Recebe retângulos de getBoundingClientRect.
export function margensDoEnquadramento(mapa, cabecalho, painel) {
  let topo = cabecalho ? Math.max(0, cabecalho.bottom - mapa.top) : 0;
  let direita = painel && painel.width > 0 ? Math.max(0, mapa.right - painel.left) : 0;

  if (mapa.width - direita - 2 * FOLGA < MINIMO_LIVRE) direita = 0;
  if (mapa.height - topo - FOLGA - FOLGA_BASE < MINIMO_LIVRE) topo = 0;

  return {
    paddingTopLeft: [FOLGA, topo + FOLGA],
    paddingBottomRight: [direita + FOLGA, FOLGA_BASE],
  };
}
