import type { Metadata } from "next";
import PharmacyMarket from "@/components/pharmacy/PharmacyMarket";

export const metadata: Metadata = { title: "سوق الأدوية" };

export default function Page() {
  return <PharmacyMarket />;
}
