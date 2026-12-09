import type { Metadata } from "next";
import { StaffModeration } from "@/components/staff-moderation";

export const metadata: Metadata = {
  title: "Staff property review",
  robots: { index: false, follow: false },
};

export default function StaffPage() {
  return <StaffModeration />;
}
