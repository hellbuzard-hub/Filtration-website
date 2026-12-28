/** Made-up readings over one quarter: the week, then the pressure across the filter from 0 (none) to 1. */
const BEFORE = [
  [0, 0.28],
  [1, 0.3],
  [2, 0.32],
  [3, 0.34],
  [4, 0.37],
  [5, 0.42],
  [6, 0.5],
  [7, 0.6],
  [8, 0.71],
  [9, 0.8],
] as const;
const AFTER = [
  [9.6, 0.28],
  [11, 0.31],
  [13, 0.35],
] as const;
const CHANGE_POINT = 0.76;

const x = (week: number) => 12 + week * 27;
const y = (reading: number) => 226 - reading * 210;
const path = (points: readonly (readonly [number, number])[]) => points.map(([w, r]) => `${x(w)},${y(r)}`).join(" ");

/** One example of what a sensor changes: the filter loads up early, so we come early. */
export function FilterWatchChart() {
  return (
    <figure className="max-w-xl">
      <figcaption>
        <span className="block font-semibold">Pressure across one filter, week by week</span>
        <span className="block text-sm text-housing-500">Example readings, not from a customer</span>
      </figcaption>
      <svg
        viewBox="0 0 384 262"
        role="img"
        aria-label="An example. The pressure climbs from week 5 and passes the change point in week 9. We visit then, four weeks before the routine visit in week 13, and the pressure drops back to that of a clean filter."
        className="mt-4 w-full overflow-visible"
        fontSize="13"
      >
        <line x1="12" x2="372" y1="226" y2="226" stroke="var(--color-line)" />
        <line
          x1="12"
          x2="372"
          y1={y(CHANGE_POINT)}
          y2={y(CHANGE_POINT)}
          stroke="var(--color-sediment-700)"
          strokeDasharray="4 4"
        />
        <text x="12" y={y(CHANGE_POINT) - 8} fill="var(--color-housing)">
          Change point
        </text>
        <line
          x1={x(9.6)}
          x2={x(9.6)}
          y1={y(0.8)}
          y2="226"
          stroke="var(--color-clearwater)"
          strokeWidth="1"
          strokeDasharray="2 3"
        />
        <polyline
          points={path(BEFORE)}
          fill="none"
          stroke="var(--color-clearwater)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <polyline
          points={path(AFTER)}
          fill="none"
          stroke="var(--color-clearwater)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {([BEFORE[BEFORE.length - 1], AFTER[0]] as const).map(([w, r]) => (
          <circle
            key={w}
            cx={x(w)}
            cy={y(r)}
            r="5"
            fill="var(--color-clearwater)"
            stroke="var(--color-white)"
            strokeWidth="2"
          />
        ))}
        <text x={x(9.6) + 9} y={y(0.8) + 34} fontWeight="600" fill="var(--color-housing)">
          We come now
        </text>
        <text x={x(9.6) + 9} y={y(0.8) + 51} fill="var(--color-housing-500)">
          Clean filter in
        </text>
        <g fill="var(--color-housing-500)">
          <text x="12" y="246">
            Routine visit
          </text>
          <text x={x(5)} y="246" textAnchor="middle">
            Week 5
          </text>
          <text x="372" y="246" textAnchor="end">
            Next routine visit
          </text>
        </g>
      </svg>
    </figure>
  );
}
