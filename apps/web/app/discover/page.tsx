import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard";

export const metadata: Metadata = { title: "Location intelligence" };

export default function Discover() {
  return <Dashboard />;
}
