"use client";

import { Camera, Crosshair, Layers, MapPinOff, Maximize } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type {
  FeatureCollection,
  LineString,
  Point as GeoPoint,
  Polygon,
} from "geojson";
import type { GeoJSONSource, Map as MapInstance } from "maplibre-gl";
import {
  INDIA_BOUNDS,
  PRESET_CUSTOMER_PLACES,
  type AnalysisCategory,
  type CustomerPlace,
  type MapBounds,
  type Area,
  type Point,
} from "@/lib/pilot";

import { radiusRing, type NearbySearch } from "@/lib/nearby";
import {
  APPEARANCES,
  BASEMAP_IDS,
  BASEMAPS,
  OSM_ATTRIBUTION,
  type Appearance,
  type RasterAppearance,
} from "@/lib/map-appearance";
import type { PhotoTarget } from "@/lib/street-photos";

type Props = {
  preview?: boolean;
  bounds?: MapBounds;
  label?: string;
  areas?: Area[];
  points?: Point[];
  category?: AnalysisCategory;
  customerPlaces?: readonly CustomerPlace[];
  selected?: Area;
  nearby?: NearbySearch;
  onSelect?: (id: string) => void;
  onPhotos?: (target: PhotoTarget, opener: HTMLElement | null) => void;
  appearance?: Appearance;
  onAppearanceChange?: (appearance: Appearance) => void;
};

const SEARCH_BOUNDS_OPTIONS = { padding: 35, maxZoom: 13 };
const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const EMPTY_AREAS: Area[] = [];
const EMPTY_POINTS: Point[] = [];
const NO_CUSTOMERS: readonly CustomerPlace[] = [];
const MAP_VIEWS = {
  overview: "Overview",
  ranked: "Ranked areas",
  competitor: "Competitors",
  customer: "Customer places",
  transit: "Public transit",
} as const;
type MapView = keyof typeof MAP_VIEWS;

