import { useContext} from "react"
import { MovingMarkerContext } from "../../hooks/getMovingMarkers"
import Select from 'react-select';

function Tables() {
    const {trackedSPPO, selectedLinhas, setSelectedLinhas} = useContext(MovingMarkerContext)

    function countLinhas(data) {
        const linhaCounts = Object.create(null);
        data.forEach(item => {
            const linha = item.linha;
            if (linhaCounts[linha]) {
                linhaCounts[linha] += 1;
            } else {
                linhaCounts[linha] = 1;
            }
        });
        return linhaCounts;
    }
    const linhaCounts = countLinhas(trackedSPPO);

    const options = Object.keys(linhaCounts).map(linha => ({
        value: linha,
        label: linha || 'Não informada',
    }));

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
                <tr>
                      <td>Veículos: {trackedSPPO.length}</td>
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
                    isMulti
                    isSearchable
                    placeholder="Ex.: 101"
                    className="select"
                />
         </div>
         </div>
          <table className=" border-separate border-spacing-1 ">
              <thead>
                  <tr>
                      <th>Linha</th>
                      <th>Contagem</th>
                  </tr>
              </thead>
              <tbody>
                  {selectedLinhas
                      && selectedLinhas.map(selectedLinha => (
                          <tr key={selectedLinha.value}>
                              <td>{selectedLinha.label}</td>
                              <td>{linhaCounts[selectedLinha.value] || 0}</td>
                          </tr>
                      ))
                     
                  }
              </tbody>
          </table>
    </div>
  )
}

export default Tables
