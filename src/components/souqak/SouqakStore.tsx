"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Loader2, Minus, Package, Plus, Search, ShoppingBag, ShoppingCart, Sparkles, Store, Trash2, X } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { FieldError } from "@/components/shared/ContactForm";
import { EmptyState } from "@/components/dashboard/ui";
import { api, errMsg } from "@/lib/api";
import { normalizeEgPhone } from "@/lib/requests";
import { useHydrated } from "@/hooks/useHydrated";
import { useMe } from "@/hooks/useMe";
import { useCart } from "@/store/cart";
import { toast } from "@/store/toast";
import { cn } from "@/lib/utils";
import CosmeticsShowcase from "./CosmeticsShowcase";
import PillsParty from "./PillsParty";
import PharmacyMarket from "@/components/pharmacy/PharmacyMarket";
import { catLabel, discountPct, isOffer, money, unitPrice, type Product } from "./shared";

/** Souqak: one page with tabs — offers, cosmetics, and (pharmacies only) wholesale medicines between pharmacies. */
type Tab = "offers" | "cosmetics" | "medicines";
export default function SouqakStore() {
  const hydrated = useHydrated();
  const { me } = useMe();
  const isPharmacy = me?.user?.role === "pharmacy";
  const [tab, setTab] = useState<Tab>("offers");
  useEffect(() => {
    const h = window.location.hash.replace("#", "");
    if (h === "offers" || h === "cosmetics" || h === "medicines") setTab(h);
  }, []);
  const pick = (t: Tab) => {
    setTab(t);
    window.history.replaceState(null, "", `#${t}`);
  };
  const activeTab: Tab = tab === "medicines" && !isPharmacy ? "offers" : tab;
  const lines = useCart((s) => s.lines);
  const count = hydrated ? lines.reduce((n, l) => n + l.quantity, 0) : 0;
  const [offers, setOffers] = useState<Product[] | null>(null);
  const [cosm, setCosm] = useState<Product[] | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);

  useEffect(() => {
    (async () => {
      const r = await api<{ products: Product[] }>("/api/souqak/products?section=offers");
      setOffers(r.ok ? r.data.products : []);
      if (!r.ok) setError(errMsg(r.error));
    })();
  }, []);
  useEffect(() => {
    const t = setTimeout(async () => {
      const r = await api<{ products: Product[] }>(`/api/souqak/products?section=cosmetics${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`);
      setCosm(r.ok ? r.data.products : []);
      if (!r.ok) setError(errMsg(r.error));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-mint text-brand-deep"><ShoppingBag className="size-6" /></span>
          <div>
            <h1 className="text-3xl font-black">سوقك</h1>
            <p className="mt-1 max-w-xl text-sm font-medium text-muted">عروض ومنتجات عناية وتجميل من صيدليات الفيوم المعتمدة. اطلب وسيتواصل معك فريق دوانو لتأكيد الطلب، وتصلك المنتجات من الصيدلية والدفع عند الاستلام.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setOrdersOpen(true)} className="btn-light !py-2.5 text-sm"><Package className="size-4" /> طلباتي</button>
          <button type="button" onClick={() => setCartOpen(true)} className="btn-primary relative !py-2.5 text-sm" aria-label={`السلة، ${count} منتج`}>
            <ShoppingCart className="size-4" /> السلة
            {count > 0 && <span className="absolute -end-2 -top-2 grid min-w-6 place-items-center rounded-full bg-rose-500 px-1.5 text-[11px] font-black text-white">{count.toLocaleString("ar-EG")}</span>}
          </button>
        </div>
      </div>

      <div role="tablist" aria-label="أقسام سوقك" className="mt-6 inline-flex max-w-full flex-wrap gap-1.5 rounded-2xl bg-ice p-1.5">
        {([["offers", "العروض"], ["cosmetics", "مستحضرات التجميل"], ...(isPharmacy ? [["medicines", "الأدوية بالجملة (للصيدليات)"]] : [])] as [Tab, string][]).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => pick(id)}
            className={cn("rounded-xl px-5 py-2 text-sm font-extrabold transition", activeTab === id ? "bg-brand text-white shadow-soft" : "text-muted hover:text-navy")}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-4 rounded-2xl bg-rose-50 p-4 text-sm font-bold text-rose-700">{error}</p>}

      {/* 1 — OFFERS */}
      {activeTab === "offers" && <section id="offers" className="mt-8 scroll-mt-28">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-deep to-brand p-6 text-white sm:p-8">
          <PillsParty />
          <div className="relative">
            <p className="flex items-center gap-2 text-xs font-extrabold text-brand-mint"><Sparkles className="size-4" /> للعملاء والصيدليات</p>
            <h2 className="mt-1 text-3xl font-black sm:text-4xl">العروض</h2>
            <p className="mt-1 max-w-md text-sm font-semibold text-white/80">تجميل وأدوية عليها خصم. الكمية محدودة وتختفي العروض تلقائيًا عند نفادها أو انتهاء صلاحيتها.</p>
          </div>
          <div className="relative mt-6 min-h-24">
            {offers === null ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-64 !rounded-[1.5rem]" />)}</div>
            ) : offers.length === 0 ? (
              <p className="rounded-2xl bg-white/10 p-5 text-center text-sm font-bold">لا توجد عروض حاليًا. تابعنا قريبًا.</p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {offers.map((p) => <li key={p.id}><ProductCard p={p} onOpen={setOpen} /></li>)}
              </ul>
            )}
          </div>
        </div>
      </section>}

      {/* 2 — COSMETICS */}
      {activeTab === "cosmetics" && <section id="cosmetics" className="mt-8 scroll-mt-28">
        <h2 className="text-2xl font-black">مستحضرات التجميل والعناية</h2>
        <p className="mt-1 text-sm font-medium text-muted">اضغط على أي منتج صغير ليتقدّم إلى المنتصف.</p>
        <div className="relative mt-4 max-w-md">
          <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-brand" />
          <label htmlFor="sq-q" className="sr-only">ابحث عن منتج</label>
          <input id="sq-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن منتج…" className="field !ps-11" />
        </div>
        <div className="mt-6">
          {cosm === null ? (
            <div className="skeleton mx-auto h-80 max-w-3xl !rounded-[1.75rem]" />
          ) : cosm.length === 0 ? (
            <EmptyState title="لا توجد منتجات مطابقة" text="جرّب كلمة بحث أخرى." />
          ) : (
            <>
              <CosmeticsShowcase items={cosm.slice(0, 12)} onOpen={setOpen} />
              {cosm.length > 0 && (
                <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {cosm.map((p) => <li key={p.id}><ProductCard p={p} onOpen={setOpen} light /></li>)}
                </ul>
              )}
            </>
          )}
        </div>
      </section>}

      {/* 3 — WHOLESALE MEDICINES (pharmacies only) */}
      {activeTab === "medicines" && isPharmacy && (
        <section id="medicines" className="mt-8 scroll-mt-28">
          <PharmacyMarket />
        </section>
      )}

      {open && <ProductModal product={open} onClose={() => setOpen(null)} onAdded={() => (setOpen(null), toast("أُضيف إلى السلة.", "success"))} />}
      {cartOpen && <CartModal onClose={() => setCartOpen(false)} onPlaced={() => setOrdersOpen(true)} />}
      {ordersOpen && <OrdersModal onClose={() => setOrdersOpen(false)} />}
    </div>
  );
}

