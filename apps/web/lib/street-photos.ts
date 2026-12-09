export type PhotoTarget = { label: string; coordinates: [number, number] };

export type StreetPhoto = {
  id: string;
  coordinates: [number, number];
  captured_on: string | null;
  distance_m: number;
  image_url: string;
  source_url: string;
  creator: string | null;
};

export type StreetPhotoResult = {
  status: "ready" | "empty" | "unavailable";
  radius_m: number;
  license_url: string;
  photos: StreetPhoto[];
};

export function streetViewUrl([
  longitude,
  latitude,
]: PhotoTarget["coordinates"]) {
  const params = new URLSearchParams({
    api: "1",
    map_action: "pano",
    viewpoint: latitude.toFixed(6) + "," + longitude.toFixed(6),
  });
  return "https://www.google.com/maps/@?" + params;
}

export async function fetchStreetPhotos(
  target: PhotoTarget,
  signal: AbortSignal,
): Promise<StreetPhotoResult> {
  const [longitude, latitude] = target.coordinates;
  const params = new URLSearchParams({
    longitude: longitude.toFixed(6),
    latitude: latitude.toFixed(6),
  });
  const response = await fetch("/api/v1/street-photos?" + params, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(13000)]),
  });
  if (!response.ok) throw new Error("Street photos unavailable");
  return response.json();
}
