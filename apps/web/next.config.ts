import type { NextConfig } from "next";

const api = new URL(process.env.BIZSPOT_API_URL || "http://127.0.0.1:8000");

const behindEdge = process.env.BIZSPOT_EDGE_PROXY === "1";

const config: NextConfig = {
  output: behindEdge ? "standalone" : undefined,
  poweredByHeader: false,
  agentRules: false,
  devIndicators: false,
  turbopack: { root: process.cwd() },
  async rewrites() {
    if (behindEdge) return [];
    return [
      {
        source: "/api/v1/locations",
        destination: new URL("/v1/locations", api).href,
      },
      {
        source: "/api/v1/street-photos",
        destination: new URL("/v1/street-photos", api).href,
      },
      {
        source: "/api/v1/requirements",
        destination: new URL("/v1/requirements", api).href,
      },
      {
        source: "/api/v1/analysis",
        destination: new URL("/v1/analysis", api).href,
      },
      {
        source: "/api/v1/analysis-questions",
        destination: new URL("/v1/analysis-questions", api).href,
      },
      {
        source: "/api/v1/property-listings",
        destination: new URL("/v1/property-listings", api).href,
      },
      {
        source: "/api/v1/property-listings/search",
        destination: new URL("/v1/property-listings/search", api).href,
      },
      {
        source: "/api/v1/staff/:path*",
        destination: new URL("/v1/staff/:path*", api).href,
      },
    ];
  },
};

export default config;
