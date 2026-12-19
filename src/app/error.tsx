"use client";

/** Route-level safety net: an error in one page shows a retry card instead of a blank screen. */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  console.error(error);
  return (
    <div role="alert" className="mx-auto my-24 max-w-md rounded-3xl border border-navy/10 bg-white p-8 text-center shadow-soft">
      <p className="text-lg font-black">حصلت مشكلة أثناء تحميل الصفحة</p>
      <p className="mt-2 text-sm font-semibold text-muted">باقي الموقع شغّال. جرّب مرة تانية.</p>
      <button type="button" onClick={reset} className="mt-5 rounded-xl bg-brand px-5 py-2 text-sm font-extrabold text-white">إعادة المحاولة</button>
    </div>
  );
}
