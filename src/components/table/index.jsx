/* eslint-disable react/prop-types */
import { useContext } from "react"
import { MovingMarkerContext } from "../../hooks/getMovingMarkers"
import { GPSContext } from "../../hooks/getGPS"
import Select from 'react-select';
import LinePill from "../LinePill";
import { lineStyle, sortLines } from "../lines";
import { formatReferenceDate, headline, panelNotices } from "../panelStatus";
import { MODOS, MODO_PADRAO, direcoesDoModo, itineraryInfo, itineraryKey, pathStyle, selectableLines } from "../itinerary";
import { FONTE_ITINERARIOS } from "../../../shared/itinerariosIndice";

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

// Amostra do traço no mapa: cor e padrão (cheio ou tracejado) juntos identificam o sentido.
function AmostraTraco({ linha, direcao }) {
    const estilo = pathStyle(linha, direcao);
    return (
        <svg className="itinerario-amostra" viewBox="0 0 28 8" aria-hidden="true">
            <line x1="2" y1="4" x2="26" y2="4" stroke={estilo.color} strokeWidth={Math.min(estilo.weight, 5)}
                strokeDasharray={estilo.dashArray ? '6 4' : undefined} strokeLinecap={estilo.dashArray ? 'butt' : 'round'} />
        </svg>
    );
}

// Só aparece com linha selecionada: escolher a linha (uma por vez) e o sentido. Padrão: não mostrar.
function CartaoItinerario() {
    const { selectedLinhas, itinerario, setItinerario } = useContext(MovingMarkerContext)
    const linhas = selectableLines(selectedLinhas);
    if (!linhas.length) return null;
    const { linha, modo } = itinerario;
    const info = itineraryInfo(linha);
    return (
        <section className="nv-card nv-card--compacto" aria-labelledby="itinerario-titulo">
            <div className="nv-card__topo">
                <h2 className="nv-card__titulo" id="itinerario-titulo">Itinerário</h2>
                {info && <span className="nv-card__meta">{info.nome}</span>}
            </div>
            {linhas.length > 1 && (
                <div className="itinerario-grupo" role="group" aria-label="Linha do itinerário">
                    <span className="itinerario-rotulo">Linha</span>
                    <div className="nv-seg">
                        {linhas.map(opcao => (
                            <button
                                key={opcao}
                                type="button"
                                className="nv-seg__opcao"
                                aria-pressed={itineraryKey(opcao) === itineraryKey(linha)}
                                onClick={() => setItinerario(atual => ({ ...atual, linha: opcao }))}
                            >
                                <LinePill linha={opcao} />
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <div className="itinerario-grupo" role="group" aria-label={`Sentido do itinerário da linha ${linha}`}>
                {linhas.length > 1 && <span className="itinerario-rotulo">Sentido</span>}
                <div className="nv-seg">
                    {MODOS.map(opcao => (
                        <button
                            key={opcao.value}
                            type="button"
                            className="nv-seg__opcao"
                            aria-pressed={modo === opcao.value}
                            onClick={() => setItinerario(atual => ({ ...atual, linha, modo: opcao.value }))}
                        >
                            {opcao.label}
                        </button>
                    ))}
                </div>
            </div>
            {modo !== MODO_PADRAO && info && (
                <ul className="itinerario-legenda">
                    {direcoesDoModo(modo).map(direcao => (
                        <li key={direcao}>
                            <AmostraTraco linha={linha} direcao={direcao} />
                            <span><strong>{direcao === 0 ? 'Ida' : 'Volta'}</strong>, para {info.destinos[direcao] ?? '—'}</span>
                        </li>
                    ))}
                </ul>
            )}
            <p className="itinerario-fonte">
                Itinerário regular do GTFS da SMTR, vigente desde <span className="nv-mono">{formatReferenceDate(FONTE_ITINERARIOS.feedDe)}</span>.
                {' '}O sentido dos ônibus vem da Conecta, pelo gateway da SMTR, conferido com o trajeto do GPS sobre ele; se as fontes discordam, fica sem sentido.
            </p>
        </section>
    );
}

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

            <CartaoItinerario />
        </aside>
    )
}

export default Painel
