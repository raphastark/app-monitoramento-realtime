# Project guidance

Novacap GPS monitoring dashboard, derived from the SMTR React/Vite/Leaflet app.

## Commands

- `npm ci`
- `npm test` — Node test runner, synthetic data, no external API calls
- `npm run lint`
- `npm run build`
- `npm run dev` — frontend only; use `vercel dev` for the serverless API

## Data flow

`GPSProvider` polls `/api/sppo` → Vercel serverless handler → private GPSConecta/CCO Mobility API → normalized numeric coordinates, vehicle/service identifiers, speed and GPS timestamp → `MovingMarkerProvider` preserves the Rio geographic filter → Leaflet markers and line counts.

The provider exposes `realtimeSPPO`, `lastUpdated`, `status`, `fleetStatus`, `fleetTotal`, and `fleetReferenceDate`. The marker context exposes `trackedSPPO`, `visibleSPPO` (filtered by selected lines; used by both the markers and the "No mapa" count), `selectedLinhas`, and `setSelectedLinhas`. The provider merges each response with the previous state by vehicle, keeping the newest GPS time until it expires. Only then does `selectMapPositions` exclude non-operational services and apply the existing geography. Keep out-of-service positions in the API and merged state so they replace older in-service positions and prevent delayed points from resurrecting markers. The inherited BRT and Sistema RIO code was removed; the app shows only the Novacap SPPO fleet.

Markers are pills with the line written on them, colored by `src/components/lines.js`: a fixed line→color map (the color follows the line, never its count or order), chosen inside the Novacap design system (no brand orange, no status green/amber/red/gray; white text ≥ 4.5:1). Variants (SV624, SP265…) use the parent line's color, hollow; garage and empty service stay neutral; a line missing from the map falls back to a neutral color until added. Color never identifies a line alone. The service string comes from the upstream API and must stay HTML-escaped in the Leaflet icon. Keep total registered fleet distinct from vehicles currently on the map; Zirix redundancy is deferred and must not be queried in this version.

## Interface

The UI follows the Novacap design system. `src/styles/novacap.css` is a copy of the design system's stylesheet (tokens, fonts, `nv-*` components); do not edit components there, put app-specific layout in `src/App.css`, and take colors, fonts, spacing and radii from its variables. The map fills the screen; a pointer-transparent overlay holds the common dark header (`src/components/header`, brand plus GPS and fleet-catalog status seals) and the side panel (`src/components/table`: notices, the "No mapa agora" headline with its fraction, and the line filter and distribution). Texts, seal states and date formats live in `src/components/panelStatus.js` and are unit-tested. The map opens framed on the area the lines serve (`AREA_DAS_LINHAS` in `src/components/mapView.js`, Zona Norte and Centro), net of the header and side panel, with quarter-level zoom so it fits any screen; update that rectangle if an itinerary leaves it. Design-system rules that apply here: brand orange only in the header rule, never in data; green/amber/red/gray only for status; no shadows or gradients; no emoji; empty values are "—" in muted color.

## Integration constraints

- `NOVACAP_GPS_TOKEN` is server-only, never `VITE_`-prefixed, logged, or committed.
- `NOVACAP_FLEET_JSON` is a fixed fleet snapshot kept server-side in Vercel (Production only; previews show the catalog as unavailable), updated only when fleet composition/details change: regenerate it from the SMTR spreadsheet, replace the variable and redeploy production. The app never reads Google Sheets. Do not add periodic Drive synchronization. Never commit real rows or put the full catalog into frontend assets.
- `server/fleet.js` joins exact vehicle IDs and returns only allowed descriptive fields for current positions. Missing/invalid catalog must not stop GPS. All chassis are Euro VI per the owner's correction; preserve the chassis model while correcting Euro V labels. Do not edit the source spreadsheet.
- Source endpoint and company 421 are fixed server-side. Query bounds are the last five minutes in UTC; the upstream selects by send time, but deduplication/freshness use GPS time.
- Keep explicit null checks for numeric values. Null speed differs from zero; neither speed proves service status. Explicit null/blank service and GARAGEM/MANUTENCAO/TREINO/FORA DE OP are hidden via `foraServico` (see `shared/service.js`); an absent/malformed service remains visible as unknown. Keep the G1/G2 garage polygons unchanged: transfers use the public road, where GARAGEM must stay hidden but a bus with a line must remain visible. Do not expand the exclusion over the road or infer transfers from an arbitrary radius/time without additional operational evidence. This version uses GPS only, without Jaé.
- Preserve newest GPS position per vehicle, including when older positions arrive later or intervals overlap.
- Do not reintroduce fleet-prefix filtering: the credential restricts the company.
- The dashboard is a public-utility service: vehicle positions, lines and the allowed fleet fields are public by the owner's decision (2026-11-28), as on the SMTR panel and in apps like Moovit. The production domain stays open on purpose; Vercel's Standard Protection (login only on previews and deployment URLs) is intended, so do not flag the public production URL or propose protecting it. What stays private is the GPSConecta credential, which never reaches the browser, and the source spreadsheet columns that are not returned (plates, permits, licensing). `/api/sppo` keeps `private, no-store` so no cache serves stale positions.
- Production is on Vercel, Node 24. Vercel is the only deployment channel; the inherited Docker/nginx/Kubernetes/GKE files were removed.

See README.md for secret setup and the required live validation before production activation.
