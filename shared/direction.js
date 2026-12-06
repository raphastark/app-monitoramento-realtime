// Sentido (ida/volta) estimado pelo trajeto recente do veículo sobre os itinerários do GTFS.
// A API da Conecta não informa sentido: os campos sentido/direcao vêm nulos e shape_id vazio.
// Por isso o sentido é inferido, e sem evidência suficiente fica desconhecido (null).

// Distância máxima entre o GPS e o traçado para considerar o veículo sobre ele.
export const PERTO_M = 60;
// Deslocamento mínimo ao longo do traçado para dizer em que sentido o veículo anda.
export const AVANCO_MINIMO_M = 80;
// Sem deslocamento, o sentido só vale se o outro traçado estiver claramente longe.
export const LONGE_M = 200;

const RAIO_TERRA = 6371008.8;
const rad = graus => graus * Math.PI / 180;

// Projeção local equirretangular: suficiente na escala de uma cidade.
function projetor(lat0) {
  const kx = rad(1) * RAIO_TERRA * Math.cos(rad(lat0));
  const ky = rad(1) * RAIO_TERRA;
  return ([lat, lon]) => [lon * kx, lat * ky];
}

// Prepara um traçado [[lat, lon], ...] para projeções repetidas.
export function prepararTracado(pontos) {
  const xy = projetor(pontos[0][0]);
  const p = pontos.map(xy);
  const acumulado = [0];
  for (let i = 1; i < p.length; i++) {
    acumulado.push(acumulado[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  }
  return { xy, p, acumulado };
}

// Ponto mais próximo do traçado: distância até ele, posição ao longo (m) e rumo do trecho (graus, 0 = norte).
export function projetar(tracado, latLon) {
  const [x, y] = tracado.xy(latLon);
  const { p, acumulado } = tracado;
  let melhor = { distancia: Infinity, ao_longo: 0, rumo: 0 };
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1];
    const dx = p[i][0] - ax;
    const dy = p[i][1] - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    const distancia = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (distancia < melhor.distancia) {
      const rumo = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
      melhor = { distancia, ao_longo: acumulado[i - 1] + t * Math.sqrt(len2), rumo };
    }
  }
  return melhor;
}

// Deslocamento menor que isto ao longo do traçado é ruído de GPS, não muda de sentido.
export const RUIDO_M = 30;

// Avanço ao longo do traçado no movimento mais recente e ininterrupto.
// Percorre o trajeto do ponto atual para trás, medindo quanto o veículo andou de cada
// ponto até agora. O sentido do trecho recente se firma quando esse deslocamento passa
// de RUIDO_M. Recuar mais de RUIDO_M em relação ao ponto mais distante já alcançado
// nesse sentido é a inversão (retorno no ponto final) e encerra a conta. Medir contra o
// extremo, e não passo a passo, faz paradas (passo zero) e tremidos curtos não apagarem
// um recuo lento. Também encerra num ponto longe do traçado ou num salto maior que o
// deslocamento real (o traçado passa duas vezes perto do mesmo lugar).
function avanco(tracado, trajeto) {
  const projecoes = trajeto.map(ponto => ({ ponto, proj: projetar(tracado, ponto) }));
  let ate = 0; // deslocamento do ponto examinado até a posição atual, ao longo do traçado
  let sinal = 0;
  let extremo = 0; // maior deslocamento no sentido recente
  for (let i = projecoes.length - 1; i > 0; i--) {
    const atual = projecoes[i];
    const anterior = projecoes[i - 1];
    if (atual.proj.distancia > PERTO_M || anterior.proj.distancia > PERTO_M) break;
    const passo = atual.proj.ao_longo - anterior.proj.ao_longo;
    const [x0, y0] = tracado.xy(anterior.ponto);
    const [x1, y1] = tracado.xy(atual.ponto);
    if (Math.abs(passo) > 2 * Math.hypot(x1 - x0, y1 - y0) + 50) break;
    ate += passo;
    if (!sinal) {
      if (Math.abs(ate) >= RUIDO_M) { sinal = Math.sign(ate); extremo = Math.abs(ate); }
      continue;
    }
    if (sinal * ate <= extremo - RUIDO_M) break;
    extremo = Math.max(extremo, sinal * ate);
  }
  return sinal ? sinal * extremo : ate;
}

// trajeto: [[lat, lon], ...] em ordem de hora do GPS, o último é a posição atual.
// sentidos: [{ direcao, destino, tracado }] (tracado vindo de prepararTracado).
// Retorna { direcao, destino, rumo } ou null quando não dá para afirmar.
export function inferirSentido(trajeto, sentidos) {
  if (!trajeto.length || !sentidos.length) return null;
  const atual = trajeto[trajeto.length - 1];
  const candidatos = sentidos.map(sentido => ({
    sentido,
    agora: projetar(sentido.tracado, atual),
    avanco: avanco(sentido.tracado, trajeto),
  }));
  const perto = candidatos.filter(c => c.agora.distancia <= PERTO_M);
  if (!perto.length) return null;

  // Anda para a frente num traçado e não no outro.
  const andando = perto.filter(c => c.avanco >= AVANCO_MINIMO_M);
  let escolhido = null;
  if (andando.length === 1) escolhido = andando[0];
  else if (andando.length > 1) {
    const [primeiro, segundo] = andando.sort((a, b) => b.avanco - a.avanco);
    if (primeiro.avanco >= 2 * segundo.avanco) escolhido = primeiro;
  } else if (perto.length === 1) {
    // Parado ou com poucos pontos: só sobre um traçado e longe do outro.
    const outros = candidatos.filter(c => c !== perto[0]);
    const recuando = perto[0].avanco <= -AVANCO_MINIMO_M;
    if (!recuando && outros.every(c => c.agora.distancia >= LONGE_M)) escolhido = perto[0];
  }
  if (!escolhido) return null;
  return {
    direcao: escolhido.sentido.direcao,
    destino: escolhido.sentido.destino,
    rumo: Math.round(escolhido.agora.rumo),
  };
}

// Junta o sentido informado pela fornecedora (direcao 0/1, ou null) com a estimativa pelo
// traçado. O informado chega minutos atrasado e erra logo depois do retorno no ponto final;
// a estimativa erra no terminal, presa à viagem que acabou. Por isso, quando os dois existem
// e discordam, o sentido fica desconhecido. Com só um deles, vale o que houver.
// sentidos: os mesmos de inferirSentido; posicao: [lat, lon] atual, para o rumo da seta.
export function combinarSentido(estimado, informado, sentidos, posicao) {
  if (informado !== 0 && informado !== 1) return estimado;
  if (estimado) return estimado.direcao === informado ? estimado : null;
  const sentido = sentidos.find(s => s.direcao === informado);
  const proj = sentido && posicao ? projetar(sentido.tracado, posicao) : null;
  return {
    direcao: informado,
    destino: sentido?.destino ?? null,
    // Sem estar sobre o traçado, não há como apontar a seta.
    rumo: proj && proj.distancia <= PERTO_M ? Math.round(proj.rumo) : null,
  };
}

export function rotuloSentido(direcao) {
  if (direcao === 0) return 'Ida';
  if (direcao === 1) return 'Volta';
  return null;
}