function pointKind(
  point: Point,
  category: AnalysisCategory | undefined,
  customers: readonly CustomerPlace[],
) {
  if (point.category === category) return "competitor";
  if (point.category === "transport") return "transit";
  if (customers.some((kind) => kind === point.category)) return "customer";
  return null;
}
export function PilotMap({
  preview = false,
  bounds = INDIA_BOUNDS,
  label = "Interactive location map",
  areas = EMPTY_AREAS,
  points = EMPTY_POINTS,
  category,
  customerPlaces,
  selected,
  nearby,
  onSelect,
  onPhotos,
  appearance = "street",
  onAppearanceChange,
}: Props) {
  const [west, south, east, north] = bounds;
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapInstance | null>(null);
  const select = useRef(onSelect);
  const openPhotos = useRef(onPhotos);
  const pickPhoto = useRef(false);
  const pickPhotoButton = useRef<HTMLButtonElement>(null);
  const photoControls = useRef<HTMLDivElement>(null);
  const photoInstructions = useId();
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [tileErrors, setTileErrors] = useState<
    Partial<Record<RasterAppearance, boolean>>
  >({});
  const [view, setView] = useState<MapView>("overview");
  const activeAppearance = useRef(appearance);
  const [pickingPhotos, setPickingPhotos] = useState(false);

  const showPickedPhoto = useCallback(
    (coordinates: PhotoTarget["coordinates"]) => {
      openPhotos.current?.(
        { label: "Map pin", coordinates },
        pickPhotoButton.current,
      );
      // Keep the mode active until the map's other handlers finish the same click.
      queueMicrotask(() => {
        pickPhoto.current = false;
        setPickingPhotos(false);
      });
    },
    [],
  );

  function selectMapCenter() {
    if (!map.current || !pickPhoto.current) return;
    const { lng, lat } = map.current.getCenter().wrap();
    showPickedPhoto([lng, lat]);
  }

  useEffect(() => {
    activeAppearance.current = appearance;
  }, [appearance]);
  const customers =
    customerPlaces ??
    (category && category !== "custom"
      ? PRESET_CUSTOMER_PLACES[category]
      : NO_CUSTOMERS);
  const rankedCount = areas.filter((area) => area.suitability !== null).length;
  const viewCount =
    view === "ranked"
      ? rankedCount
      : points.filter((point) => pointKind(point, category, customers) === view)
          .length;
  const viewUnit = view === "ranked" ? "ranked area" : "mapped place";

  useEffect(() => {
    select.current = onSelect;
    openPhotos.current = onPhotos;
  }, [onSelect, onPhotos]);

  useEffect(() => {
    if (!pickingPhotos) return;
    const canvas = map.current?.getCanvas();
    canvas?.setAttribute("aria-describedby", photoInstructions);
    canvas?.focus();
    function cancel(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      pickPhoto.current = false;
      setPickingPhotos(false);
      if (
        event.target === canvas ||
        (event.target instanceof Node &&
          photoControls.current?.contains(event.target))
      ) {
        event.preventDefault();
        pickPhotoButton.current?.focus();
      }
    }
    window.addEventListener("keydown", cancel);
    return () => {
      window.removeEventListener("keydown", cancel);
      canvas?.removeAttribute("aria-describedby");
    };
  }, [pickingPhotos, photoInstructions]);

  useEffect(() => {
    const element = container.current;
    let disposed = false;
    let observer: ResizeObserver | undefined;
    if (!element) return;

    void import("maplibre-gl")
      .then(({ Map, NavigationControl, Popup, ScaleControl, setWorkerUrl }) => {
        if (disposed) return;
        setWorkerUrl("/maplibre/worker.mjs");
        const instance = new Map({
          container: element,
          bounds: [west, south, east, north],
          fitBoundsOptions: SEARCH_BOUNDS_OPTIONS,
          maxZoom: 17,
          minZoom: 3,
          dragRotate: false,
          pitchWithRotate: false,
          scrollZoom: !preview,
          attributionControl: {
            compact: false,
            customAttribution: preview ? undefined : OSM_ATTRIBUTION,
          },
          style: {
            version: 8,
            sources: BASEMAPS,
            layers: [
              {
                id: "background",
                type: "background",
                paint: { "background-color": "#eef1ea" },
              },
              ...BASEMAP_IDS.map((id) => ({
                id,
                type: "raster" as const,
                source: id,
                layout: {
                  visibility:
                    id === activeAppearance.current
                      ? ("visible" as const)
                      : ("none" as const),
                },
                paint: id === "street" ? { "raster-saturation": -0.3 } : {},
              })),
            ],
          },
        });
        map.current = instance;
        instance.addControl(
          new NavigationControl({ showCompass: false }),
          "top-right",
        );
        instance.addControl(
          new ScaleControl({ unit: "metric" }),
          "bottom-right",
        );
        observer = new ResizeObserver(() => instance.resize());
        observer.observe(element);
        instance.on("error", (event) => {
          if (disposed || !("sourceId" in event)) return;
          const id = BASEMAP_IDS.find((source) => source === event.sourceId);
          if (id)
            setTileErrors((current) =>
              current[id] ? current : { ...current, [id]: true },
            );
        });
        instance.on("click", (event) => {
          if (!pickPhoto.current) return;
          const { lng, lat } = event.lngLat.wrap();
          showPickedPhoto([lng, lat]);
        });
        // The evidence style is ready even while raster tiles are loading.
        instance.once("style.load", () => {
          instance.addSource("cells", { type: "geojson", data: EMPTY });
          instance.addLayer({
            id: "cells",
            source: "cells",
            type: "fill",
            paint: {
              "fill-color": [
                "case",
                ["<", ["to-number", ["get", "score"]], 0],
                "#84928b",
                [
                  "step",
                  ["to-number", ["get", "score"]],
                  "#c96559",
                  35,
                  "#d39759",
                  50,
                  "#e4c477",
                  65,
                  "#9fc797",
                  80,
                  "#398359",
                ],
              ],
              "fill-opacity": 0.45,
            },
          });
          instance.addLayer({
            id: "grid",
            source: "cells",
            type: "line",
            paint: {
              "line-color": "#596e5b",
              "line-width": 0.65,
              "line-opacity": 0.75,
            },
          });
          instance.addLayer({
            id: "selection-halo",
            source: "cells",
            type: "line",
            filter: ["==", ["get", "cell"], ""],
            paint: { "line-color": "#ffffff", "line-width": 5 },
          });
          instance.addLayer({
            id: "selection",
            source: "cells",
            type: "line",
            filter: ["==", ["get", "cell"], ""],
            paint: { "line-color": "#174832", "line-width": 3 },
          });
          instance.addSource("nearby-radius", { type: "geojson", data: EMPTY });
          instance.addLayer({
            id: "nearby-radius",
            source: "nearby-radius",
            type: "line",
            paint: {
              "line-color": "#175fbd",
              "line-width": 2.5,
              "line-dasharray": [2, 2],
            },
          });
          instance.addSource("places", {
            type: "geojson",
            data: EMPTY,
            cluster: true,
            clusterMaxZoom: 13,
          });
          instance.addLayer({
            id: "places",
            source: "places",
            type: "circle",
            paint: {
              "circle-radius": ["case", ["has", "point_count"], 8, 4.5],
              "circle-color": [
                "case",
                ["has", "point_count"],
                "#4c5d55",
                ["==", ["get", "kind"], "competitor"],
                "#a84433",
                ["==", ["get", "kind"], "transit"],
                "#825415",
                "#426f83",
              ],
              "circle-stroke-color": "#ffffff",
              "circle-stroke-width": 1.5,
            },
          });
          instance.on("mouseenter", "cells", () => {
            instance.getCanvas().style.cursor = "pointer";
          });
          instance.on("mouseleave", "cells", () => {
            instance.getCanvas().style.cursor = "";
          });
          const placePopup = new Popup({ maxWidth: "230px" });
          instance.on("mouseenter", "places", () => {
            instance.getCanvas().style.cursor = "pointer";
          });
          instance.on("mouseleave", "places", () => {
            instance.getCanvas().style.cursor = "";
          });
          instance.on("click", "places", (event) => {
            if (pickPhoto.current) return;
            const feature = event.features?.[0];
            if (feature?.geometry.type !== "Point") return;
            const [lon, lat] = feature.geometry.coordinates;
            const center: [number, number] = [lon, lat];
            const clusterId = feature.properties.cluster_id;
            if (typeof clusterId === "number") {
              const source = instance.getSource("places") as GeoJSONSource;
              void source
                .getClusterExpansionZoom(clusterId)
                .then((zoom) => {
                  if (!disposed) instance.easeTo({ center, zoom });
                })
                .catch(() => {});
              return;
            }
            const id = feature.properties.placeId;
            const label = feature.properties.title || "Unnamed mapped place";
            const link = document.createElement("a");
            link.textContent = label;
            if (typeof id === "string" && /^(node|way)\/\d+$/.test(id)) {
              link.href = "https://www.openstreetmap.org/" + id;
              link.target = "_blank";
              link.rel = "noreferrer";
              link.className = "map-place-link";
            }
            const content = document.createElement("div");
            content.className = "map-place-popup";
            content.append(link);
            if (openPhotos.current) {
              const button = document.createElement("button");
              button.type = "button";
              button.className = "text-button";
              button.textContent = "View nearby photos";
              button.addEventListener("click", () => {
                openPhotos.current?.(
                  {
                    label,
                    coordinates: [
                      ((((center[0] + 180) % 360) + 360) % 360) - 180,
                      center[1],
                    ],
                  },
                  button,
                );
              });
              content.append(button);
            }
            placePopup.setLngLat(center).setDOMContent(content).addTo(instance);
          });
          instance.on("click", "cells", (event) => {
            if (pickPhoto.current) return;
            if (
              instance.queryRenderedFeatures(event.point, {
                layers: ["places"],
              }).length
            )
              return;
            const cell = event.features?.[0]?.properties.cell;
            if (typeof cell === "string") select.current?.(cell);
          });
          setReady(true);
        });
      })
      .catch(() => {
        if (!disposed) setMapError(true);
      });

    return () => {
      disposed = true;
      observer?.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, [east, north, preview, showPickedPhoto, south, west]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    const cells: FeatureCollection<Polygon> = {
      type: "FeatureCollection",
      features: areas
        .filter((area) => view !== "ranked" || area.suitability !== null)
        .map((area) => ({
          type: "Feature",
          id: area.id,
          properties: { cell: area.id, score: area.suitability ?? -1 },
          geometry: { type: "Polygon", coordinates: [area.boundary] },
        })),
    };
    (instance.getSource("cells") as GeoJSONSource | undefined)?.setData(cells);
    const pointFocused = view !== "overview" && view !== "ranked";
    instance.setPaintProperty(
      "cells",
      "fill-opacity",
      pointFocused ? 0.22 : 0.45,
    );
    instance.setPaintProperty(
      "grid",
      "line-opacity",
      pointFocused ? 0.5 : 0.75,
    );
  }, [areas, ready, view]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    const places: FeatureCollection<GeoPoint> = {
      type: "FeatureCollection",
      features: points.flatMap((point) => {
        const kind = pointKind(point, category, customers);
        if (!kind || (view !== "overview" && view !== kind)) return [];
        return [
          {
            type: "Feature",
            id: point.id,
            properties: { kind, placeId: point.id, title: point.name ?? "" },
            geometry: { type: "Point", coordinates: point.coordinates },
          },
        ];
      }),
    };
    (instance.getSource("places") as GeoJSONSource | undefined)?.setData(
      places,
    );
  }, [points, ready, view, category, customers]);

  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    for (const id of BASEMAP_IDS) {
      instance.setLayoutProperty(
        id,
        "visibility",
        id === appearance ? "visible" : "none",
      );
    }
  }, [ready, appearance]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready || !instance.getLayer("selection")) return;
    for (const layer of ["selection-halo", "selection"]) {
      instance.setFilter(layer, ["==", ["get", "cell"], selected?.id ?? ""]);
    }
    if (
      selected &&
      !nearby &&
      !instance.getBounds().contains(selected.center)
    ) {
      instance.easeTo({ center: selected.center });
    }
  }, [selected, ready, nearby]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    const source = instance.getSource("nearby-radius") as
      GeoJSONSource | undefined;
    const ring: FeatureCollection<LineString> = {
      type: "FeatureCollection",
      features: nearby
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: radiusRing(nearby) },
            },
          ]
        : [],
    };
    source?.setData(ring);
    if (!nearby) return;
    let disposed = false;
    let marker: import("maplibre-gl").Marker | undefined;
    void import("maplibre-gl").then(({ Marker }) => {
      if (disposed) return;
      const pin = document.createElement("span");
      pin.className = "device-location-pin";
      pin.setAttribute("role", "img");
      marker = new Marker({ element: pin })
        .setLngLat([nearby.longitude, nearby.latitude])
        .addTo(instance);
      pin.setAttribute("aria-label", "Your device location");
    });
    return () => {
      disposed = true;
      marker?.remove();
    };
  }, [nearby, ready]);

  return (
    <div className="map-wrap">
      <div className="map-surface">
        <div
          className="map-canvas"
          ref={container}
          role="group"
          aria-label={label}
          data-picking-photos={pickingPhotos || undefined}
          onKeyDown={(event) => {
            if (
              pickPhoto.current &&
              event.key === "Enter" &&
              event.target === map.current?.getCanvas()
            ) {
              event.preventDefault();
              selectMapCenter();
            }
          }}
        />
        {pickingPhotos && (
          <span className="photo-crosshair" aria-hidden="true">
            <Crosshair size={21} />
          </span>
        )}
        {mapError && (
          <div className="map-fallback">
            <MapPinOff /> Map unavailable on this device.
          </div>
        )}
        {!mapError && appearance !== "evidence" && tileErrors[appearance] && (
          <span className="tile-status" role="status">
            Some {APPEARANCES[appearance].toLowerCase()} tiles may be
            unavailable.
          </span>
        )}
      </div>
      {!preview && !mapError && (
        <div className="map-options" ref={photoControls}>
          {!pickingPhotos && (
            <div className="map-view-controls">
              <label>
                <span>
                  <Layers size={15} aria-hidden="true" /> Map appearance
                </span>
                <select
                  value={appearance}
                  onChange={(event) =>
                    onAppearanceChange?.(event.target.value as Appearance)
                  }
                >
                  {Object.entries(APPEARANCES).map(([value, title]) => (
                    <option key={value} value={value}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
              {areas.length > 0 && (
                <label>
                  Map view
                  <select
                    value={view}
                    onChange={(event) => setView(event.target.value as MapView)}
                  >
                    {Object.entries(MAP_VIEWS).map(([value, title]) => (
                      <option key={value} value={value}>
                        {title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {view !== "overview" && (
                <p aria-live="polite">
                  {viewCount} {viewUnit}
                  {viewCount === 1 ? "" : "s"}
                </p>
              )}
            </div>
          )}
          <div className="map-actions">
            {!pickingPhotos && (areas.length > 0 || nearby) && (
              <button
                type="button"
                className="text-button map-action"
                disabled={!ready}
                onClick={() =>
                  map.current?.fitBounds([west, south, east, north], {
                    ...SEARCH_BOUNDS_OPTIONS,
                    linear: true,
                  })
                }
              >
                <Maximize size={15} aria-hidden="true" /> Show search area
              </button>
            )}
            {onPhotos && (
              <button
                type="button"
                className="text-button map-action"
                ref={pickPhotoButton}
                disabled={!ready}
                onClick={() => {
                  const active = !pickPhoto.current;
                  pickPhoto.current = active;
                  setPickingPhotos(active);
                }}
              >
                <Camera aria-hidden="true" size={15} />{" "}
                {pickingPhotos ? "Cancel photo pin" : "Pick a photo spot"}
              </button>
            )}
          </div>
          {pickingPhotos && (
            <>
              <button
                className="text-button map-action"
                type="button"
                onClick={selectMapCenter}
              >
                Use map center
              </button>
              <p id={photoInstructions} className="photo-pin-help">
                Click a spot or pan with the arrow keys and press Enter.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
