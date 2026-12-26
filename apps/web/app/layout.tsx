import type { Metadata } from "next";
import { SiteNavigation } from "@/components/site-navigation";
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
          <SiteNavigation />
        </header>
        {children}
      </body>
    </html>
  );
}
