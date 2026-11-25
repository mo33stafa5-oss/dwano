"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ShoppingBag, Store } from "lucide-react";
import { discountPct, isOffer, money, unitPrice, type Product } from "./shared";
import { cn } from "@/lib/utils";

const CARD_H = 300;

/**
 * Animated cosmetics stage: one product big in the middle, the others small underneath.
 * Every few seconds the next one glides to the centre while the current one shrinks back into the row.
 * Tap a small one to bring it to the centre, tap the centre one to open it.
 */
export default function CosmeticsShowcase({ items, onOpen }: { items: Product[]; onOpen: (p: Product) => void }) {
  const [order, setOrder] = useState<string[]>(() => items.map((p) => p.id));
  const [w, setW] = useState(1024);
  const paused = useRef(false);
  const reduced = useRef(false);

  // keep the order in sync when the product list changes (new/removed items)
  useEffect(() => {
    setOrder((o) => {
      const ids = items.map((p) => p.id);
      const kept = o.filter((id) => ids.includes(id));
      return [...kept, ...ids.filter((id) => !kept.includes(id))];
    });
  }, [items]);

  useEffect(() => {
    const onResize = () => setW(window.innerWidth);
    onResize();
    window.addEventListener("resize", onResize);
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => {
      if (paused.current || reduced.current || document.hidden) return;
      setOrder((o) => [...o.slice(1), o[0]]);
    }, 3200);
    return () => clearInterval(t);
  }, [items.length]);

  const byId = new Map(items.map((p) => [p.id, p]));
  const small = w < 640 ? 3 : 4;
  const spacing = w < 640 ? 122 : 168;
  const slotX = (k: number) => (k - (small + 1) / 2) * spacing; // k = 1..small

  const bring = (id: string) =>
    setOrder((o) => {
      const i = o.indexOf(id);
      return i <= 0 ? o : [...o.slice(i), ...o.slice(0, i)];
    });

  if (items.length === 0) return null;

  return (
    <div
      className="relative mx-auto w-full max-w-3xl"
      style={{ height: CARD_H + 36 + CARD_H * 0.52 }}
      onMouseEnter={() => (paused.current = true)}
      onMouseLeave={() => (paused.current = false)}
      onFocusCapture={() => (paused.current = true)}
      onBlurCapture={() => (paused.current = false)}
    >
      {order.map((id, slot) => {
        const p = byId.get(id);
        if (!p) return null;
        const isCenter = slot === 0;
        const inRow = slot >= 1 && slot <= small;
        const target = isCenter
          ? { x: 0, y: 0, scale: 1, opacity: 1 }
          : inRow
          ? { x: slotX(slot), y: CARD_H * 0.5 + 36 + CARD_H * 0.26, scale: 0.52, opacity: 1 }
          : { x: 0, y: CARD_H * 0.7, scale: 0.3, opacity: 0 };
        return (
          <motion.div
            key={id}
            initial={false}
            animate={target}
            transition={{ type: "spring", stiffness: 110, damping: 17, mass: 0.9 }}
            style={{ position: "absolute", left: "50%", top: 0, width: 270, height: CARD_H, marginLeft: -135, zIndex: isCenter ? 20 : 10 - Math.min(slot, 9), pointerEvents: isCenter || inRow ? "auto" : "none" }}
          >
            <button
              type="button"
              onClick={() => (isCenter ? onOpen(p) : bring(id))}
              aria-label={isCenter ? `عرض ${p.name}` : `تقديم ${p.name} إلى المنتصف`}
              className={cn("flex size-full flex-col overflow-hidden rounded-[1.75rem] border bg-white text-start transition-shadow", isCenter ? "border-brand/30 shadow-lift" : "border-navy/10 shadow-soft")}
            >
              <div className="relative grid h-40 shrink-0 place-items-center bg-ice">
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt={p.name} loading="lazy" className="size-full object-cover" />
                ) : (
                  <ShoppingBag className="size-12 text-brand/40" />
                )}
                {isOffer(p) && <span className="absolute start-3 top-3 rounded-full bg-rose-500 px-2.5 py-0.5 text-xs font-black text-white">خصم {discountPct(p).toLocaleString("ar-EG")}٪</span>}
              </div>
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <p className="line-clamp-1 text-lg font-black">{p.name}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-muted"><Store className="size-3.5" /> {p.pharmacy.name}</p>
                </div>
                <p className="text-xl font-black text-brand-deep">
                  {money(unitPrice(p))} {isOffer(p) && <s className="ms-2 text-sm font-bold text-muted">{money(p.price)}</s>}
                </p>
              </div>
            </button>
          </motion.div>
        );
      })}
    </div>
  );
}
