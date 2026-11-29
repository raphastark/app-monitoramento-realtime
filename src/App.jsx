import { MapContainer, TileLayer, LayerGroup, AttributionControl, ZoomControl } from "react-leaflet"
import { useContext, useState } from "react"
import './App.css'
import { MovingMarkerContext } from "./hooks/getMovingMarkers"
import BusMarkerSPPO from "./components/MovingMarkerSPPO"
import Painel from "./components/table"
import Cabecalho from "./components/header"

function App() {
  const { visibleSPPO } = useContext(MovingMarkerContext)
  const [painelAberto, setPainelAberto] = useState(false);

  return (
    <>
      <MapContainer
        className="painel-mapa"
        center={[-22.935872, -43.455088]}
        zoom={12}
        zoomControl={false}
        attributionControl={false}
      >
        <ZoomControl position="bottomleft" />
        <AttributionControl position="bottomright" />
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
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
