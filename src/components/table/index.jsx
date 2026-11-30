/* eslint-disable react/prop-types */
import { useContext } from "react"
import { MovingMarkerContext } from "../../hooks/getMovingMarkers"
import { GPSContext } from "../../hooks/getGPS"
import Select from 'react-select';
import LinePill from "../LinePill";
import { lineStyle, sortLines } from "../lines";
import { headline, panelNotices } from "../panelStatus";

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

// react-select com os tokens do design system: campo neutro, foco no anel de foco, sem sombra.
const selectStyles = {
    control: (base, state) => ({
        ...base, minHeight: 40, borderRadius: 6, boxShadow: 'none',
        borderColor: 'var(--color-control-border)', background: 'var(--color-surface)',
        outline: state.isFocused ? '2px solid var(--color-focus)' : 'none', outlineOffset: 1,
        '&:hover': { borderColor: 'var(--color-muted)' },
    }),
    valueContainer: base => ({ ...base, gap: 4, padding: '4px 8px' }),
    placeholder: base => ({ ...base, color: 'var(--color-muted)' }),
    multiValue: base => ({ ...base, margin: 0, alignItems: 'center', borderRadius: 999, background: 'var(--color-selected)' }),
    multiValueLabel: base => ({ ...base, padding: '2px 2px 2px 4px' }),
    multiValueRemove: base => ({
        ...base, borderRadius: 999, color: 'var(--color-text-2)',
        ':hover': { background: 'var(--color-control-border)', color: 'var(--color-text)' },
    }),
    indicatorSeparator: base => ({ ...base, background: 'var(--color-border)' }),
    dropdownIndicator: base => ({ ...base, color: 'var(--color-muted)' }),
    clearIndicator: base => ({ ...base, color: 'var(--color-muted)' }),
    menu: base => ({ ...base, borderRadius: 6, boxShadow: 'none', border: '1px solid var(--color-border)' }),
    menuPortal: base => ({ ...base, zIndex: 2000 }),
    option: (base, state) => ({
        ...base, color: 'var(--color-text)', fontSize: 14,
        background: state.isFocused ? 'var(--color-selected)' : 'var(--color-surface)',
    }),
    noOptionsMessage: base => ({ ...base, color: 'var(--color-muted)' }),
};

function Painel({ id, aberto }) {
    const {trackedSPPO, visibleSPPO, selectedLinhas, setSelectedLinhas} = useContext(MovingMarkerContext)
    const { fleetTotal, status, realtimeSPPO } = useContext(GPSContext)

    const linhaCounts = countLinhas(trackedSPPO);
    const linhas = sortLines(linhaCounts);
    const maior = Math.max(1, ...Object.values(linhaCounts));

    const options = linhas.map(linha => ({
        value: linha,
        label: linha || 'Não informada',
    }));
    const legenda = selectedLinhas?.length ? selectedLinhas.map(selected => selected.value) : linhas;
    const avisos = panelNotices({ status, positions: realtimeSPPO.length, tracked: trackedSPPO.length });
    const manchete = headline({
        visible: visibleSPPO.length, tracked: trackedSPPO.length, fleetTotal, selectedCount: selectedLinhas?.length ?? 0,
    });

    return (
        <aside id={id} className={`painel-lateral${aberto ? ' is-aberto' : ''}`} aria-label="Ônibus e linhas no mapa">
            {avisos.map(aviso => (
                <div className="nv-aviso" key={aviso.title}>
                    <span className={`nv-ponto nv-ponto--${aviso.tone}`} />
                    <span><strong>{aviso.title}</strong> {aviso.text}</span>
                </div>
            ))}

            <section className="nv-card nv-card--compacto">
                <h2 className="nv-kpi__rotulo">No mapa agora</h2>
                <div className="nv-manchete painel-manchete">
                    <span className="nv-manchete__numero">{manchete.value}</span>
                    <span className="nv-manchete__apoio">
                        {manchete.of && <strong>{manchete.of}</strong>} {manchete.rest}<br />{manchete.note}
                    </span>
                </div>
            </section>

            <section className="nv-card nv-card--compacto">
                <div className="nv-card__topo">
                    <h2 className="nv-card__titulo">Linhas</h2>
                    <span className="nv-card__meta">{linhas.length} no mapa</span>
                </div>
                <div className="nv-campo">
                    <label htmlFor="linhas-novacap">Filtrar linhas</label>
                    <Select
                        inputId="linhas-novacap"
                        value={selectedLinhas}
                        onChange={setSelectedLinhas}
                        options={options}
                        formatOptionLabel={OptionLabel}
                        styles={selectStyles}
                        menuPortalTarget={document.body}
                        isMulti
                        isSearchable
                        placeholder="Ex.: 371"
                        noOptionsMessage={() => 'Nenhuma linha no mapa'}
                    />
                </div>
                {legenda.length > 0 ? (
                    <div className="nv-distribuicao painel-linhas">
                        {legenda.map(linha => {
                            const estilo = lineStyle(linha);
                            const total = linhaCounts[linha] || 0;
                            return [
                                <OptionLabel key={`${linha}-nome`} value={linha} />,
                                <span key={`${linha}-barra`} className="nv-distribuicao__trilho" aria-hidden="true">
                                    <i style={{ width: `${(total / maior) * 100}%`, background: estilo.color ?? 'var(--color-muted)' }} />
                                </span>,
                                <span key={`${linha}-total`} className="painel-linhas__total">{total}</span>,
                            ];
                        })}
                    </div>
                ) : (
                    <p className="painel-vazio">—</p>
                )}
            </section>
        </aside>
    )
}

export default Painel
