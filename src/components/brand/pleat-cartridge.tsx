/**
 * The brand's signature graphic: a pleated cartridge whose pleats shade from
 * clean to loaded as the filter ages. `used` is 0..1. With `animate`, the
 * pleats load left to right once on page load (skipped for reduced motion).
 */
export function PleatCartridge({
  used,
  pleats = 22,
  animate = false,
  className = "",
}: {
  used: number;
  pleats?: number;
  animate?: boolean;
  className?: string;
}) {
  const loaded = Math.round(Math.min(1, Math.max(0, used)) * pleats);
  const w = 440;
  const pitch = (w - 40) / pleats;
  return (
    <svg
      viewBox={`0 0 ${w} 220`}
      className={className}
      role="img"
      aria-label={`Filter ${Math.round(used * 100)}% through its service life`}
    >
      <defs>
        <linearGradient id="pf-cap" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#1d3f4a" />
          <stop offset="1" stopColor="#0e2a33" />
        </linearGradient>
      </defs>
      <rect x="4" y="18" width={w - 8} height="184" rx="14" fill="#ffffff" stroke="#c9d6da" strokeWidth="2" />
      <rect x="4" y="18" width={w - 8} height="26" rx="12" fill="url(#pf-cap)" />
      <rect x="4" y="176" width={w - 8} height="26" rx="12" fill="url(#pf-cap)" />
      {Array.from({ length: pleats }, (_, i) => {
        const isLoaded = i < loaded;
        const x = 20 + i * pitch;
        return (
          <path
            key={i}
            d={`M${x} 50 L${x + pitch / 2} 170 L${x + pitch} 50`}
            fill="none"
            strokeWidth="3"
            strokeLinejoin="round"
            stroke={isLoaded ? "#b8892e" : "#3fbcb6"}
            className={animate && isLoaded ? "pleat-load" : undefined}
            style={animate && isLoaded ? { animationDelay: `${300 + i * 70}ms` } : undefined}
          />
        );
      })}
      <style>{`
        .pleat-load { animation: pleat-load 500ms ease-out both; }
        @keyframes pleat-load { from { stroke: #3fbcb6; } to { stroke: #b8892e; } }
      `}</style>
    </svg>
  );
}

/** Compact horizontal lifecycle meter: a row of fine pleats, loaded ones shaded. */
export function PleatMeter({ used, due }: { used: number; due: boolean }) {
  const pleats = 36;
  const loaded = Math.round(Math.min(1, Math.max(0, used)) * pleats);
  return (
    <div className="flex h-7 items-stretch justify-between" aria-hidden>
      {Array.from({ length: pleats }, (_, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full ${
            i < loaded ? (due ? "bg-sediment" : "bg-housing-500") : "bg-clearwater/40"
          }`}
        />
      ))}
    </div>
  );
}
