/* eslint-disable react/prop-types */
import { createContext, useEffect, useState } from 'react';
import { expirePositions, mergePositions } from './positions';

export const GPSContext = createContext();

export function GPSProvider({ children }) {
  const [realtimeSPPO, setRealtimeSPPO] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [status, setStatus] = useState('loading');
  const [fleetStatus, setFleetStatus] = useState(null);
  const [fleetTotal, setFleetTotal] = useState(null);
  const [fleetReferenceDate, setFleetReferenceDate] = useState(null);

  useEffect(() => {
    let stopped = false;
    let timer;
    let controller;
    async function update() {
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch('/api/sppo', { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error('GPS unavailable');
        const data = await response.json();
        if (!Array.isArray(data.veiculos) || !Number.isFinite(Date.parse(data.consultadoEm))) {
          throw new Error('Invalid GPS response');
        }
        if (!stopped) {
          setRealtimeSPPO(items => mergePositions(items, data.veiculos, Date.now()));
          setLastUpdated(data.consultadoEm);
          setFleetStatus(data.cadastroFrota?.status ?? 'not_configured');
          setFleetTotal(data.cadastroFrota?.totalVeiculos ?? null);
          setFleetReferenceDate(data.cadastroFrota?.dataReferencia ?? null);
          setStatus('success');
        }
      } catch {
        if (!stopped) setStatus('error');
      } finally {
        clearTimeout(timeout);
        if (!stopped) timer = setTimeout(update, 60000);
      }
    }
    update();
    // Uma posição antiga não pode continuar aparecendo como atual durante falhas.
    const expiryTimer = setInterval(() => {
      setRealtimeSPPO(items => expirePositions(items, Date.now()));
    }, 10000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(expiryTimer);
      controller?.abort();
    };
  }, []);
  return (
    <GPSContext.Provider value={{ realtimeSPPO, lastUpdated, status, fleetStatus, fleetTotal, fleetReferenceDate }}>
      {children}
    </GPSContext.Provider>
  );
}
