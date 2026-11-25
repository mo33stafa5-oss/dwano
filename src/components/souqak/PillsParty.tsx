"use client";

const PALETTE: [string, string][] = [
  ["#2BD9B0", "#ffffff"],
  ["#F59E0B", "#ffffff"],
  ["#EC4899", "#ffffff"],
  ["#3B82F6", "#ffffff"],
  ["#008F73", "#DDF8ED"],
];

/** Decorative: big capsules that dance, and small pills/tablets that rain down. Pure CSS, off for reduced-motion users. */
export default function PillsParty({ className = "" }: { className?: string }) {
  // deterministic (no Math.random) so server and client render the same markup
  const rain = Array.from({ length: 16 }, (_, i) => ({
    left: `${(i * 37 + 5) % 96}%`,
    delay: `${-((i * 0.83) % 6).toFixed(2)}s`,
    dur: `${(4.6 + (i % 5) * 0.7).toFixed(1)}s`,
    tab: i % 3 === 0,
    pal: PALETTE[i % PALETTE.length],
    rot: (i * 47) % 90,
  }));
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {rain.map((p, i) => (
        <span key={i} className="pill-fall" style={{ left: p.left, animationDelay: p.delay, animationDuration: p.dur }}>
          <span className={p.tab ? "pill-tab block" : "pill-cap block"} style={{ ["--c1" as string]: p.pal[0], ["--c2" as string]: p.pal[1], transform: `scale(${p.tab ? 0.8 : 0.55}) rotate(${p.rot}deg)` }} />
        </span>
      ))}
      <div className="absolute bottom-3 start-4 hidden items-end gap-5 sm:flex">
        {[0, 1, 2].map((i) => (
          <span key={i} className="pill-dance block" style={{ animationDelay: `${i * 0.28}s` }}>
            <span className="pill-cap block" style={{ ["--c1" as string]: PALETTE[(i + 1) % 5][0], ["--c2" as string]: PALETTE[(i + 1) % 5][1], transform: `scale(1.35)` }} />
          </span>
        ))}
      </div>
      <div className="absolute bottom-3 end-4 hidden items-end gap-5 sm:flex">
        {[0, 1].map((i) => (
          <span key={i} className="pill-dance block" style={{ animationDelay: `${0.14 + i * 0.3}s` }}>
            <span className="pill-tab block" style={{ ["--c1" as string]: PALETTE[(i + 2) % 5][0], transform: `scale(1.5)` }} />
          </span>
        ))}
      </div>
    </div>
  );
}
