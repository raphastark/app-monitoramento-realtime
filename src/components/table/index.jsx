/* eslint-disable react/prop-types */
import { useContext } from "react"
import { MovingMarkerContext } from "../../hooks/getMovingMarkers"
import { GPSContext } from "../../hooks/getGPS"
import Select from 'react-select';
import LinePill from "../LinePill";
import { lineStyle, sortLines } from "../lines";

function countLinhas(data) {
    const linhaCounts = Object.create(null);
    data.forEach(item => {
        linhaCounts[item.linha] = (linhaCounts[item.linha] || 0) + 1;
    });
    return linhaCounts;
}

// Garagem e linha vazia ganham nome por extenso; nas demais a pílula já diz a linha.
function extra(linha) {
    const { kind } = lineStyle(linha);
    if (kind === 'garage') return 'Garagem';
    if (kind === 'unknown') return 'Não informada';
    return null;
}

function OptionLabel({ value }) {
    const text = extra(value);
    return <span className="linha-opcao"><LinePill linha={value} decorative={Boolean(text)} />{text}</span>;
}

function Tables() {
    const {trackedSPPO, visibleSPPO, selectedLinhas, setSelectedLinhas} = useContext(MovingMarkerContext)
    const { fleetTotal } = useContext(GPSContext)

    const linhaCounts = countLinhas(trackedSPPO);
    const linhas = sortLines(linhaCounts);

    const options = linhas.map(linha => ({
        value: linha,
        label: linha || 'Não informada',
    }));
    const legenda = selectedLinhas?.length ? selectedLinhas.map(selected => selected.value) : linhas;

    const handleChange = selectedOptions => {
        setSelectedLinhas(selectedOptions);
    };

  return (
    <div >
          <table className=" border-separate border-spacing-1 ">
            <thead>
                <tr>
                  <th>Novacap</th>
                </tr>
            </thead>
            <tbody>
                {fleetTotal !== null && <tr><td>Frota cadastrada: {fleetTotal}</td></tr>}
                <tr>
                      <td>
                          No mapa (GPS até 5 min): {visibleSPPO.length}
                          {visibleSPPO.length !== trackedSPPO.length && ` de ${trackedSPPO.length}`}
                      </td>
                </tr>
            </tbody>
        </table >
          <div className="my-10">
             <div className="my-10">
             <label htmlFor="linhas-novacap">Selecionar linha: </label>
                <Select
                    inputId="linhas-novacap"
                    value={selectedLinhas}
                    onChange={handleChange}
                    options={options}
                    formatOptionLabel={OptionLabel}
                    isMulti
                    isSearchable
                    placeholder="Ex.: 371"
                    className="select"
                />
         </div>
         </div>
          {legenda.length > 0 && (
          <table className="legenda-linhas border-separate border-spacing-1 ">
              <thead>
                  <tr>
                      <th>Linha</th>
                      <th>Contagem</th>
                  </tr>
              </thead>
              <tbody>
                  {legenda.map(linha => (
                      <tr key={linha}>
                          <td><OptionLabel value={linha} /></td>
                          <td className="nv-num">{linhaCounts[linha] || 0}</td>
                      </tr>
                  ))}
              </tbody>
          </table>
          )}
    </div>
  )
}

export default Tables
