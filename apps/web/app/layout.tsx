import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import "./scouting.css";

export const metadata: Metadata = {
  title: {
    default: "BizSpot AI | India location intelligence",
    template: "%s | BizSpot AI",
  },
  description:
    "Explore business locations across India using traceable map evidence.",
  icons: {
    icon: { url: "/bizspot-mark.png", type: "image/png", sizes: "128x128" },
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="header">
          <nav className="nav" aria-label="Main navigation">
            <Link className="brand" href="/">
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
            <div className="nav-links">
              <Link href="/discover#business-plan">Business plan</Link>
              <Link href="/discover#suitability-map">Explore map</Link>
              <Link href="/discover#results-heading">Area results</Link>
              <Link href="/about">About</Link>
            </div>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