function ProductCard({ p, onOpen, light }: { p: Product; onOpen: (p: Product) => void; light?: boolean }) {
  const off = isOffer(p);
  return (
    <div className={cn("overflow-hidden rounded-[1.5rem] bg-white", light ? "border border-navy/[0.07] shadow-soft" : "shadow-lift")}>
      <button type="button" onClick={() => onOpen(p)} className="block w-full text-start">
        <div className="relative grid aspect-[4/3] place-items-center bg-ice">
          {p.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.imageUrl} alt={p.name} loading="lazy" decoding="async" className="size-full object-cover" />
          ) : (
            <ShoppingBag className="size-10 text-brand/40" />
          )}
          {off && <span className="absolute start-3 top-3 rounded-full bg-rose-500 px-2.5 py-0.5 text-xs font-black text-white">خصم {discountPct(p).toLocaleString("ar-EG")}٪</span>}
        </div>
        <div className="p-4 text-navy">
          <span className="rounded-full bg-brand-mint px-2.5 py-0.5 text-[11px] font-extrabold text-brand-deep">{catLabel(p.category)}</span>
          <p className="mt-2 line-clamp-1 text-base font-black">{p.name}</p>
          <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-muted"><Store className="size-3.5" /> {p.pharmacy.name}</p>
          <p className="mt-3 text-lg font-black text-brand-deep">
            {money(unitPrice(p))} {off && <s className="ms-2 text-sm font-bold text-muted">{money(p.price)}</s>}
          </p>
          <p className="mt-1 text-[11px] font-bold text-muted">المتاح {p.quantity.toLocaleString("ar-EG")}{p.expiryDate ? ` · الصلاحية حتى ${p.expiryDate}` : ""}</p>
        </div>
      </button>
    </div>
  );
}

