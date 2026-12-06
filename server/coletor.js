// Sentido (ida/volta) que a Conecta publica no gateway público da SMTR, lido do coletor-frota,
// o projeto da Novacap que guarda a posição mais nova de cada carro da frota (contrato
// fleet-latest-v1). A API privada da Conecta deixa o sentido vazio; o gateway o traz, mas
// chega ao coletor 2 a 3 minutos depois. Por isso ele não vale sozinho: ver combinarSentido.
const ENDPOINT = 'https://coletor.viacaonovacap.com.br/api/fleet';
const CONTRATO = 'fleet-latest-v1';
// Um sentido mais velho que isto já não diz para onde o carro vai agora.
export const COLETOR_IDADE_MAX_MS = 6 * 60 * 1000;
// O coletor atualiza uma vez por minuto: entre consultas, a mesma leitura serve todos os acessos.
const CACHE_MS = 30 * 1000;

// Número de ordem (cinco dígitos) a partir do id da Conecta ou do coletor, com ou sem prefixo.
export function numeroDoVeiculo(id) {
  const m = typeof id === 'string' ? id.trim().match(/^[A-Z]?(\d{5})$/i) : null;
  return m ? m[1] : null;
}

// Resposta do coletor → Map numero → { linha, sentido: 'ida' | 'volta', time }, a mais nova por carro.
// Sentido ausente, "circular" ou malformado fica de fora.
export function lerRespostaColetor(dados) {
  const porNumero = new Map();
  if (!dados || dados.schema !== CONTRATO) return porNumero;
  const posicoes = dados.providers?.conecta?.positions;
  if (!Array.isArray(posicoes)) return porNumero;
  for (const p of posicoes) {
    const numero = numeroDoVeiculo(p?.numero) ?? numeroDoVeiculo(p?.id_veiculo);
    const sentido = typeof p?.sentido === 'string' ? p.sentido.trim().toLowerCase() : '';
    const time = typeof p?.datetime === 'string' ? Date.parse(p.datetime) : NaN;
    if (!numero || (sentido !== 'ida' && sentido !== 'volta') || !Number.isFinite(time)) continue;
    if (typeof p.servico !== 'string' || !p.servico.trim()) continue;
    if (porNumero.get(numero)?.time >= time) continue;
    porNumero.set(numero, { linha: p.servico.trim(), sentido, time });
  }
  return porNumero;
}

let cache = null;

// Nunca rejeita: sem chave, com o coletor fora do ar ou com resposta inválida, devolve um
// Map vazio e o sentido fica só com a estimativa. A chave vai apenas no cabeçalho e nenhum
// erro do coletor é repassado.
export async function lerSentidosColetor({ secret, signal, now = Date.now(), fetchImpl = fetch }) {
  if (!secret) return new Map();
  if (cache && now - cache.em < CACHE_MS) return cache.leitura;
  const leitura = (async () => {
    try {
      const response = await fetchImpl(ENDPOINT, {
        headers: { Authorization: `Bearer ${secret}`, Accept: 'application/json' },
        signal, redirect: 'error', cache: 'no-store',
      });
      if (!response.ok) {
        await response.body?.cancel();
        return new Map();
      }
      return lerRespostaColetor(await response.json());
    } catch {
      return new Map();
    }
  })();
  cache = { em: now, leitura };
  return leitura;
}

// Só para testes.
export function limparCacheColetor() {
  cache = null;
}
