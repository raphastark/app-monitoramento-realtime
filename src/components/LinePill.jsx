/* eslint-disable react/prop-types */
import { lineStyle, pillWidth } from './lines';

// `decorative` só quando há texto por extenso ao lado (Garagem, Não informada);
// nas demais linhas a pílula é o único identificador e precisa ser lida.
export default function LinePill({ linha, decorative = false }) {
  const style = lineStyle(linha);
  return (
    <span
      className={`nv-pilula nv-pilula--${style.kind}`}
      style={{ '--cor-linha': style.color ?? 'transparent', width: pillWidth(style.label) }}
      aria-hidden={decorative || undefined}
    >
      {style.label}
    </span>
  );
}