function ProductModal({ product: p, onClose, onAdded }: { product: Product; onClose: () => void; onAdded: () => void }) {
  const add = useCart((s) => s.add);
  const maxQty = Math.min(20, p.quantity);
  const [qty, setQty] = useState(1);
  const off = isOffer(p);
  return (
    <Modal open onClose={onClose} title={p.name} description={`${catLabel(p.category)} · ${p.pharmacy.name}`} size="md">
      <div className="space-y-3">
        {p.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.imageUrl} alt={p.name} className="max-h-56 w-full rounded-2xl object-cover" />
        )}
        {p.description && <p className="text-sm font-medium leading-relaxed text-muted">{p.description}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-ice p-3">
          <span className="text-lg font-black text-brand-deep">{money(unitPrice(p))} {off && <s className="ms-2 text-sm font-bold text-muted">{money(p.price)}</s>}</span>
          <span className="text-xs font-bold text-muted">{[p.pharmacy.district, p.pharmacy.area].filter(Boolean).join(" - ") || p.pharmacy.name}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <Stepper value={qty} min={1} max={maxQty} onChange={setQty} />
          <p className="text-xs font-bold text-muted">المتاح {p.quantity.toLocaleString("ar-EG")}</p>
        </div>
        <button
          type="button"
          onClick={() => (add({ productId: p.id, name: p.name, unitPrice: unitPrice(p), imageUrl: p.imageUrl, pharmacyName: p.pharmacy.name, maxQty }, qty), onAdded())}
          className="btn-primary w-full"
        >
          <ShoppingCart className="size-4" /> أضف إلى السلة · {money(unitPrice(p) * qty)}
        </button>
      </div>
    </Modal>
  );
}

function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-navy/10 bg-white p-1" role="group" aria-label="الكمية">
      <button type="button" aria-label="أنقص" disabled={value <= min} onClick={() => onChange(value - 1)} className="grid size-8 place-items-center rounded-lg hover:bg-ice disabled:opacity-40"><Minus className="size-4" /></button>
      <span className="min-w-8 text-center text-sm font-black" aria-live="polite">{value.toLocaleString("ar-EG")}</span>
      <button type="button" aria-label="زِد" disabled={value >= max} onClick={() => onChange(value + 1)} className="grid size-8 place-items-center rounded-lg hover:bg-ice disabled:opacity-40"><Plus className="size-4" /></button>
    </div>
  );
}

