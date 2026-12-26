import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard";
import { isCategory } from "@/lib/pilot";

export const metadata: Metadata = { title: "Location intelligence" };

export default async function Discover({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string | string[];
    demo?: string | string[];
  }>;
}) {
  const { category, demo } = await searchParams;
  const puneCafeDemo = demo === "pune-cafe";
  const initialCategory = puneCafeDemo
    ? "cafe"
    : isCategory(category)
      ? category
      : null;
  return (
    <Dashboard
      key={puneCafeDemo ? "pune-cafe-demo" : initialCategory}
      initialCategory={initialCategory}
      puneCafeDemo={puneCafeDemo}
    />
  );
}
