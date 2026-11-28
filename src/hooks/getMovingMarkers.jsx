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
  return (
    <MovingMarkerContext.Provider value={{ trackedSPPO, selectedLinhas, setSelectedLinhas }}>
      {children}
    </MovingMarkerContext.Provider>
  );
}