function CartModal({ onClose, onPlaced }: { onClose: () => void; onPlaced: () => void }) {
  const { lines, setQty, remove, clear, saveOrder } = useCart();
  const [form, setForm] = useState({ customerName: "", phone: "", address: "", notes: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ id: string; total: number } | null>(null);
  const total = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (form.customerName.trim().length < 2) er.customerName = "اكتب اسمك";
    const phone = normalizeEgPhone(form.phone);
    if (!/^01[0125]\d{8}$/.test(phone)) er.phone = "اكتب رقم موبايل مصري صحيحًا";
    if (form.address.trim().length < 3) er.address = "اكتب عنوان التسليم";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    setErr("");
    const r = await api<{ id: string; total: number }>("/api/souqak/orders", {
      method: "POST",
      json: { items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity })), customerName: form.customerName.trim(), phone, address: form.address.trim(), notes: form.notes.trim() || undefined },
    });
    setBusy(false);
    if (!r.ok) return setErr(errMsg(r.error));
    saveOrder({ code: r.data.id, phone, at: new Date().toISOString() });
    clear();
    setDone({ id: r.data.id, total: r.data.total });
  };

  return (
    <Modal open onClose={onClose} title="سلة المشتريات" size="md">
      {done ? (
        <div className="py-4 text-center" role="status">
          <CheckCircle2 className="mx-auto size-12 text-brand" />
          <p className="mt-3 text-lg font-black">تم تسجيل طلبك</p>
          <p className="mt-1 text-sm font-medium text-muted">رقم الطلب: <b dir="ltr" className="font-mono">{done.id}</b> · الإجمالي {money(done.total)}</p>
          <p className="mx-auto mt-2 max-w-sm text-xs font-semibold leading-relaxed text-muted">سيتواصل معك فريق دوانو لتأكيد الطلب ثم تُرسله الصيدلية إليك. تقدر تلغي الطلب خلال ٢٤ ساعة من «طلباتي».</p>
          <button type="button" onClick={() => (onClose(), onPlaced())} className="btn-primary mt-4">عرض طلباتي</button>
        </div>
      ) : lines.length === 0 ? (
        <EmptyState title="السلة فارغة" text="أضف منتجات من العروض أو من مستحضرات التجميل." />
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <ul className="divide-y divide-navy/5">
            {lines.map((l) => (
              <li key={l.productId} className="flex items-center gap-3 py-3">
                <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-ice">
                  {l.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={l.imageUrl} alt={l.name} className="size-full object-cover" />
                  ) : (
                    <ShoppingBag className="size-5 text-brand/40" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black">{l.name}</p>
                  <p className="text-xs font-semibold text-muted">{l.pharmacyName} · {money(l.unitPrice)} للقطعة</p>
                  <div className="mt-1 flex items-center gap-2">
                    <Stepper value={l.quantity} min={1} max={Math.min(20, l.maxQty)} onChange={(n) => setQty(l.productId, n)} />
                    <button type="button" onClick={() => remove(l.productId)} aria-label={`حذف ${l.name}`} className="grid size-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 className="size-4" /></button>
                  </div>
                </div>
                <p className="text-sm font-black text-brand-deep">{money(l.unitPrice * l.quantity)}</p>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between rounded-2xl bg-ice p-3 text-sm font-black">
            <span>الإجمالي</span>
            <span className="text-lg text-brand-deep">{money(total)}</span>
          </div>
          <div>
            <label htmlFor="o-name" className="mb-1 block text-xs font-extrabold text-muted">الاسم</label>
            <input id="o-name" className={cn("field", errors.customerName && "!border-rose-400")} value={form.customerName} onChange={(e) => set("customerName", e.target.value)} autoComplete="name" />
            <FieldError msg={errors.customerName} />
          </div>
          <div>
            <label htmlFor="o-phone" className="mb-1 block text-xs font-extrabold text-muted">رقم الموبايل</label>
            <input id="o-phone" dir="ltr" inputMode="tel" className={cn("field text-start", errors.phone && "!border-rose-400")} value={form.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" />
            <FieldError msg={errors.phone} />
          </div>
          <div>
            <label htmlFor="o-addr" className="mb-1 block text-xs font-extrabold text-muted">عنوان التسليم</label>
            <input id="o-addr" className={cn("field", errors.address && "!border-rose-400")} value={form.address} onChange={(e) => set("address", e.target.value)} />
            <FieldError msg={errors.address} />
          </div>
          <div>
            <label htmlFor="o-notes" className="mb-1 block text-xs font-extrabold text-muted">ملاحظات (اختياري)</label>
            <input id="o-notes" className="field" value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </div>
          {err && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{err}</p>}
          <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-70">
            {busy && <Loader2 className="size-4 animate-spin" />} تأكيد الطلب · {money(total)}
          </button>
          <p className="text-center text-[11px] font-semibold text-muted">لا يوجد دفع إلكتروني. الدفع عند الاستلام. يمكن إلغاء الطلب خلال ٢٤ ساعة فقط.</p>
        </form>
      )}
    </Modal>
  );
}

interface MyOrder {
  id: string;
  createdAt: string;
  status: "new" | "confirmed" | "delivered" | "cancelled";
  total: number;
  canCancel: boolean;
  cancelUntil: string;
  lines: { name: string; quantity: number; unitPrice: number; status: string }[];
}
const STATUS = { new: "قيد المراجعة", confirmed: "مؤكد", delivered: "تم التسليم", cancelled: "ملغي" } as const;
const TONE = { new: "bg-sky-50 text-sky-700", confirmed: "bg-brand-mint text-brand-deep", delivered: "bg-emerald-50 text-emerald-700", cancelled: "bg-rose-50 text-rose-700" } as const;

function OrdersModal({ onClose }: { onClose: () => void }) {
  const saved = useCart((s) => s.orders);
  const [phone, setPhone] = useState(saved[0]?.phone ?? "");
  const [orders, setOrders] = useState<MyOrder[] | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const p = normalizeEgPhone(phone);
    const codes = saved.filter((o) => o.phone === p).map((o) => o.code);
    if (!/^01[0125]\d{8}$/.test(p) || codes.length === 0) return setOrders([]);
    const r = await api<{ orders: MyOrder[] }>(`/api/souqak/orders/lookup?codes=${codes.join(",")}&phone=${p}`);
    setOrders(r.ok ? r.data.orders : []);
  }, [phone, saved]);
  useEffect(() => {
    if (phone) load();
    else setOrders([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancel = async (o: MyOrder) => {
    setBusy(o.id);
    setErr("");
    const r = await api("/api/souqak/orders/cancel", { method: "POST", json: { group: o.id, phone: normalizeEgPhone(phone) } });
    setBusy("");
    setConfirm("");
    if (!r.ok) setErr(errMsg(r.error));
    else toast("تم إلغاء الطلب.", "success");
    load();
  };

  const mine = useMemo(() => orders ?? [], [orders]);
  return (
    <Modal open onClose={onClose} title="طلباتي" description="اكتب رقم الموبايل الذي طلبت به لعرض طلباتك." size="md">
      <div className="space-y-4">
        <div className="flex gap-2">
          <div className="flex-1">
            <label htmlFor="m-phone" className="sr-only">رقم الموبايل</label>
            <input id="m-phone" dir="ltr" inputMode="tel" placeholder="01012345678" className="field text-start" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <button type="button" onClick={load} className="btn-primary !px-5">عرض</button>
        </div>
        {err && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{err}</p>}
        {orders === null ? (
          <div className="skeleton h-24 !rounded-2xl" />
        ) : mine.length === 0 ? (
          <EmptyState title="لا توجد طلبات" text="الطلبات التي أجريتها من هذا المتصفح تظهر هنا بعد كتابة رقمك." />
        ) : (
          <ul className="space-y-3">
            {mine.map((o) => (
              <li key={o.id} className="rounded-2xl border border-navy/[0.07] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p dir="ltr" className="font-mono text-sm font-black">{o.id}</p>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-extrabold", TONE[o.status])}>{STATUS[o.status]}</span>
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {o.lines.map((l, i) => (
                    <li key={i} className={cn("flex justify-between gap-3", l.status === "cancelled" && "text-muted line-through")}>
                      <span>{l.name} × {l.quantity.toLocaleString("ar-EG")}</span>
                      <span className="font-bold">{money(l.unitPrice * l.quantity)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-navy/5 pt-3">
                  <span className="text-sm font-black text-brand-deep">الإجمالي {money(o.total)}</span>
                  {o.canCancel ? (
                    confirm === o.id ? (
                      <span className="flex items-center gap-2 text-xs font-bold">
                        تأكيد الإلغاء؟
                        <button type="button" disabled={busy === o.id} onClick={() => cancel(o)} className="rounded-lg bg-rose-600 px-3 py-1.5 text-white disabled:opacity-60">نعم، إلغاء</button>
                        <button type="button" onClick={() => setConfirm("")} className="rounded-lg bg-ice px-3 py-1.5">رجوع</button>
                      </span>
                    ) : (
                      <button type="button" onClick={() => setConfirm(o.id)} className="btn-light !py-1.5 text-xs text-rose-600"><X className="size-3.5" /> إلغاء الطلب</button>
                    )
                  ) : (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-muted"><Clock className="size-3.5" /> {o.status === "cancelled" ? "تم الإلغاء" : o.status === "delivered" ? "تم التسليم" : "انتهت مهلة الإلغاء"}</span>
                  )}
                </div>
                {o.canCancel && <p className="mt-1 text-[11px] font-semibold text-muted">يمكن الإلغاء حتى {new Date(o.cancelUntil).toLocaleString("ar-EG")}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
