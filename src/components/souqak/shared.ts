export const CATEGORIES = [
  { id: "cosmetics", label: "مستحضرات التجميل" },
  { id: "skincare", label: "العناية بالبشرة" },
  { id: "haircare", label: "العناية بالشعر" },
  { id: "personal_care", label: "العناية الشخصية" },
] as const;
export const catLabel = (id: string) => (id === "medicine" ? "دواء" : CATEGORIES.find((c) => c.id === id)?.label ?? id);
export const money = (n: number) => `${Number(n).toLocaleString("ar-EG", { maximumFractionDigits: 2 })} ج.م`;
export interface Product {
  id: string;
  name: string;
  description: string | null;
  category: string;
  kind: "cosmetic" | "medicine";
  price: number;
  /** discounted price; when lower than price the product is an offer */
  offerPrice: number | null;
  quantity: number;
  expiryDate: string | null;
  imageUrl: string | null;
  pharmacy: { id: string; name: string; district: string; area: string };
}
/** What the customer pays. */
export const unitPrice = (p: Pick<Product, "price" | "offerPrice">) => (p.offerPrice != null && p.offerPrice < p.price ? p.offerPrice : p.price);
export const isOffer = (p: Pick<Product, "price" | "offerPrice">) => p.offerPrice != null && p.offerPrice < p.price;
export const discountPct = (p: Pick<Product, "price" | "offerPrice">) => (isOffer(p) ? Math.round((1 - (p.offerPrice as number) / p.price) * 100) : 0);
