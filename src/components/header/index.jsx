/* eslint-disable react/prop-types */
import { useContext } from 'react';
import { GPSContext } from '../../hooks/getGPS';
import boneco from '../../assets/novacap/boneco-branco.png';
import letras from '../../assets/novacap/letras-branco.png';
import { fleetSeal, gpsSeal } from '../panelStatus';

function Selo({ tone, line1, line2 }) {
  return (
    <div className="nv-selo">
      <span className={`nv-ponto nv-ponto--${tone}`} />
      <div>
        <span className="nv-selo__linha1">{line1}</span>
        <span className="nv-selo__linha2">{line2}</span>
      </div>
    </div>
  );
}

// Cabeçalho comum dos painéis Novacap: marca, título e selos das fontes de dados.
export default function Cabecalho({ children }) {
  const gps = useContext(GPSContext);
  return (
    <header className="nv-cabecalho painel-cabecalho">
      <span className="nv-marca">
        <img className="nv-marca__boneco" src={boneco} alt="" />
        <img className="nv-marca__letras" src={letras} alt="Novacap" />
      </span>
      <span className="nv-cabecalho__divisor" />
      <div className="nv-cabecalho__texto">
        <h1 className="nv-cabecalho__titulo">Últimas posições</h1>
        <span className="nv-cabecalho__subtitulo">GPS de até 5 min · consulta automática a cada minuto</span>
      </div>
      {children}
      <div className="nv-cabecalho__selos" role="status" aria-live="polite">
        <Selo {...gpsSeal(gps)} />
        <Selo {...fleetSeal(gps)} />
      </div>
    </header>
  );
}
