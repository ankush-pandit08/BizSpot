import type { Area, Position } from "./pilot";

export type AreaMarker = {
  area: Area;
  title: string;
  pin: string;
};

const DIRECTIONS = [
  "North",
  "Northeast",
  "East",
  "Southeast",
  "South",
  "Southwest",
  "West",
  "Northwest",
];

export function areaMarkers(areas: Area[], [longitude, latitude]: Position) {
  let ranked = 0;
  let unranked = 0;
  return new Map(
    areas.map((area): [string, AreaMarker] => {
      const north = area.center[1] - latitude;
      const east =
        (area.center[0] - longitude) * Math.cos((latitude * Math.PI) / 180);
      const direction = Math.round((Math.atan2(east, north) * 4) / Math.PI);
      const title = area.landmark
        ? "Near " + area.landmark
        : Math.hypot(north, east) < 0.002
          ? "Near the search center"
          : DIRECTIONS[(direction + 8) % 8] + " of the search center";
      const pin =
        area.suitability === null ? "U" + ++unranked : String(++ranked);
      return [area.id, { area, title, pin }];
    }),
  );
}
