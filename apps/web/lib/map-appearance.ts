import type { RasterSourceSpecification } from "maplibre-gl";

const streetUrl =
  process.env.NEXT_PUBLIC_BIZSPOT_TILE_URL ||
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>';
const streetCredit =
  process.env.NEXT_PUBLIC_BIZSPOT_TILE_ATTRIBUTION || OSM_ATTRIBUTION;
export const STREET_BASEMAP: RasterSourceSpecification = {
  type: "raster",
  tiles: [streetUrl],
  tileSize: 256,
  maxzoom: 19,
  attribution: streetCredit,
};

// Relative custom tile URLs already share the connection to the app.
export const streetTileOrigin = URL.canParse(streetUrl)
  ? new URL(streetUrl).origin
  : undefined;
