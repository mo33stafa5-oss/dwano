"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, CircleDollarSign, Clock, Wallet } from "lucide-react";
import RequireRole from "@/components/shared/RequireRole";
import { EmptyState, PageHeader, Panel, StatCard } from "@/components/dashboard/ui";
import { money } from "@/components/souqak/shared";
import { api, errMsg } from "@/lib/api";
import { toast } from "@/store/toast";

interface Row { id: string; name: string; deliveredSales: number; due: number; pending: number; settled: number; deliveredOrders: number }
interface Data { ratePct: number; totals: { due: number; pending: number; settled: number; deliveredSales: number }; pharmacies: Row[] }

export default function AdminSouqak() {
  return (
    <RequireRole role="admin">
      <Inner />
    </RequireRole>
  );
}

function Inner() {
  const [d, setD] = useState<Data | null>(null);
  const [confirm, setConfirm] = useState("");
  const load = useCallback(async () => {
    const r = await api<Data>("/api/admin/souqak");
    setD(r.ok ? r.data : { ratePct: 20, totals: { due: 0, pending: 0, settled: 0, deliveredSales: 0 }, pharmacies: [] });
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const settle = async (p: Row) => {
    setConfirm("");
    const r = await api<{ amount: number; orders: number }>("/api/admin/souqak", { method: "POST", json: { pharmacyId: p.id } });
    if (!r.ok) toast(errMsg(r.error));
    else toast(`تمت التسوية: ${money(r.data.amount)}`, "success");
    load();
  };

  if (!d) return <div className="skeleton h-64 !rounded-[1.5rem]" />;
  return (
    <>
      <PageHeader title="عمولات سوقك" subtitle={`المنصة تخصم ${d.ratePct.toLocaleString("ar-EG")}٪ من كل منتج. المستحق يُحسب على الطلبات المسلّمة فقط، والمعلّق على الطلبات الجديدة والمؤكدة.`} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="مستحق التحصيل (ج.م)" value={d.totals.due} icon={Wallet} tone="amber" />
        <StatCard label="معلّق (ج.م)" value={d.totals.pending} icon={Clock} tone="sky" />
        <StatCard label="تمت تسويته (ج.م)" value={d.totals.settled} icon={BadgeCheck} />
        <StatCard label="مبيعات مسلّمة (ج.م)" value={d.totals.deliveredSales} icon={CircleDollarSign} />
      </div>
      <Panel title="حسب الصيدلية" className="!p-0 overflow-x-auto">
        {d.pharmacies.length === 0 ? (
          <div className="p-4"><EmptyState title="لا توجد طلبات بعد" text="ستظهر العمولات عند وصول أول طلب." /></div>
        ) : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-ice text-xs font-extrabold text-muted">
              <tr>{["الصيدلية", "طلبات مسلّمة", "المبيعات", "مستحق", "معلّق", "مُسوّى", ""].map((h) => <th key={h} className="px-4 py-3 text-start">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-navy/5">
              {d.pharmacies.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-extrabold">{p.name}</td>
                  <td className="px-4 py-3">{p.deliveredOrders.toLocaleString("ar-EG")}</td>
                  <td className="px-4 py-3">{money(p.deliveredSales)}</td>
                  <td className="px-4 py-3 font-black text-amber-700">{money(p.due)}</td>
                  <td className="px-4 py-3">{money(p.pending)}</td>
                  <td className="px-4 py-3">{money(p.settled)}</td>
                  <td className="px-4 py-3">
                    {p.due > 0 &&
                      (confirm === p.id ? (
                        <span className="flex items-center gap-1.5 text-xs font-bold">
                          <button type="button" onClick={() => settle(p)} className="btn-primary !py-1 text-xs">تأكيد التحصيل</button>
                          <button type="button" onClick={() => setConfirm("")} className="btn-light !py-1 text-xs">رجوع</button>
                        </span>
                      ) : (
                        <button type="button" onClick={() => setConfirm(p.id)} className="btn-light !py-1 text-xs">تسوية</button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}
