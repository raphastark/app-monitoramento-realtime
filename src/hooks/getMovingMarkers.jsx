/* eslint-disable react/prop-types */
import { createContext, useContext, useMemo, useState } from 'react';
import { GPSContext } from './getGPS';
import * as turf from '@turf/turf';
import { wktRio } from '../components/polygon/holes.js';
import wellknown from 'wellknown';

export const MovingMarkerContext = createContext();
const rio = { type: 'Feature', geometry: wellknown.parse(wktRio) };

export function MovingMarkerProvider({ children }) {
  const { realtimeSPPO } = useContext(GPSContext);
  const [selectedLinhas, setSelectedLinhas] = useState(null);
  const trackedSPPO = useMemo(() => realtimeSPPO.filter(item => {
    const { latitude, longitude } = item;
    return Number.isFinite(latitude) && Number.isFinite(longitude)
      && latitude >= -23.13 && latitude <= -22.59
      && longitude >= -43.87 && longitude <= -43.0
      && turf.booleanPointInPolygon(turf.point([longitude, latitude]), rio);
  }), [realtimeSPPO]);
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
