"use client";

import { LocateFixed, MapPin, Search } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { locationContext, locationLabel, type Location } from "@/lib/pilot";

export function LocationSearch({
  onSelect,
  onDeviceLocation,
  selected,
  usingDeviceLocation,
}: {
  onSelect: (place: Location) => void;
  onDeviceLocation: () => void;
  selected: Location | null;
  usingDeviceLocation: boolean;
}) {
  const searchId = useId();
  const listId = searchId + "-places";
  const selection = selected
    ? locationLabel(selected)
    : usingDeviceLocation
      ? "My location"
      : null;
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Location[] | null>(null);
  const [highlight, setHighlight] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const matchCount = matches?.length;
  let searchStatus = "";
  if (busy) {
    searchStatus = "Searching…";
  } else if (matchCount === 0) {
    searchStatus = "No places found. Try adding the district or state.";
  } else if (matchCount) {
    searchStatus = `${matchCount} ${matchCount === 1 ? "place" : "places"} found. Use the arrow keys to review.`;
  }
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<{ name: string; controller: AbortController } | null>(
    null,
  );
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const composing = useRef(false);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      request.current?.controller.abort();
      request.current = null;
    },
    [],
  );

  function dismissSuggestions() {
    clearTimeout(timer.current);
    timer.current = undefined;
    request.current?.controller.abort();
    request.current = null;
    setMatches(null);
    setHighlight(-1);
    setError("");
    setBusy(false);
  }

  async function search(value: string) {
    clearTimeout(timer.current);
    timer.current = undefined;
    const name = value.trim();
    if (name.length < 2 || request.current?.name === name) return;
    request.current?.controller.abort();
    const controller = new AbortController();
    request.current = { name, controller };
    setBusy(true);
    setError("");
    setMatches(null);
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(
        "/api/v1/locations?" + new URLSearchParams({ q: name }),
        {
          signal: controller.signal,
        },
      );
      if (!response.ok) throw new Error("Search unavailable");
      const places = (await response.json()) as Location[];
      if (request.current?.controller === controller) setMatches(places);
    } catch {
      if (request.current?.controller === controller)
        setError("Location search is unavailable. Try again.");
    } finally {
      clearTimeout(timeout);
      if (request.current?.controller === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  function updateQuery(value: string) {
    dismissSuggestions();
    setQuery(value);
    if (!composing.current && value.trim().length >= 2) {
      timer.current = setTimeout(() => void search(value), 280);
    }
  }

  function choose(place: Location) {
    dismissSuggestions();
    setQuery("");
    onSelect(place);
    input.current?.focus({ preventScroll: true });
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      const place = matches?.[highlight];
      if (place) choose(place);
      else if (!matches?.length) void search(query);
    } else if (event.key === "Escape" && (matches || busy || timer.current)) {
      event.preventDefault();
      dismissSuggestions();
    } else if (
      matches?.length &&
      (event.key === "ArrowDown" || event.key === "ArrowUp")
    ) {
      event.preventDefault();
      const last = matches.length - 1;
      const next =
        event.key === "ArrowDown"
          ? Math.min(last, highlight + 1)
          : highlight < 0
            ? last
            : Math.max(0, highlight - 1);
      setHighlight(next);
      document
        .getElementById(listId + "-" + next)
        ?.scrollIntoView({ block: "nearest" });
    }
  }

  return (
    <div
      className="location-picker"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          dismissSuggestions();
      }}
    >
      <p
        className="location-selection"
        data-selected={Boolean(selection) || undefined}
        aria-live="polite"
        title={selection ?? undefined}
      >
        <MapPin size={16} aria-hidden="true" />
        <span>
          {selection ? "Selected: " + selection : "Choose a location"}
        </span>
      </p>
      <label htmlFor={searchId}>Search places in India</label>
      <div className="location-search-row">
        <input
          id={searchId}
          ref={input}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={Boolean(matches?.length)}
          aria-controls={matches?.length ? listId : undefined}
          aria-activedescendant={
            matches?.[highlight] ? listId + "-" + highlight : undefined
          }
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          maxLength={80}
          placeholder="e.g. Pune"
          onChange={(event) => updateQuery(event.target.value)}
          onCompositionStart={() => {
            composing.current = true;
            dismissSuggestions();
          }}
          onCompositionEnd={(event) => {
            composing.current = false;
            updateQuery(event.currentTarget.value);
          }}
          onKeyDown={navigate}
        />
        <button
          type="button"
          className="location-search-button"
          aria-label="Search locations"
          title="Search locations"
          aria-busy={busy}
          disabled={query.trim().length < 2}
          onClick={() => {
            input.current?.focus({ preventScroll: true });
            if (!matches?.length) void search(query);
          }}
        >
          <Search size={18} aria-hidden="true" />
        </button>
      </div>
      {error && (
        <p role="alert" className="filter-note">
          {error}
        </p>
      )}
      <p
        role="status"
        className={busy || matchCount === 0 ? "filter-note" : "sr-only"}
      >
        {searchStatus}
      </p>
      {!!matches?.length && (
        <ul
          id={listId}
          role="listbox"
          className="location-matches"
          aria-label="Matching places"
        >
          {matches.map((place, index) => (
            <li
              key={place.id}
              id={listId + "-" + index}
              role="option"
              aria-selected={index === highlight}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(place)}
            >
              <strong>{place.name}</strong>
              <span>
                {locationContext(place)}
                {matches.some(
                  (other) =>
                    other.id !== place.id &&
                    other.name === place.name &&
                    locationContext(other) === locationContext(place),
                ) &&
                  " · " +
                    place.center[1].toFixed(3) +
                    "°, " +
                    place.center[0].toFixed(3) +
                    "°"}
              </span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="text-button near-location-button"
        onClick={() => {
          dismissSuggestions();
          setQuery("");
          onDeviceLocation();
        }}
      >
        <LocateFixed size={16} aria-hidden="true" />
        {usingDeviceLocation ? "Refresh my location" : "Use my location"}
      </button>
    </div>
  );
}
