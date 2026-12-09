"use client";

import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import {
  fetchStreetPhotos,
  streetViewUrl,
  type PhotoTarget,
  type StreetPhoto,
  type StreetPhotoResult,
} from "@/lib/street-photos";

const dateLabel = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function PhotoViewport({ photo }: { photo: StreetPhoto }) {
  const [zoom, setZoom] = useState(100);
  const [failed, setFailed] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const panInstructions = useId();
  const canPan = zoom > 100 && !failed;
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0 || zoom === 100)
      return;
    const container = event.currentTarget;
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      left: container.scrollLeft,
      top: container.scrollTop,
    };
    container.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function movePhoto(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture) return;
    event.currentTarget.scrollLeft = gesture.left + gesture.x - event.clientX;
    event.currentTarget.scrollTop = gesture.top + gesture.y - event.clientY;
  }

  function changeZoom(value: number) {
    setZoom(Math.min(300, Math.max(100, value)));
    if (value <= 100) frame.current?.scrollTo(0, 0);
  }

  return (
    <>
      <div
        className="street-photo-frame"
        ref={frame}
        role="region"
        aria-label="Street photo viewport"
        aria-describedby={canPan ? panInstructions : undefined}
        tabIndex={canPan ? 0 : -1}
        data-zoomed={zoom > 100 || undefined}
        onPointerDown={startDrag}
        onPointerMove={movePhoto}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        {failed ? (
          <p className="photo-image-error" role="status">
            This photo couldn’t load. Try another photo or open the source.
          </p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- The attributed, processed provider photo loads directly.
          <img
            src={photo.image_url}
            alt="Street-level view near the selected spot"
            draggable={false}
            referrerPolicy="no-referrer"
            style={{ width: zoom + "%" }}
            onError={() => setFailed(true)}
          />
        )}
      </div>
      {!failed && (
        <div className="photo-zoom" role="group" aria-label="Photo zoom">
          <button
            type="button"
            className="photo-icon"
            aria-label="Zoom out"
            aria-disabled={zoom === 100 || undefined}
            tabIndex={zoom === 100 ? -1 : undefined}
            onClick={() => {
              if (zoom > 100) changeZoom(zoom - 50);
            }}
          >
            <Minus aria-hidden="true" size={17} />
          </button>
          <button
            type="button"
            className="text-button"
            aria-label="Reset photo zoom"
            onClick={() => changeZoom(100)}
          >
            {zoom}%
          </button>
          <button
            type="button"
            className="photo-icon"
            aria-label="Zoom in"
            aria-disabled={zoom === 300 || undefined}
            tabIndex={zoom === 300 ? -1 : undefined}
            onClick={() => {
              if (zoom < 300) changeZoom(zoom + 50);
            }}
          >
            <Plus aria-hidden="true" size={17} />
          </button>
        </div>
      )}
      <p className="sr-only" role="status">
        {!failed && "Photo zoom " + zoom + " percent."}
      </p>
      {canPan && (
        <p className="sr-only" id={panInstructions}>
          Use the arrow keys to move around the zoomed photo.
        </p>
      )}
    </>
  );
}

export function LocationPhotos({
  target,
  onClose,
}: {
  target: PhotoTarget;
  onClose: () => void;
}) {
  const heading = useId();
  const locationLabel = heading + "-location";
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [result, setResult] = useState<StreetPhotoResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const photo = result?.photos[index];
  const photoStatus = !result
    ? "Looking for street photos…"
    : photo
      ? "Showing photo " + (index + 1) + " out of " + result.photos.length + "."
      : result.status === "unavailable"
        ? "Street photos are temporarily unavailable."
        : "No street photos found within " +
          result.radius_m +
          " m of this spot.";

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  useEffect(() => {
    const request = new AbortController();
    void fetchStreetPhotos(target, request.signal)
      .then((data) => {
        if (!request.signal.aborted) setResult(data);
      })
      .catch(() => {
        if (!request.signal.aborted) {
          setResult({
            status: "unavailable",
            radius_m: 500,
            license_url: "",
            photos: [],
          });
        }
      });
    return () => request.abort();
  }, [attempt, target]);

  return (
    <dialog
      className="photo-dialog"
      ref={dialog}
      onClose={onClose}
      aria-labelledby={heading}
      aria-describedby={locationLabel}
    >
      <div className="photo-dialog-title">
        <div>
          <h2 id={heading}>Street photos</h2>
          <p id={locationLabel}>{target.label}</p>
        </div>
        <button
          type="button"
          className="photo-icon"
          aria-label="Close street photos"
          ref={closeButton}
          onClick={() => dialog.current?.close()}
        >
          <X aria-hidden="true" size={20} />
        </button>
      </div>

      <p className={photo ? "sr-only" : "photo-placeholder"} role="status">
        {photoStatus}
      </p>
      {photo && result && (
        <div>
          <PhotoViewport key={photo.id} photo={photo} />
          <div className="photo-navigation">
            <button
              type="button"
              className="text-button"
              aria-disabled={index === 0 || undefined}
              tabIndex={index === 0 ? -1 : undefined}
              onClick={() => {
                if (index > 0) setIndex(index - 1);
              }}
            >
              <ChevronLeft aria-hidden="true" size={18} /> Previous photo
            </button>
            <span aria-hidden="true">
              {index + 1} of {result.photos.length}
            </span>
            <button
              type="button"
              className="text-button"
              aria-disabled={index === result.photos.length - 1 || undefined}
              tabIndex={index === result.photos.length - 1 ? -1 : undefined}
              onClick={() => {
                if (index < result.photos.length - 1) setIndex(index + 1);
              }}
            >
              Next photo <ChevronRight aria-hidden="true" size={18} />
            </button>
          </div>
          <p className="photo-credit">
            {photo.distance_m === 0
              ? "At the selected spot"
              : photo.distance_m + " m from the selected spot"}
            {photo.captured_on && (
              <>
                {" "}
                ·{" "}
                <time dateTime={photo.captured_on}>
                  {dateLabel.format(new Date(photo.captured_on + "T12:00:00Z"))}
                </time>
              </>
            )}
            {" · "}
            <a href={photo.source_url} target="_blank" rel="noreferrer">
              {photo.creator
                ? photo.creator + " on KartaView"
                : "KartaView contributors"}
            </a>
            {" · "}
            <a href={result.license_url} target="_blank" rel="noreferrer">
              CC BY-SA 4.0
            </a>
          </p>
        </div>
      )}
      {result?.status === "unavailable" && (
        <div className="photo-retry">
          <button
            type="button"
            className="text-button"
            onClick={() => {
              closeButton.current?.focus();
              setResult(null);
              setIndex(0);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}

      <div className="photo-footer">
        <a
          className="button"
          href={streetViewUrl(photo?.coordinates ?? target.coordinates)}
          target="_blank"
          rel="noreferrer"
        >
          Open Google Street View <ExternalLink aria-hidden="true" size={15} />
        </a>
        <p>360° views open in Google Maps where available.</p>
      </div>
    </dialog>
  );
}
