/* eslint-disable react/prop-types */
import { useEffect, useState } from 'react';
import { Popup } from 'react-leaflet';
import { LeafletTrackingMarker } from 'react-leaflet-tracking-marker';
import L from 'leaflet';
import marker from '../assets/markerSPPO.svg';

const icon = new L.Icon({ iconUrl: marker, iconSize: [14, 14] });
const timeFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium',
});

export default function BusMarkerSPPO({ id, data }) {
  const { latitude, longitude } = data;
  const [previousPosition, setPreviousPosition] = useState([latitude, longitude]);
  useEffect(() => {
    setPreviousPosition([latitude, longitude]);
  }, [latitude, longitude]);
  return (
    <LeafletTrackingMarker
      icon={icon}
      position={[latitude, longitude]}
      previousPosition={previousPosition}
      duration={1}
      rotationAngle={0}
      key={id}
    >
      <Popup>
        <p>Veículo: <strong>{data.ordem}</strong></p>
        <p>Linha: <strong>{data.linha || 'Não informada'}</strong></p>
        <p>Velocidade: <strong>{data.velocidade === null ? 'Não informada' : `${data.velocidade} km/h`}</strong></p>
        <p>Horário do GPS (Brasília): <strong>{timeFormat.format(data.datahora)}</strong></p>
      </Popup>
    </LeafletTrackingMarker>
  );
}
