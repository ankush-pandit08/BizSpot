"use client";

import { ClipboardList, Info, Map, Menu, Trophy, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

export function SiteNavigation() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <nav
      className="nav"
      aria-label="Main navigation"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <Link className="brand" href="/" onClick={() => setOpen(false)}>
        <Image
          className="brand-mark"
          src="/bizspot-mark.png"
          alt=""
          width={48}
          height={48}
          unoptimized
        />
        BizSpot AI
      </Link>
      <button
        ref={toggle}
        type="button"
        className="nav-toggle"
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        aria-controls="site-navigation-links"
        onClick={() => setOpen((current) => !current)}
      >
        {open ? (
          <X size={24} aria-hidden="true" />
        ) : (
          <Menu size={24} aria-hidden="true" />
        )}
      </button>
      <div
        id="site-navigation-links"
        className="nav-links"
        data-expanded={open}
      >
        <Link href="/discover#business-plan" onClick={() => setOpen(false)}>
          <ClipboardList size={18} aria-hidden="true" />
          Business plan
        </Link>
        <Link href="/discover#suitability-map" onClick={() => setOpen(false)}>
          <Map size={18} aria-hidden="true" />
          Explore map
        </Link>
        <Link href="/discover#results-heading" onClick={() => setOpen(false)}>
          <Trophy size={18} aria-hidden="true" />
          Area results
        </Link>
        <Link href="/about" onClick={() => setOpen(false)}>
          <Info size={18} aria-hidden="true" />
          About
        </Link>
      </div>
    </nav>
  );
}
