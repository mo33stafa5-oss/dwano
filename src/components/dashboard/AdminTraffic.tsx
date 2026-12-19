"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, Flame, MousePointerClick, ShoppingBag, Users } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ChartBox, { CHART_COLORS } from "@/components/charts/ChartBox";
import { EmptyState, PageHeader, Panel, StatCard } from "./ui";
import { api, errMsg } from "@/lib/api";
import ErrorBoundary from "@/components/shared/ErrorBoundary";
import { cn } from "@/lib/utils";

interface Traffic {
  days: number;
  today: { visits: number; visitors: number; pageviews: number; orders: number };
  totals: { visits: number; visitors: number; pageviews: number; orders: number; avgVisitsPerDay: number; avgOrdersPerDay: number; returningVisitors: number; allVisitors: number; since: string | null };
  ordersByKind: { requests: number; souqak: number; b2b: number };
  daily: { day: string; visits: number; visitors: number; pageviews: number }[];
  hours: { visits: number[]; orders: number[] };
  weekdays: { visits: number[]; orders: number[] };
  topPages: { path: string; n: number }[];
  devices: { device: string; n: number }[];
  warnings?: string[];
}

const tip = { contentStyle: { borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 12 } };
const axis = { tick: { fontSize: 11, fill: "#64748B" }, tickLine: false, axisLine: false } as const;
const DOW = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const hourLabel = (h: number) => `${(h % 12 || 12).toLocaleString("ar-EG")} ${h < 12 ? "ص" : "م"}`;
const DEVICE: Record<string, string> = { mobile: "موبايل", desktop: "كمبيوتر", tablet: "تابلت" };
const PAGE: Record<string, string> = { "/": "الرئيسية", "/search": "البحث عن دواء", "/souqak": "سوقك", "/about": "من نحن", "/contact": "تواصل معنا", "/faq": "الأسئلة الشائعة", "/how-it-works": "كيف تعمل دوانو" };
const argmax = (a: number[]) => (a.some((n) => n > 0) ? a.indexOf(Math.max(...a)) : -1);

