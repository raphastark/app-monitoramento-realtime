/* eslint-disable react/prop-types */
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { GPSContext } from './getGPS';
import { selectMapPositions } from './mapPositions.js';
import { MODO_PADRAO, activeLine, itineraryKey } from '../components/itinerary.js';

export const MovingMarkerContext = createContext();

export function MovingMarkerProvider({ children }) {
  const { realtimeSPPO } = useContext(GPSContext);
  const [selectedLinhas, setSelected] = useState(null);
  // Itinerário: uma linha por vez, escondido até o usuário escolher ida, volta ou ambos.
  const [itinerario, setItinerario] = useState({ linha: null, modo: MODO_PADRAO });
  const trackedSPPO = useMemo(() => selectMapPositions(realtimeSPPO), [realtimeSPPO]);
  // Mesmo critério para os marcadores e para a contagem "No mapa".
  const visibleSPPO = useMemo(() => {
    if (!selectedLinhas?.length) return trackedSPPO;
    const linhas = new Set(selectedLinhas.map(selected => selected.value));
    return trackedSPPO.filter(item => linhas.has(item.linha));
  }, [trackedSPPO, selectedLinhas]);

  // Tirar do filtro a linha do itinerário apaga o traçado; selecionar outra não o mostra sozinho.
  const setSelectedLinhas = useCallback(novas => {
    setSelected(novas);
    setItinerario(atual => {
      const antes = activeLine(selectedLinhas, atual.linha);
      const depois = activeLine(novas, atual.linha);
      return antes && depois && itineraryKey(antes) === itineraryKey(depois)
        ? atual
        : { linha: depois, modo: MODO_PADRAO };
    });
  }, [selectedLinhas]);

  const linhaItinerario = activeLine(selectedLinhas, itinerario.linha);
  const itinerarioVisivel = linhaItinerario && itinerario.modo !== MODO_PADRAO
    ? { linha: linhaItinerario, modo: itinerario.modo }
    : null;

  return (
    <MovingMarkerContext.Provider value={{
      trackedSPPO, visibleSPPO, selectedLinhas, setSelectedLinhas,
      itinerario: { linha: linhaItinerario, modo: linhaItinerario ? itinerario.modo : MODO_PADRAO },
      setItinerario, itinerarioVisivel,
    }}>
      {children}
    </MovingMarkerContext.Provider>
  );
}
