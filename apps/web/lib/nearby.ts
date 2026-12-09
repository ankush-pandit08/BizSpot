import type { MapBounds, Position } from "./pilot";

const METRES_PER_DEGREE = 111_195;
export const DEFAULT_RADIUS_KM = 3;
export const RADIUS_OPTIONS = [1, 2, 3, 4, 5];

export type NearbySearch = {
  latitude: number;
  longitude: number;
  accuracy_m: number;
  radius_km: number;
};

export type DeviceLocation = Omit<NearbySearch, "radius_km"> & {
  capturedAt: number;
};

export function getDeviceLocation(
  recent?: DeviceLocation | null,
): Promise<DeviceLocation> {
  if (recent && Date.now() - recent.capturedAt <= 120_000) {
    return Promise.resolve(recent);
  }
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(
        new Error(
          "This browser could not access your location. Search for a place instead.",
        ),
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => {
        const { latitude, longitude, accuracy } = coords;
        if (latitude < 6 || latitude > 38 || longitude < 67 || longitude > 99) {
          reject(
            new Error(
              "Nearby search covers India. Search for an Indian place to continue.",
            ),
          );
          return;
        }
        resolve({
          latitude,
          longitude,
          accuracy_m: Math.ceil(accuracy),
          capturedAt: timestamp,
        });
      },
      (error) =>
        reject(
          new Error(
            error.code === 1
              ? "Location access was blocked. Allow location in your browser or search for a place."
              : "We couldn’t find your location. Try again or search for a place.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 },
    );
  });
}

export function nearbyMapBounds({
  latitude,
  longitude,
  radius_km,
}: NearbySearch): MapBounds {
  const dy = (radius_km * 1000) / METRES_PER_DEGREE;
  const dx = dy / Math.cos((latitude * Math.PI) / 180);
  return [longitude - dx, latitude - dy, longitude + dx, latitude + dy];
}

export function radiusRing(search: NearbySearch): Position[] {
  const [west, south] = nearbyMapBounds(search);
  const dx = search.longitude - west;
  const dy = search.latitude - south;
  return Array.from({ length: 81 }, (_, index) => {
    const angle = (index * Math.PI * 2) / 80;
    return [
      search.longitude + dx * Math.cos(angle),
      search.latitude + dy * Math.sin(angle),
    ];
  });
}

export function distanceLabel(distance: number): string {
  return distance < 1000
    ? Math.max(10, Math.round(distance / 10) * 10) + " m"
    : (distance / 1000).toFixed(1) + " km";
}
