/* eslint-disable react/prop-types */
import { lineStyle, pillWidth } from './lines';

export default function LinePill({ linha }) {
  const style = lineStyle(linha);
  return (
    <span
      className={`nv-pilula nv-pilula--${style.kind}`}
      style={{ '--cor-linha': style.color ?? 'transparent', width: pillWidth(style.label) }}
      aria-hidden="true"
    >
      {style.label}
    </span>
  );
}
