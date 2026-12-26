"use client";

import {
  Box,
  Camera,
  ChevronDown,
  Crosshair,
  MapPin,
  MapPinOff,
  Maximize,
  SlidersHorizontal,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { preconnect } from "react-dom";
import type {
  FeatureCollection,
  LineString,
  Point as GeoPoint,
  Polygon,
} from "geojson";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapInstance,
} from "maplibre-gl";
import {
  INDIA_BOUNDS,
  PRESET_CUSTOMER_PLACES,
  type AnalysisCategory,
  type CustomerPlace,
  type MapBounds,
  type Area,
  type Point,
  type Position,
} from "@/lib/pilot";

import { radiusRing, type NearbySearch } from "@/lib/nearby";
import {
  OSM_ATTRIBUTION,
  STREET_BASEMAP,
  streetTileOrigin,
} from "@/lib/map-appearance";
import indiaOverview from "@/lib/india-overview.json";
import type { AreaMarker } from "@/lib/area-presentation";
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
  markers?: AreaMarker[];
  focusTarget?: { area: Area };
  nearby?: NearbySearch;
  onSelect?: (id: string) => void;
  onPhotos?: (target: PhotoTarget, opener: HTMLElement | null) => void;
  onSearchPin?: (coordinates: Position) => void;
};

