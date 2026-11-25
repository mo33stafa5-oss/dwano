import type { Metadata } from "next";
import AdminSouqak from "@/components/admin/AdminSouqak";

export const metadata: Metadata = { title: "عمولات سوقك" };

export default function Page() {
  return <AdminSouqak />;
}
