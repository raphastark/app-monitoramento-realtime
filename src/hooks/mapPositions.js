import { booleanPointInPolygon, point } from '@turf/turf';
import wellknown from 'wellknown';
import { wktRio } from '../components/polygon/holes.js';
import { isOutOfService } from '../../shared/service.js';

// O polígono herdado já contém as exclusões das áreas de garagem.
const rio = { type: 'Feature', geometry: wellknown.parse(wktRio) };

export function selectMapPositions(positions) {
  return positions.filter(item => {
    // Filtrar só depois de guardar a posição mais nova: GARAGEM precisa
    // substituir a linha anterior, inclusive entre consultas e durante falhas.
    if (item.foraServico ?? isOutOfService(item.linha)) return false;
    const { latitude, longitude } = item;
    return Number.isFinite(latitude) && Number.isFinite(longitude)
      && latitude >= -23.13 && latitude <= -22.59
      && longitude >= -43.87 && longitude <= -43.0
      && booleanPointInPolygon(point([longitude, latitude]), rio);
  });
}