const SEARCH_BOUNDS_OPTIONS = { padding: 35, maxZoom: 13 };
type PinMode = "photo" | "search";
const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const EMPTY_AREAS: Area[] = [];
const EMPTY_POINTS: Point[] = [];
const NO_CUSTOMERS: readonly CustomerPlace[] = [];
const NO_MARKERS: AreaMarker[] = [];
const SCORE_COLOR: ExpressionSpecification = [
  "step",
  ["to-number", ["get", "score"]],
  "#84928b",
  0,
  "#c96559",
  35,
  "#d39759",
  50,
  "#e4c477",
  65,
  "#9fc797",
  80,
  "#398359",
];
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
  markers = NO_MARKERS,
  focusTarget,
  nearby,
  onSelect,
  onPhotos,
  onSearchPin,
}: Props) {
  const [west, south, east, north] = bounds;
  const fittedBounds = useRef(bounds);
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapInstance | null>(null);
  const selectedPin = useRef(selected?.id);
  const select = useRef(onSelect);
  const openPhotos = useRef(onPhotos);
  const pinHandler = useRef(onSearchPin);
  const pinModeRef = useRef<PinMode | null>(null);
  const pinOpener = useRef<HTMLButtonElement | null>(null);
  const photoControls = useRef<HTMLDivElement>(null);
  const photoInstructions = useId();
  const mapControlsId = useId();
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [tileError, setTileError] = useState(false);
  const [tilesVisible, setTilesVisible] = useState(false);
  const [viewSelection, setViewSelection] = useState<{
    areas: Area[];
    view: MapView;
    focusTarget?: { area: Area };
  }>();
  const view =
    viewSelection?.areas === areas && viewSelection.focusTarget === focusTarget
      ? viewSelection.view
      : "overview";
  const showAreaPins = view === "overview" || view === "ranked";
  const [pinMode, setPinMode] = useState<PinMode | null>(null);
  const [tilted, setTilted] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(true);

  if (streetTileOrigin)
    preconnect(streetTileOrigin, { crossOrigin: "anonymous" });

  const choosePin = useCallback((coordinates: Position) => {
    if (pinModeRef.current === "photo") {
      openPhotos.current?.(
        { label: "Map pin", coordinates },
        pinOpener.current,
      );
    }
    if (pinModeRef.current === "search") {
      pinHandler.current?.(coordinates);
      pinOpener.current?.focus({ preventScroll: true });
    }
    // Keep the mode active until the map's other handlers finish the same click.
    queueMicrotask(() => {
      pinModeRef.current = null;
      setPinMode(null);
    });
  }, []);

  function selectMapCenter() {
    if (!map.current || !pinModeRef.current) return;
    const { lng, lat } = map.current.getCenter().wrap();
    choosePin([lng, lat]);
  }

  function togglePin(mode: PinMode, button: HTMLButtonElement) {
    const next = pinModeRef.current === mode ? null : mode;
    pinOpener.current = button;
    pinModeRef.current = next;
    setPinMode(next);
  }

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
    pinHandler.current = onSearchPin;
  }, [onSelect, onPhotos, onSearchPin]);

  useEffect(() => {
    if (!pinMode) return;
    const canvas = map.current?.getCanvas();
    canvas?.setAttribute("aria-describedby", photoInstructions);
    canvas?.focus();
    function cancel(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      pinModeRef.current = null;
      setPinMode(null);
      if (
        event.target === canvas ||
        (event.target instanceof Node &&
          photoControls.current?.contains(event.target))
      ) {
        event.preventDefault();
        pinOpener.current?.focus();
      }
    }
    window.addEventListener("keydown", cancel);
    return () => {
      window.removeEventListener("keydown", cancel);
      canvas?.removeAttribute("aria-describedby");
    };
  }, [pinMode, photoInstructions]);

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
          bounds: fittedBounds.current,
          fitBoundsOptions: SEARCH_BOUNDS_OPTIONS,
          maxZoom: 17,
          minZoom: 3,
          renderWorldCopies: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          scrollZoom: !preview,
          attributionControl: {
            compact: false,
            customAttribution: preview ? undefined : OSM_ATTRIBUTION,
          },
          style: {
            version: 8,
            sources: {
              street: STREET_BASEMAP,
              "india-overview": {
                type: "geojson",
                data: {
                  type: "MultiPolygon",
                  coordinates: indiaOverview.coordinates,
                },
                attribution: "India overview: Natural Earth",
              },
            },
            layers: [
              {
                id: "background",
                type: "background",
                paint: { "background-color": "#e6eeeb" },
              },
              {
                id: "india-overview",
                source: "india-overview",
                type: "fill",
                maxzoom: 8,
                paint: {
                  "fill-color": "#cddfcf",
                  "fill-outline-color": "#9bb7a6",
                },
              },
              {
                id: "street",
                type: "raster",
                source: "street",
                paint: { "raster-fade-duration": 0, "raster-saturation": -0.3 },
              },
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
        // Keep the status tied to the first decoded tile, independent of evidence readiness.
        const stopWatchingTiles = instance.on("sourcedata", (event) => {
          if (event.sourceId !== "street" || !event.coord) return;
          setTilesVisible(true);
          stopWatchingTiles.unsubscribe();
        });
        instance.on("error", (event) => {
          if (!disposed && "sourceId" in event && event.sourceId === "street") {
            setTileError(true);
          }
        });
        instance.on("click", (event) => {
          if (!pinModeRef.current) return;
          const { lng, lat } = event.lngLat.wrap();
          choosePin([lng, lat]);
        });
        // The evidence style is ready even while raster tiles are loading.
        instance.once("style.load", () => {
          instance.addSource("cells", { type: "geojson", data: EMPTY });
          instance.addLayer({
            id: "cells",
            source: "cells",
            type: "fill",
            paint: {
              "fill-color": SCORE_COLOR,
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
          instance.addLayer({
            id: "score-height",
            source: "cells",
            type: "fill-extrusion",
            filter: [">=", ["get", "score"], 0],
            layout: { visibility: "none" },
            paint: {
              "fill-extrusion-color": SCORE_COLOR,
              "fill-extrusion-height": ["*", 3, ["get", "score"]],
              "fill-extrusion-opacity": 0.7,
            },
          });
          instance.addSource("nearby-radius", { type: "geojson", data: EMPTY });
          instance.addLayer({
            id: "nearby-radius",
            source: "nearby-radius",
            type: "line",
            paint: {
              "line-color": "#175fbd",
              "line-width": ["match", ["get", "kind"], "accuracy", 1.25, 2.5],
              "line-opacity": ["match", ["get", "kind"], "accuracy", 0.6, 1],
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
            if (pinModeRef.current) return;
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
          instance.on("click", ["score-height", "cells"], (event) => {
            if (pinModeRef.current) return;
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
  }, [choosePin, preview]);

  useEffect(() => {
    if (!ready) return;
    const instance = map.current;
    if (
      fittedBounds.current.every(
        (value, index) => value === [west, south, east, north][index],
      )
    )
      return;
    fittedBounds.current = [west, south, east, north];
    instance?.fitBounds([west, south, east, north], {
      ...SEARCH_BOUNDS_OPTIONS,
      duration: 0,
      bearing: instance.getBearing(),
    });
  }, [east, north, ready, south, west]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    if (tilted) instance.dragRotate.enable();
    else instance.dragRotate.disable();
    const pitch = tilted ? 52 : 0;
    const bearing = tilted ? -20 : 0;
    if (instance.getPitch() !== pitch || instance.getBearing() !== bearing) {
      instance.easeTo({ pitch, bearing });
    }
  }, [ready, tilted]);

  useEffect(() => {
    if (!ready) return;
    map.current?.setLayoutProperty(
      "score-height",
      "visibility",
      tilted && (view === "overview" || view === "ranked") ? "visible" : "none",
    );
  }, [ready, tilted, view]);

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
      pointFocused ? 0.17 : 0.33,
    );
    instance.setPaintProperty(
      "grid",
      "line-opacity",
      pointFocused ? 0.34 : 0.55,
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
    instance.setPaintProperty(
      "places",
      "circle-opacity",
      view === "overview" ? 0.58 : 1,
    );
  }, [points, ready, view, category, customers]);

  useEffect(() => {
    selectedPin.current = selected?.id;
    const instance = map.current;
    if (!instance || !ready || !instance.getLayer("selection")) return;
    for (const pin of instance
      .getContainer()
      .querySelectorAll<HTMLButtonElement>(".analysis-map-pin")) {
      pin.setAttribute(
        "aria-pressed",
        String(pin.dataset.area === selected?.id),
      );
    }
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
    if (!instance || !ready || !focusTarget) return;
    const [first] = focusTarget.area.boundary;
    if (!first) return;
    const bounds = focusTarget.area.boundary.reduce<MapBounds>(
      ([west, south, east, north], [lon, lat]) => [
        Math.min(west, lon),
        Math.min(south, lat),
        Math.max(east, lon),
        Math.max(north, lat),
      ],
      [...first, ...first],
    );
    instance.fitBounds(bounds, {
      padding: { top: 72, right: 42, bottom: 42, left: 42 },
      bearing: instance.getBearing(),
      maxZoom: 15,
      duration: 500,
    });
  }, [focusTarget, ready]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready || !showAreaPins || markers.length === 0) return;
    let disposed = false;
    const placed: import("maplibre-gl").Marker[] = [];
    void import("maplibre-gl").then(({ Marker }) => {
      if (disposed) return;
      for (const { area, title, pin } of markers) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "analysis-map-pin";
        button.dataset.area = area.id;
        if (area.suitability === null) button.dataset.unranked = "true";
        button.title = title;
        const badge = document.createElement("span");
        badge.className = "area-pin-token";
        badge.textContent = pin;
        button.append(badge);
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          if (!pinModeRef.current) select.current?.(area.id);
        });
        placed.push(
          new Marker({ element: button, anchor: "bottom" })
            .setLngLat(area.center)
            .addTo(instance),
        );
        button.setAttribute("aria-label", "Map pin " + pin + " · " + title);
        button.setAttribute(
          "aria-pressed",
          String(area.id === selectedPin.current),
        );
      }
    });
    return () => {
      disposed = true;
      placed.forEach((marker) => marker.remove());
    };
  }, [markers, ready, showAreaPins]);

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
              properties: { kind: "search" },
              geometry: { type: "LineString", coordinates: radiusRing(nearby) },
            },
            ...(nearby.accuracy_m
              ? [
                  {
                    type: "Feature" as const,
                    properties: { kind: "accuracy" },
                    geometry: {
                      type: "LineString" as const,
                      coordinates: radiusRing({
                        ...nearby,
                        radius_km: nearby.accuracy_m / 1_000,
                      }),
                    },
                  },
                ]
              : []),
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
      pin.setAttribute(
        "aria-label",
        nearby.accuracy_m === undefined
          ? "Selected map pin"
          : "Your device location",
      );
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
          data-picking-photos={Boolean(pinMode) || undefined}
          onKeyDown={(event) => {
            if (
              pinModeRef.current &&
              event.key === "Enter" &&
              event.target === map.current?.getCanvas()
            ) {
              event.preventDefault();
              selectMapCenter();
            }
          }}
        />
        {pinMode && (
          <span className="photo-crosshair" aria-hidden="true">
            <Crosshair size={21} />
          </span>
        )}
        {mapError && (
          <div className="map-fallback">
            <MapPinOff /> Map unavailable on this device.
          </div>
        )}
        {!mapError && tileError && (
          <span className="tile-status" role="status">
            Some street tiles may be unavailable.
          </span>
        )}
        {!mapError && !tileError && !tilesVisible && (
          <span className="tile-status map-loading" role="status">
            Loading street tiles…
          </span>
        )}
      </div>
      {!preview && !mapError && (
        <div className="map-options" ref={photoControls}>
          {!pinMode && (
            <button
              type="button"
              className="map-controls-toggle"
              aria-expanded={controlsOpen}
              aria-controls={mapControlsId}
              onClick={() => setControlsOpen(!controlsOpen)}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Map controls
              <ChevronDown size={15} aria-hidden="true" />
            </button>
          )}
          <div
            id={mapControlsId}
            className="map-controls-content"
            hidden={!controlsOpen}
          >
            {!pinMode && areas.length > 0 && (
              <div className="map-view-controls">
                <label>
                  Map view
                  <select
                    value={view}
                    onChange={(event) =>
                      setViewSelection({
                        areas,
                        view: event.target.value as MapView,
                        focusTarget,
                      })
                    }
                  >
                    {Object.entries(MAP_VIEWS).map(([value, title]) => (
                      <option key={value} value={value}>
                        {title}
                      </option>
                    ))}
                  </select>
                </label>
                {view !== "overview" && (
                  <p aria-live="polite">
                    {viewCount} {viewUnit}
                    {viewCount === 1 ? "" : "s"}
                  </p>
                )}
              </div>
            )}
            <div className="map-actions" role="group" aria-label="Map actions">
              {!pinMode && (
                <button
                  type="button"
                  className="text-button map-action"
                  aria-pressed={tilted}
                  disabled={!ready}
                  onClick={() => setTilted(!tilted)}
                >
                  <Box size={15} aria-hidden="true" /> 3D view
                </button>
              )}
              {!pinMode && (areas.length > 0 || nearby) && (
                <button
                  type="button"
                  className="text-button map-action"
                  disabled={!ready}
                  onClick={() =>
                    map.current?.fitBounds([west, south, east, north], {
                      ...SEARCH_BOUNDS_OPTIONS,
                      linear: true,
                      bearing: map.current.getBearing(),
                    })
                  }
                >
                  <Maximize size={15} aria-hidden="true" /> Show search area
                </button>
              )}
              {onSearchPin && pinMode !== "photo" && (
                <button
                  type="button"
                  className="text-button map-action"
                  disabled={!ready}
                  onClick={(event) => togglePin("search", event.currentTarget)}
                >
                  <MapPin size={15} aria-hidden="true" />{" "}
                  {pinMode === "search"
                    ? "Cancel search pin"
                    : "Choose a point"}
                </button>
              )}
              {onPhotos && pinMode !== "search" && (
                <button
                  type="button"
                  className="text-button map-action"
                  disabled={!ready}
                  onClick={(event) => togglePin("photo", event.currentTarget)}
                >
                  <Camera aria-hidden="true" size={15} />{" "}
                  {pinMode === "photo"
                    ? "Cancel photo pin"
                    : "Pick a photo spot"}
                </button>
              )}
            </div>
            {tilted &&
              !pinMode &&
              rankedCount > 0 &&
              (view === "overview" || view === "ranked") && (
                <p>Higher blocks show higher suitability scores.</p>
              )}
            {pinMode && (
              <>
                <button
                  className="text-button map-action"
                  type="button"
                  onClick={selectMapCenter}
                >
                  {pinMode === "photo"
                    ? "Use map center"
                    : "Search from map center"}
                </button>
                <p id={photoInstructions} className="photo-pin-help">
                  Click a spot or pan with the arrow keys and press Enter.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
