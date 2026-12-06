/* eslint-disable react/prop-types */
import { useEffect, useState } from 'react';
import { Popup, Tooltip } from 'react-leaflet';
import { LeafletTrackingMarker } from 'react-leaflet-tracking-marker';
import L from 'leaflet';
import LinePill from './LinePill';
import { arrowAngle, lineDescription, lineStyle, pillHtml, pillWidth } from './lines';
import { directionText } from './itinerary';
import { formatDateTime, formatRecency, formatReferenceDate } from './panelStatus';

// Um ícone por aparência: reaproveitar evita recriar o DOM do marcador a cada consulta.
const icons = new Map();
function pillIcon(style, rumo) {
  const html = pillHtml(style, rumo);
  let icon = icons.get(html);
  if (!icon) {
    const width = pillWidth(style.label, arrowAngle(rumo) !== null);
    icon = L.divIcon({
      className: 'nv-pilula-icone', html,
      iconSize: [width, 16], iconAnchor: [width / 2, 8],
      popupAnchor: [0, -8], tooltipAnchor: [0, -8],
    });
    icons.set(html, icon);
  }
  return icon;
}

// Cabeçalho e painel ficam sobre o mapa: o popup se desloca para fora deles.
// No celular o painel só aparece quando aberto, então basta a folga do cabeçalho.
function panPadding() {
  const wide = window.matchMedia('(min-width: 761px)').matches;
  return wide
    ? { topLeft: [16, 180], bottomRight: [376, 40] }
    : { topLeft: [12, 130], bottomRight: [12, 40] };
}

// Vazio é "—" em cor apagada, como no design system.
function Valor({ children }) {
  return children ? <dd>{children}</dd> : <dd className="apagado">—</dd>;
}

export default function BusMarkerSPPO({ id, data }) {
  const { latitude, longitude } = data;
  const [previousPosition, setPreviousPosition] = useState([latitude, longitude]);
  useEffect(() => {
    setPreviousPosition([latitude, longitude]);
  }, [latitude, longitude]);
  const style = lineStyle(data.linha);
  const cadastro = data.cadastro;
  const sentido = directionText(data.sentido);
  const padding = panPadding();
  return (
    <LeafletTrackingMarker
      icon={pillIcon(style, data.sentido?.rumo ?? null)}
      position={[latitude, longitude]}
      previousPosition={previousPosition}
      duration={1}
      rotationAngle={0}
      key={id}
    >
      <Tooltip direction="top">{data.ordem} · {lineDescription(style)}{sentido && ` · ${sentido}`}</Tooltip>
      <Popup maxHeight={320} autoPanPaddingTopLeft={padding.topLeft} autoPanPaddingBottomRight={padding.bottomRight}>
        <div className="veiculo">
          <div className="veiculo__topo">
            <LinePill linha={data.linha} decorative />
            <span className="veiculo__id nv-mono">{data.ordem}</span>
          </div>
          <dl className="veiculo__dados">
            <dt>Linha</dt>
            <Valor>{data.linha}</Valor>
            <dt>Sentido</dt>
            <Valor>{sentido}</Valor>
            <dt>Velocidade</dt>
            <Valor>{data.velocidade === null ? null : `${data.velocidade} km/h`}</Valor>
            <dt>GPS</dt>
            <dd><span className="nv-mono">{formatDateTime(data.datahora)}</span> · {formatRecency(data.datahora, Date.now())}</dd>
            {cadastro && (
              <>
                <dt>Chassi</dt>
                <Valor>{cadastro.nome_chassi}</Valor>
                <dt>Ano</dt>
                <Valor>{cadastro.ano_fabricacao}</Valor>
                <dt>Carroceria</dt>
                <Valor>{cadastro.carroceria}</Valor>
                <dt>Tipo</dt>
                <Valor>{cadastro.tipo_veiculo}</Valor>
                <dt>Emissões</dt>
                <Valor>{cadastro.padrao_emissao}</Valor>
              </>
            )}
          </dl>
          <p className="veiculo__rodape">
            {cadastro
              ? <>Cadastro de <span className="nv-mono">{formatReferenceDate(cadastro.data_referencia)}</span></>
              : 'Cadastro do veículo indisponível.'}
          </p>
        </div>
      </Popup>
    </LeafletTrackingMarker>
  );
}
