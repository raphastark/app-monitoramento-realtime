import { useContext } from 'react';
import { GPSContext } from '../../hooks/getGPS';
import logo from '../../assets/logo.png';

const timeFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium',
});

function Logos() {
  const { lastUpdated, status, realtimeSPPO, fleetStatus } = useContext(GPSContext);
  const message = status === 'loading' ? 'Carregando posições…'
    : status === 'error' ? 'Falha na atualização. Tentaremos novamente em um minuto.'
    : realtimeSPPO.length === 0 ? 'Nenhuma posição válida nos últimos 5 minutos.'
    : 'Consulta automática a cada minuto.';
  const info = (
    <>
      <h2>Painel de Últimas Posições — Novacap</h2>
      <p role="status">{message}</p>
      {lastUpdated && <p>Última consulta bem-sucedida (Brasília): {timeFormat.format(new Date(lastUpdated))}</p>}
      {fleetStatus && fleetStatus !== 'ready' && <p>Dados cadastrais da frota indisponíveis.</p>}
    </>
  );
  return (
    <>
      <div className="logos">
        <div><img className="max-w-[100px] md:max-w-[150px]" src={logo} alt="Logo do painel" /></div>
        <div className="info hidden sm:block">{info}</div>
      </div>
      <div className="absolute info block z-[10000] sm:hidden w-full bottom-0">{info}</div>
    </>
  );
}

export default Logos;
