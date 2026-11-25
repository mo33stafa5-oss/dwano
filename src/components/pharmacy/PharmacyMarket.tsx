"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Minus, Phone, Plus, Search, ShoppingCart, Trash2, X } from "lucide-react";
import { EmptyState, PageHeader, Panel } from "@/components/dashboard/ui";
import { money } from "@/components/souqak/shared";
import PillsParty from "@/components/souqak/PillsParty";
import { api, errMsg } from "@/lib/api";
import { toast } from "@/store/toast";
import { cn } from "@/lib/utils";
import { GateNotice, PharmacyPage } from "./Gate";

interface Med { id: string; name: string; description: string | null; price: number; offerPrice: number | null; bulkMinQty: number | null; bulkPrice: number | null; quantity: number; expiryDate: string | null; pharmacy: { name: string; phone: string } }
interface Purchase { id: string; createdAt: string; total: number; status: "new" | "confirmed" | "delivered" | "cancelled"; canCancel: boolean; lines: { name: string; quantity: number; unitPrice: number; status: string; seller: string; sellerPhone: string }[] }
const base = (m: Med) => (m.offerPrice != null && m.offerPrice < m.price ? m.offerPrice : m.price);
/** unit price for a given quantity: the seller's quantity offer applies from bulkMinQty units */
const price = (m: Med, n = 1) => (m.bulkMinQty != null && m.bulkPrice != null && n >= m.bulkMinQty && m.bulkPrice < base(m) ? m.bulkPrice : base(m));
const LABEL = { new: "قيد المراجعة", confirmed: "مؤكد", delivered: "تم التسليم", cancelled: "ملغي" } as const;

export default function PharmacyMarket() {
  return (
    <PharmacyPage>
      <Inner />
    </PharmacyPage>
  );
}

