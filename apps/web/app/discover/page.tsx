import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard";
import { isCategory } from "@/lib/pilot";

export const metadata: Metadata = { title: "Location intelligence" };

export default async function Discover({
  searchParams,
}: {
  searchParams: Promise<{ category?: string | string[] }>;
}) {
  const { category } = await searchParams;
  return <Dashboard initialCategory={isCategory(category) ? category : null} />;
}
