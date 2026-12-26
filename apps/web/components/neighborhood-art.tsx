"use client";

import Image from "next/image";
import type { PointerEvent } from "react";

export function NeighborhoodArt() {
  function tilt(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const target = event.currentTarget;
    const { left, top, width, height } = target.getBoundingClientRect();
    const x = (event.clientX - left) / width - 0.5;
    const y = (event.clientY - top) / height - 0.5;
    target.style.setProperty("--art-x", `${x * 10}deg`);
    target.style.setProperty("--art-y", `${-y * 8}deg`);
  }

  return (
    <div
      className="neighborhood-art"
      aria-hidden="true"
      onPointerMove={tilt}
      onPointerLeave={({ currentTarget }) => {
        currentTarget.style.removeProperty("--art-x");
        currentTarget.style.removeProperty("--art-y");
      }}
    >
      <Image
        src="/scouting-neighborhood.webp"
        alt=""
        fill
        preload
        sizes="(max-width: 680px) 100vw, 65vw"
        unoptimized
      />
    </div>
  );
}