function Inner() {
  const [meds, setMeds] = useState<Med[] | null>(null);
  const [buys, setBuys] = useState<Purchase[] | null>(null);
  const [gate, setGate] = useState<string>();
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState("");

  const loadMeds = useCallback(async () => {
    const r = await api<{ products: Med[] }>(`/api/pharmacy/market${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
    if (r.ok) (setMeds(r.data.products), setGate(undefined));
    else (setMeds([]), setGate(r.error));
  }, [q]);
  const loadBuys = useCallback(async () => {
    const r = await api<{ orders: Purchase[] }>("/api/pharmacy/market/orders");
    setBuys(r.ok ? r.data.orders : []);
  }, []);
  useEffect(() => {
    const t = setTimeout(loadMeds, 250);
    return () => clearTimeout(t);
  }, [loadMeds]);
  useEffect(() => {
    loadBuys();
  }, [loadBuys]);

  const byId = new Map((meds ?? []).map((m) => [m.id, m]));
  const cartLines = Object.entries(cart).filter(([id, n]) => n > 0 && byId.has(id)).map(([id, n]) => ({ m: byId.get(id) as Med, n }));
  const total = cartLines.reduce((s, l) => s + price(l.m, l.n) * l.n, 0);
  const setN = (m: Med, n: number) => setCart((c) => ({ ...c, [m.id]: Math.max(0, Math.min(m.quantity, 200, n)) }));

  const order = async () => {
    setBusy(true);
    const r = await api("/api/pharmacy/market", { method: "POST", json: { items: cartLines.map((l) => ({ productId: l.m.id, quantity: l.n })), notes: notes.trim() || undefined } });
    setBusy(false);
    if (!r.ok) return toast(errMsg(r.error));
    toast("تم تسجيل الطلب.", "success");
    setCart({});
    setNotes("");
    loadMeds();
    loadBuys();
  };
  const cancel = async (id: string) => {
    setConfirm("");
    const r = await api("/api/pharmacy/market/cancel", { method: "POST", json: { group: id } });
    if (!r.ok) toast(errMsg(r.error));
    else toast("تم إلغاء الطلب.", "success");
    loadBuys();
    loadMeds();
  };

  return (
    <>
      <PageHeader title="سوق الأدوية" subtitle="أدوية تعرضها صيدليات أخرى للصيدليات فقط. اطلب الكمية التي تحتاجها، ويمكنك الإلغاء خلال ٢٤ ساعة." />
      <GateNotice error={gate} />
      <div className="relative mb-5 overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-brand-deep to-brand p-5 text-white">
        <PillsParty />
        <p className="relative text-sm font-bold">تحتاج كمية من دواء؟ ابحث عنه واطلبه من صيدلية أخرى.</p>
      </div>
      <div className="relative mb-5 max-w-md">
        <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-brand" />
        <label htmlFor="mk-q" className="sr-only">ابحث عن دواء</label>
        <input id="mk-q" className="field !ps-11" placeholder="ابحث عن دواء…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div>
          {meds === null ? (
            <div className="skeleton h-48 !rounded-[1.5rem]" />
          ) : meds.length === 0 ? (
            !gate && <EmptyState title="لا توجد أدوية معروضة" text="ستظهر هنا الأدوية التي تعرضها الصيدليات الأخرى." />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {meds.map((m) => (
                <li key={m.id}>
                  <Panel>
                    <p className="font-black">{m.name}</p>
                    <p className="text-xs font-semibold text-muted">{m.pharmacy.name}{m.expiryDate ? ` · الصلاحية حتى ${m.expiryDate}` : ""}</p>
                    {m.description && <p className="mt-1 line-clamp-2 text-xs font-medium text-muted">{m.description}</p>}
                    <p className="mt-2 text-sm font-black text-brand-deep">{money(price(m))} {price(m) < m.price && <s className="text-xs text-muted">{money(m.price)}</s>} <span className="text-xs text-muted">· المتاح {m.quantity.toLocaleString("ar-EG")}</span></p>
                    {m.bulkMinQty != null && m.bulkPrice != null && (
                      <p className={cn("mt-2 rounded-xl px-3 py-1.5 text-xs font-extrabold", (cart[m.id] ?? 0) >= m.bulkMinQty ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>
                        {(cart[m.id] ?? 0) >= m.bulkMinQty ? `تم تطبيق العرض: ${money(m.bulkPrice)} للقطعة` : `عرض: عند طلب ${m.bulkMinQty.toLocaleString("ar-EG")} قطعة فأكثر السعر ${money(m.bulkPrice)} للقطعة`}
                      </p>
                    )}
                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center gap-1 rounded-xl border border-navy/10 p-1">
                        <button type="button" aria-label="أنقص" onClick={() => setN(m, (cart[m.id] ?? 0) - 1)} className="grid size-8 place-items-center rounded-lg hover:bg-ice"><Minus className="size-4" /></button>
                        <input aria-label={`الكمية المطلوبة من ${m.name}`} inputMode="numeric" dir="ltr" className="w-14 rounded-lg bg-transparent text-center text-sm font-black outline-none focus:bg-ice" value={cart[m.id] ?? 0} onChange={(e) => setN(m, Number(e.target.value.replace(/\D/g, "")) || 0)} />
                        <button type="button" aria-label="زِد" onClick={() => setN(m, (cart[m.id] ?? 0) + 1)} className="grid size-8 place-items-center rounded-lg hover:bg-ice"><Plus className="size-4" /></button>
                      </div>
                      <button type="button" onClick={() => setN(m, (cart[m.id] ?? 0) + 1)} className="btn-light !py-1.5 text-xs"><ShoppingCart className="size-3.5" /> أضف</button>
                    </div>
                  </Panel>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Panel title="سلة الطلب" className="h-fit">
          {cartLines.length === 0 ? (
            <p className="text-sm font-medium text-muted">السلة فارغة.</p>
          ) : (
            <div className="space-y-3">
              <ul className="divide-y divide-navy/5 text-sm">
                {cartLines.map(({ m, n }) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0 flex-1 truncate font-bold">{m.name} × {n.toLocaleString("ar-EG")}</span>
                    <span className="font-black">{money(price(m, n) * n)}</span>
                    <button type="button" aria-label={`حذف ${m.name}`} onClick={() => setN(m, 0)} className="text-rose-600"><Trash2 className="size-4" /></button>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between text-sm font-black"><span>الإجمالي</span><span className="text-brand-deep">{money(total)}</span></div>
              <input className="field" placeholder="ملاحظات (اختياري)" value={notes} onChange={(e) => setNotes(e.target.value)} />
              <button type="button" disabled={busy} onClick={order} className="btn-primary w-full disabled:opacity-70">{busy && <Loader2 className="size-4 animate-spin" />} تأكيد الطلب</button>
            </div>
          )}
        </Panel>
      </div>

      <h2 className="mb-3 mt-10 text-lg font-black">طلباتي من الصيدليات</h2>
      {buys === null ? (
        <div className="skeleton h-24 !rounded-[1.5rem]" />
      ) : buys.length === 0 ? (
        <EmptyState title="لا توجد طلبات" text="طلباتك من الصيدليات الأخرى تظهر هنا." />
      ) : (
        <div className="space-y-3">
          {buys.map((o) => (
            <Panel key={o.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p dir="ltr" className="font-mono text-sm font-black">{o.id}</p>
                <span className="rounded-full bg-ice px-2.5 py-0.5 text-[11px] font-extrabold">{LABEL[o.status]}</span>
              </div>
              <ul className="mt-2 space-y-1 text-sm">
                {o.lines.map((l, i) => (
                  <li key={i} className={cn("flex flex-wrap justify-between gap-2", l.status === "cancelled" && "text-muted line-through")}>
                    <span>{l.name} × {l.quantity.toLocaleString("ar-EG")} <span className="text-xs text-muted">· {l.seller}</span></span>
                    <span className="flex items-center gap-3 font-bold">{money(l.unitPrice * l.quantity)} <a href={`tel:${l.sellerPhone}`} aria-label={`اتصل بـ ${l.seller}`} className="text-brand"><Phone className="size-4" /></a></span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-navy/5 pt-3">
                <span className="text-sm font-black text-brand-deep">الإجمالي {money(o.total)}</span>
                {o.canCancel ? (
                  confirm === o.id ? (
                    <span className="flex items-center gap-2 text-xs font-bold">تأكيد الإلغاء؟
                      <button type="button" onClick={() => cancel(o.id)} className="rounded-lg bg-rose-600 px-3 py-1.5 text-white">نعم</button>
                      <button type="button" onClick={() => setConfirm("")} className="rounded-lg bg-ice px-3 py-1.5">رجوع</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirm(o.id)} className="btn-light !py-1.5 text-xs text-rose-600"><X className="size-3.5" /> إلغاء</button>
                  )
                ) : (
                  <span className="text-[11px] font-bold text-muted">{o.status === "cancelled" ? "تم الإلغاء" : "انتهت مهلة الإلغاء (٢٤ ساعة)"}</span>
                )}
              </div>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}
