"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, Loader2, Trash2 } from "lucide-react";
import RequireRole from "@/components/shared/RequireRole";
import { EmptyState, PageHeader, Panel } from "@/components/dashboard/ui";
import { api, errMsg } from "@/lib/api";
import { toast } from "@/store/toast";

interface Drug { id: string; name: string; note: string | null; createdAt: string }

export default function AdminBlocked() {
  return (
    <RequireRole role="admin">
      <Inner />
    </RequireRole>
  );
}

function Inner() {
  const [drugs, setDrugs] = useState<Drug[] | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await api<{ drugs: Drug[] }>("/api/admin/blocked-drugs");
    setDrugs(r.ok ? r.data.drugs : []);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return toast("اكتب اسم الدواء");
    setBusy(true);
    const r = await api("/api/admin/blocked-drugs", { method: "POST", json: { name: name.trim(), note: note.trim() || undefined } });
    setBusy(false);
    if (!r.ok) return toast(errMsg(r.error));
    setName("");
    setNote("");
    load();
  };
  const del = async (d: Drug) => {
    const r = await api(`/api/admin/blocked-drugs/${d.id}`, { method: "DELETE" });
    if (!r.ok) toast(errMsg(r.error));
    load();
  };

  return (
    <>
      <PageHeader title="الأدوية المحظورة" subtitle="أي طلب دواء يحتوي على اسم من هذه القائمة يُرفض ولا يُحفظ ولا يظهر لأحد. وكذلك لا يمكن للصيدليات إضافتها إلى سوقك." />
      <Panel className="mb-5">
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <div>
            <label htmlFor="bd-n" className="mb-1 block text-xs font-extrabold text-muted">اسم الدواء</label>
            <input id="bd-n" className="field" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="bd-t" className="mb-1 block text-xs font-extrabold text-muted">ملاحظة (اختياري)</label>
            <input id="bd-t" className="field" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <button type="submit" disabled={busy} className="btn-primary self-end disabled:opacity-70">{busy ? <Loader2 className="size-4 animate-spin" /> : <Ban className="size-4" />} حظر</button>
        </form>
      </Panel>
      {drugs === null ? (
        <div className="skeleton h-32 !rounded-[1.5rem]" />
      ) : drugs.length === 0 ? (
        <EmptyState title="لا توجد أدوية محظورة" text="أضف اسم أي دواء مجدول تريد منع طلبه." />
      ) : (
        <Panel className="!p-0">
          <ul className="divide-y divide-navy/5">
            {drugs.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0"><p className="font-black">{d.name}</p>{d.note && <p className="text-xs font-semibold text-muted">{d.note}</p>}</div>
                <button type="button" onClick={() => del(d)} aria-label={`إلغاء حظر ${d.name}`} className="grid size-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
