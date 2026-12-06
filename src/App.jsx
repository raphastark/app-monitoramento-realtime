import { MapContainer, TileLayer, LayerGroup, AttributionControl, ZoomControl, useMap } from "react-leaflet"
import { useContext, useLayoutEffect, useState } from "react"
import './App.css'
import { MovingMarkerContext } from "./hooks/getMovingMarkers"
import BusMarkerSPPO from "./components/MovingMarkerSPPO"
import Itinerario from "./components/Itinerario"
import Painel from "./components/table"
import Cabecalho from "./components/header"
import { AREA_DAS_LINHAS, margensDoEnquadramento } from "./components/mapView"

// Reenquadra a área das linhas uma vez, já descontando cabeçalho e painel, que ficam por cima do mapa.
// Roda antes de as camadas entrarem no mapa, então nenhum ladrilho do primeiro enquadramento é baixado.
// O zoom em quartos de nível (zoomSnap) deixa a área caber justa em qualquer tela; com níveis
// inteiros o celular abriria um nível inteiro mais longe.
function EnquadramentoInicial() {
  const map = useMap()
  useLayoutEffect(() => {
    const margens = margensDoEnquadramento(
      map.getContainer().getBoundingClientRect(),
      document.querySelector('.painel-cabecalho')?.getBoundingClientRect(),
      document.getElementById('painel-lateral')?.getBoundingClientRect(),
    )
    map.fitBounds(AREA_DAS_LINHAS, { ...margens, animate: false })
  }, [map])
  return null
}

function App() {
  const { visibleSPPO, itinerarioVisivel } = useContext(MovingMarkerContext)
  const [painelAberto, setPainelAberto] = useState(false);

  return (
    <>
      <MapContainer
        className="painel-mapa"
        bounds={AREA_DAS_LINHAS}
        zoomSnap={0.25}
        zoomControl={false}
        attributionControl={false}
      >
        <EnquadramentoInicial />
        <ZoomControl position="bottomleft" />
        <AttributionControl position="bottomright" />
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {itinerarioVisivel && <Itinerario linha={itinerarioVisivel.linha} modo={itinerarioVisivel.modo} />}
        <LayerGroup>
          {visibleSPPO.map(e => (
            <BusMarkerSPPO key={e.ordem} id={e.ordem} data={e} />
          ))}
        </LayerGroup>
      </MapContainer>

      {/* Camada sobre o mapa: só cabeçalho e painel recebem cliques. */}
      <div className="painel-sobreposto">
        <Cabecalho>
          <button
            type="button"
            className="nv-btn painel-alternar"
            aria-expanded={painelAberto}
            aria-controls="painel-lateral"
            onClick={() => setPainelAberto(aberto => !aberto)}
          >
            {painelAberto ? 'Ver mapa' : 'Linhas'}
          </button>
        </Cabecalho>
        <Painel id="painel-lateral" aberto={painelAberto} />
      </div>
    </>
  )
}

export default App
