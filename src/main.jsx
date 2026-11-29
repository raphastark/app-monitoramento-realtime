import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
// Ordem das folhas: reset, Leaflet, design system; App.css (importado pelo App) vem por último.
import './index.css'
import 'leaflet/dist/leaflet.css'
import './styles/novacap.css'
import App from './App.jsx'
import { GPSProvider } from './hooks/getGPS.jsx'
import { MovingMarkerProvider } from './hooks/getMovingMarkers.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <GPSProvider>
      <MovingMarkerProvider>
        <App />
        <Analytics />
      </MovingMarkerProvider>
    </GPSProvider>
  </React.StrictMode>,
)
