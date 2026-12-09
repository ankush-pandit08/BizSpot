import type { Metadata } from "next";
import { MapPin } from "lucide-react";
import Link from "next/link";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "BizSpot AI | India location intelligence",
    template: "%s | BizSpot AI",
  },
  description:
    "Explore business locations across India using traceable map evidence.",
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
              <MapPin aria-hidden="true" size={23} /> BizSpot AI
            </Link>
            <div className="nav-links">
              <Link href="/#method">How it works</Link>
              <Link href="/#data">Data sources</Link>
              <Link className="button button-small" href="/discover">
                Open dashboard
              </Link>
            </div>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
