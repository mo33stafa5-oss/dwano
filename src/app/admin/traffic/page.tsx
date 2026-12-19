import type { Metadata } from "next";
import AdminTraffic from "@/components/dashboard/AdminTraffic";

export const metadata: Metadata = { title: "الزيارات والتحليلات" };

export default function Page() {
  return <AdminTraffic />;
}
