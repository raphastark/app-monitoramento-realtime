/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from 'react';
import { Marker, Pane, Polyline } from 'react-leaflet';
import L from 'leaflet';
import { arrowPoints, direcoesDoModo, itineraryKey, pathStyle } from './itinerary';

// Os traçados (~140 KB) só são baixados quando alguém pede para ver um itinerário.
let carregamento;
function carregarItinerarios() {
  carregamento ??= import('../../shared/itinerarios.js').then(modulo => modulo.ITINERARIOS);
  return carregamento;
}

const setas = new Map();
function setaIcon(cor, rumo) {
  const chave = `${cor}|${rumo}`;
  let icon = setas.get(chave);
  if (!icon) {
    icon = L.divIcon({
      className: 'itinerario-seta',
      // Disco na cor do sentido com divisa branca: aparece sobre o próprio traçado.
      html: `<svg viewBox="0 0 14 14" aria-hidden="true" style="transform:rotate(${rumo}deg)"><circle cx="7" cy="7" r="6.25" fill="${cor}" stroke="#fff" stroke-width="1.5"/><path d="M4.3 8.6 7 4.6 9.7 8.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
      iconSize: [14, 14], iconAnchor: [7, 7],
    });
    setas.set(chave, icon);
  }
  return icon;
}

export default function Itinerario({ linha, modo }) {
  const [itinerarios, setItinerarios] = useState(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let ativo = true;
    carregarItinerarios().then(
      dados => { if (ativo) setItinerarios(dados); },
      () => { carregamento = undefined; if (ativo) setFalhou(true); },
    );
    return () => { ativo = false; };
  }, []);

  const tracados = useMemo(() => {
    const itinerario = itinerarios?.[itineraryKey(linha)];
    if (!itinerario) return [];
    const direcoes = direcoesDoModo(modo);
    // Volta por cima: tracejada, deixa a ida aparecer onde os dois sentidos dividem a rua.
    return itinerario.sentidos
      .filter(sentido => direcoes.includes(sentido.direcao))
      .sort((a, b) => a.direcao - b.direcao)
      .map(sentido => ({
        ...sentido,
        estilo: pathStyle(linha, sentido.direcao),
        setas: arrowPoints(sentido.pontos),
      }));
  }, [itinerarios, linha, modo]);

  if (falhou) return null;
  return (
    <>
      <Pane name="itinerario" style={{ zIndex: 410 }}>
        {tracados.map(sentido => (
          <Polyline key={sentido.direcao} positions={sentido.pontos} pathOptions={{ ...sentido.estilo, interactive: false }} />
        ))}
      </Pane>
      {/* Setas acima dos traçados e abaixo das pílulas dos ônibus. */}
      <Pane name="itinerario-setas" style={{ zIndex: 450, pointerEvents: 'none' }}>
        {tracados.flatMap(sentido => sentido.setas.map((seta, i) => (
          <Marker
            key={`${sentido.direcao}-${i}`}
            position={seta.latLon}
            icon={setaIcon(sentido.estilo.color, seta.rumo)}
            interactive={false}
            keyboard={false}
          />
        )))}
      </Pane>
    </>
  );
}
