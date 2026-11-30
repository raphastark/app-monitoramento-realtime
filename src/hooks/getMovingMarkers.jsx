/* eslint-disable react/prop-types */
import { createContext, useContext, useMemo, useState } from 'react';
import { GPSContext } from './getGPS';
import { selectMapPositions } from './mapPositions.js';

export const MovingMarkerContext = createContext();

export function MovingMarkerProvider({ children }) {
  const { realtimeSPPO } = useContext(GPSContext);
  const [selectedLinhas, setSelectedLinhas] = useState(null);
  const trackedSPPO = useMemo(() => selectMapPositions(realtimeSPPO), [realtimeSPPO]);
  // Mesmo critério para os marcadores e para a contagem "No mapa".
  const visibleSPPO = useMemo(() => {
    if (!selectedLinhas?.length) return trackedSPPO;
    const linhas = new Set(selectedLinhas.map(selected => selected.value));
    return trackedSPPO.filter(item => linhas.has(item.linha));
  }, [trackedSPPO, selectedLinhas]);
  return (
    <MovingMarkerContext.Provider value={{ trackedSPPO, visibleSPPO, selectedLinhas, setSelectedLinhas }}>
      {children}
    </MovingMarkerContext.Provider>
  );
}
