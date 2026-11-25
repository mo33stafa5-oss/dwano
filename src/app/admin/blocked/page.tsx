import type { Metadata } from "next";
import AdminBlocked from "@/components/admin/AdminBlocked";

export const metadata: Metadata = { title: "الأدوية المحظورة" };

export default function Page() {
  return <AdminBlocked />;
}