export default function AdminTraffic() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState<Traffic | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    const load = async () => {
      const r = await api<Traffic>(`/api/admin/traffic?days=${days}`);
      if (!live) return;
      if (r.ok) (setD(r.data), setErr(""));
      else setErr(errMsg(r.error));
    };
    load();
    // live counter; paused while the tab is hidden
    const t = setInterval(() => { if (!document.hidden) load(); }, 30_000);
    return () => (live = false, clearInterval(t));
  }, [days]);

  const hourData = useMemo(() => (d ? Array.from({ length: 24 }, (_, h) => ({ h: hourLabel(h), زيارات: d.hours?.visits?.[h] ?? 0, طلبات: d.hours?.orders?.[h] ?? 0 })) : []), [d]);
  const dowData = useMemo(() => (d ? DOW.map((name, i) => ({ name, زيارات: d.weekdays?.visits?.[i] ?? 0, طلبات: d.weekdays?.orders?.[i] ?? 0 })) : []), [d]);
  const dailyData = useMemo(() => (d ? (d.daily ?? []).map((x) => ({ ...x, label: x.day.slice(5) })) : []), [d]);

  if (!d && err) return <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm font-bold text-rose-700">{err}</p>;
  if (!d) return <div className="skeleton h-64 !rounded-[1.5rem]" />;

  const peakVisitHour = argmax(d.hours?.visits ?? []), peakOrderHour = argmax(d.hours?.orders ?? []);
  const peakVisitDow = argmax(d.weekdays?.visits ?? []), peakOrderDow = argmax(d.weekdays?.orders ?? []);
  const devices = d.devices ?? [], topPages = d.topPages ?? [];
  const deviceTotal = devices.reduce((s, x) => s + x.n, 0) || 1;
  const returningPct = d.totals.allVisitors ? Math.round((d.totals.returningVisitors / d.totals.allVisitors) * 100) : 0;
  const empty = d.totals.pageviews === 0;

  return (
    <>
      <PageHeader
        title="الزيارات والتحليلات"
        subtitle="عدّاد حقيقي لزوار الموقع (بدون بيانات شخصية)، ويتحدّث تلقائيًا كل ٣٠ ثانية. التوقيت بتوقيت القاهرة."
        actions={
          <div role="group" aria-label="المدة" className="inline-flex gap-1 rounded-xl bg-ice p-1">
            {[7, 30, 90].map((n) => (
              <button key={n} type="button" onClick={() => setDays(n)} aria-pressed={days === n} className={cn("rounded-lg px-3 py-1 text-xs font-extrabold", days === n ? "bg-brand text-white" : "text-muted")}>
                {n.toLocaleString("ar-EG")} يوم
              </button>
            ))}
          </div>
        }
      />

      {(err || (d.warnings?.length ?? 0) > 0) && (
        <p role="status" className="mb-4 rounded-2xl bg-amber-50 p-3 text-xs font-bold text-amber-800">
          {err ? `تعذّر تحديث الأرقام الآن (${err}) — المعروض آخر بيانات وصلت.` : `بعض الأرقام تعذّر حسابها مؤقتًا (${d.warnings!.join("، ")}) وباقي اللوحة سليمة.`}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="زيارات اليوم" value={d.today.visits} icon={Eye} />
        <StatCard label="زوار مختلفون اليوم" value={d.today.visitors} icon={Users} tone="sky" />
        <StatCard label="صفحات تم عرضها اليوم" value={d.today.pageviews} icon={MousePointerClick} tone="amber" />
        <StatCard label="طلبات اليوم" value={d.today.orders} icon={ShoppingBag} tone="rose" />
      </div>

      {empty && (
        <div className="mt-5">
          <EmptyState title="العدّاد بدأ للتو" text="تظهر الزيارات هنا فور دخول أول زائر للموقع، ولا يتم احتساب زيارات الإدارة والصيدليات داخل لوحاتهم." />
        </div>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ErrorBoundary label="متوسط الزيارات يوميًا ( يوم"><Panel title={`متوسط الزيارات يوميًا (${d.days.toLocaleString("ar-EG")} يوم)`}><p className="text-3xl font-black tabular-nums">{d.totals.avgVisitsPerDay.toLocaleString("ar-EG")}</p><p className="mt-1 text-xs font-semibold text-muted">إجمالي {d.totals.visits.toLocaleString("ar-EG")} زيارة · {d.totals.visitors.toLocaleString("ar-EG")} زائر</p></Panel></ErrorBoundary>
        <ErrorBoundary label="متوسط الطلبات يوميًا"><Panel title="متوسط الطلبات يوميًا"><p className="text-3xl font-black tabular-nums">{d.totals.avgOrdersPerDay.toLocaleString("ar-EG")}</p><p className="mt-1 text-xs font-semibold text-muted">إجمالي {d.totals.orders.toLocaleString("ar-EG")} طلب (أدوية {d.ordersByKind.requests.toLocaleString("ar-EG")} · سوقك {d.ordersByKind.souqak.toLocaleString("ar-EG")} · بين الصيدليات {d.ordersByKind.b2b.toLocaleString("ar-EG")})</p></Panel></ErrorBoundary>
        <ErrorBoundary label="أكثر ساعة دخولًا للموقع"><Panel title="أكثر ساعة دخولًا للموقع"><p className="flex items-center gap-2 text-3xl font-black"><Flame className="size-6 text-amber-500" />{peakVisitHour < 0 ? "—" : hourLabel(peakVisitHour)}</p><p className="mt-1 text-xs font-semibold text-muted">أكثر يوم: {peakVisitDow < 0 ? "—" : DOW[peakVisitDow]}</p></Panel></ErrorBoundary>
        <ErrorBoundary label="أكثر ساعة للطلبات"><Panel title="أكثر ساعة للطلبات"><p className="flex items-center gap-2 text-3xl font-black"><Flame className="size-6 text-rose-500" />{peakOrderHour < 0 ? "—" : hourLabel(peakOrderHour)}</p><p className="mt-1 text-xs font-semibold text-muted">أكثر يوم: {peakOrderDow < 0 ? "—" : DOW[peakOrderDow]}</p></Panel></ErrorBoundary>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <ErrorBoundary label="الزيارات يوميًا"><ChartBox title="الزيارات يوميًا" subtitle={`آخر ${d.days.toLocaleString("ar-EG")} يومًا`} height={280} note="بيانات فعلية">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="tv" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART_COLORS.brand} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={CHART_COLORS.brand} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="label" interval={Math.ceil(dailyData.length / 8) - 1} {...axis} />
              <YAxis allowDecimals={false} {...axis} />
              <Tooltip {...tip} />
              <Area type="monotone" dataKey="visits" name="زيارات" stroke={CHART_COLORS.brand} strokeWidth={3} fill="url(#tv)" />
              <Area type="monotone" dataKey="visitors" name="زوار مختلفون" stroke={CHART_COLORS.navy} strokeWidth={2} fill="none" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartBox></ErrorBoundary>
        <ErrorBoundary label="الأجهزة"><ChartBox title="الأجهزة" height={280} note="بيانات فعلية">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={devices.map((x) => ({ name: `${DEVICE[x.device] ?? x.device} (${Math.round((x.n / deviceTotal) * 100).toLocaleString("ar-EG")}٪)`, value: x.n }))} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                {devices.map((_, i) => <Cell key={i} fill={[CHART_COLORS.brand, CHART_COLORS.navy, CHART_COLORS.amber][i % 3]} />)}
              </Pie>
              <Tooltip {...tip} />
            </PieChart>
          </ResponsiveContainer>
        </ChartBox></ErrorBoundary>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <ErrorBoundary label="ساعات الذروة"><ChartBox title="ساعات الذروة" subtitle="الزيارات والطلبات حسب ساعة اليوم (مجمّعة، بتوقيت القاهرة)" height={300} note="تلقائي">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="h" interval={2} {...axis} />
              <YAxis allowDecimals={false} {...axis} />
              <Tooltip {...tip} />
              <Bar dataKey="زيارات" fill={CHART_COLORS.brand} radius={[6, 6, 0, 0]} />
              <Bar dataKey="طلبات" fill={CHART_COLORS.amber} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartBox></ErrorBoundary>
        <ErrorBoundary label="أيام الأسبوع"><ChartBox title="أيام الأسبوع" subtitle="الزيارات والطلبات حسب اليوم" height={300} note="تلقائي">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dowData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" {...axis} />
              <YAxis allowDecimals={false} {...axis} />
              <Tooltip {...tip} />
              <Bar dataKey="زيارات" fill={CHART_COLORS.brand} radius={[6, 6, 0, 0]} />
              <Bar dataKey="طلبات" fill={CHART_COLORS.amber} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartBox></ErrorBoundary>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <ErrorBoundary label="أكثر الصفحات زيارة"><Panel title="أكثر الصفحات زيارة">
          {topPages.length === 0 ? <p className="py-6 text-center text-sm font-semibold text-muted">لا توجد بيانات بعد.</p> : (
            <ul className="divide-y divide-navy/5">
              {topPages.map((p) => (
                <li key={p.path} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="font-bold">{PAGE[p.path] ?? p.path}</span>
                  <span className="font-black tabular-nums text-brand-deep">{p.n.toLocaleString("ar-EG")}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel></ErrorBoundary>
        <ErrorBoundary label="الزوار العائدون"><Panel title="الزوار العائدون">
          <p className="text-3xl font-black tabular-nums">{returningPct.toLocaleString("ar-EG")}٪</p>
          <p className="mt-1 text-xs font-semibold leading-relaxed text-muted">من الزوار في هذه الفترة سبق لهم زيارة الموقع قبل اليوم. كل متصفح يُحسب مرة واحدة (معرّف عشوائي مجهول، لا يتم تخزين عناوين IP أو أسماء).</p>
        </Panel></ErrorBoundary>
      </div>
    </>
  );
}
