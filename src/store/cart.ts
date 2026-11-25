import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface CartLine {
  productId: string;
  name: string;
  /** price the customer pays (offer price when there is an offer) */
  unitPrice: number;
  imageUrl: string | null;
  pharmacyName: string;
  quantity: number;
  /** stock at the moment it was added; the server re-checks everything */
  maxQty: number;
}
export interface SavedOrder {
  code: string;
  phone: string;
  at: string;
}

interface CartState {
  lines: CartLine[];
  orders: SavedOrder[];
  add: (l: Omit<CartLine, "quantity">, qty?: number) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  saveOrder: (o: SavedOrder) => void;
}

/** Customer cart + the order codes they placed (kept in this browser only; the phone proves ownership on the server). */
export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      orders: [],
      add: (l, qty = 1) =>
        set((s) => {
          const cur = s.lines.find((x) => x.productId === l.productId);
          const q = Math.max(1, Math.min(l.maxQty, (cur?.quantity ?? 0) + qty, 20));
          return { lines: cur ? s.lines.map((x) => (x.productId === l.productId ? { ...x, ...l, quantity: q } : x)) : [...s.lines, { ...l, quantity: q }] };
        }),
      setQty: (productId, qty) => set((s) => ({ lines: s.lines.map((x) => (x.productId === productId ? { ...x, quantity: Math.max(1, Math.min(x.maxQty, 20, qty)) } : x)) })),
      remove: (productId) => set((s) => ({ lines: s.lines.filter((x) => x.productId !== productId) })),
      clear: () => set({ lines: [] }),
      saveOrder: (o) => set((s) => ({ orders: [o, ...s.orders.filter((x) => x.code !== o.code)].slice(0, 20) })),
    }),
    { name: "dwano-souqak-cart", version: 1 }
  )
);
