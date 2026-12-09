import type { RasterSourceSpecification } from "maplibre-gl";

const streetUrl =
  process.env.NEXT_PUBLIC_BIZSPOT_TILE_URL ||
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>';
const streetCredit =
  process.env.NEXT_PUBLIC_BIZSPOT_TILE_ATTRIBUTION || OSM_ATTRIBUTION;
const eoxBase = "https://tiles.maps.eox.at/wmts/1.0.0/";
const eoxCredit =
  '<a href="https://cloudless.eox.at">EOxCloudless</a> by <a href="https://eox.at">EOX IT Services GmbH</a> (modified Copernicus Sentinel data 2016–2017) · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';

export const APPEARANCES = {
  street: "Streets",
  satellite: "Satellite",
  terrain: "Terrain",
  evidence: "Evidence only",
} as const;
export type Appearance = keyof typeof APPEARANCES;
export type RasterAppearance = Exclude<Appearance, "evidence">;

export const BASEMAPS: Record<RasterAppearance, RasterSourceSpecification> = {
  street: {
    type: "raster",
    tiles: [streetUrl],
    tileSize: 256,
    maxzoom: 19,
    attribution: streetCredit,
  },
  satellite: {
    type: "raster",
    tiles: [eoxBase + "s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"],
    tileSize: 256,
    maxzoom: 14,
    attribution: eoxCredit,
  },
  terrain: {
    type: "raster",
    tiles: [eoxBase + "terrain-light_3857/default/g/{z}/{y}/{x}.jpg"],
    tileSize: 256,
    maxzoom: 14,
    attribution:
      '<a href="https://maps.eox.at">Terrain Light</a> · ' +
      OSM_ATTRIBUTION +
      ' and <a href="https://maps.eox.at/#data">others</a> · Rendering © <a href="https://eox.at">EOX</a>',
  },
};
export const BASEMAP_IDS = ["street", "satellite", "terrain"] as const;
