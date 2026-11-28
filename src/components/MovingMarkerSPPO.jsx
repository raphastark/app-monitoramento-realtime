/* eslint-disable react/prop-types */
import { useEffect, useState } from 'react';
import { Popup, Tooltip } from 'react-leaflet';
import { LeafletTrackingMarker } from 'react-leaflet-tracking-marker';
import L from 'leaflet';
import { lineDescription, lineStyle, pillHtml, pillWidth } from './lines';

const timeFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium',
});

// Um ícone por aparência: reaproveitar evita recriar o DOM do marcador a cada consulta.
const icons = new Map();
function pillIcon(style) {
  const html = pillHtml(style);
  let icon = icons.get(html);
  if (!icon) {
    const width = pillWidth(style.label);
    icon = L.divIcon({
      className: 'nv-pilula-icone', html,
      iconSize: [width, 16], iconAnchor: [width / 2, 8],
      popupAnchor: [0, -8], tooltipAnchor: [0, -8],
    });
    icons.set(html, icon);
  }
  return icon;
}

export default function BusMarkerSPPO({ id, data }) {
  const { latitude, longitude } = data;
  const [previousPosition, setPreviousPosition] = useState([latitude, longitude]);
  useEffect(() => {
    setPreviousPosition([latitude, longitude]);
  }, [latitude, longitude]);
  const style = lineStyle(data.linha);
  return (
    <LeafletTrackingMarker
      icon={pillIcon(style)}
      position={[latitude, longitude]}
      previousPosition={previousPosition}
      duration={1}
      rotationAngle={0}
      key={id}
    >
      <Tooltip direction="top">{data.ordem} · {lineDescription(style)}</Tooltip>
      <Popup maxHeight={300} autoPanPaddingTopLeft={[20, 140]} autoPanPaddingBottomRight={[20, 130]}>
        <p>Veículo: <strong>{data.ordem}</strong></p>
        <p>Linha: <strong>{data.linha || 'Não informada'}</strong></p>
        <p>Velocidade: <strong>{data.velocidade === null ? 'Não informada' : `${data.velocidade} km/h`}</strong></p>
        <p>Horário do GPS (Brasília): <strong>{timeFormat.format(data.datahora)}</strong></p>
        {data.cadastro ? (
          <>
            <p>Chassi: <strong>{data.cadastro.nome_chassi || 'Não informado'}</strong></p>
            <p>Ano de fabricação: <strong>{data.cadastro.ano_fabricacao || 'Não informado'}</strong></p>
            <p>Carroceria: <strong>{data.cadastro.carroceria || 'Não informada'}</strong></p>
            <p>Tipo de veículo: <strong>{data.cadastro.tipo_veiculo || 'Não informado'}</strong></p>
            {data.cadastro.padrao_emissao && <p>Emissões: <strong>{data.cadastro.padrao_emissao}</strong></p>}
            <p>Cadastro de {data.cadastro.data_referencia.split('-').reverse().join('/')}</p>
          </>
        ) : <p>Cadastro do veículo indisponível.</p>}
      </Popup>
    </LeafletTrackingMarker>
  );
}
