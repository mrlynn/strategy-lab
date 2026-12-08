/**
 * A tiny line chart with no axes, for a glance at a trend inside a card.
 * Plain SVG, so it draws on the server. Each series is a list of numbers on
 * the same days; all share one vertical scale so they can be compared.
 */
export function Sparkline({
  series,
  width = 160,
  height = 48,
  label,
}: {
  series: { values: number[]; color: string; dashed?: boolean }[];
  width?: number;
  height?: number;
  /** What the chart shows, for screen readers. */
  label: string;
}) {
  const all = series.flatMap((s) => s.values).filter(Number.isFinite);
  if (all.length < 2) return null;
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const pad = 2;
  const path = (values: number[]) =>
    values
      .map((v, i) => {
        const x = pad + (i / Math.max(1, values.length - 1)) * (width - 2 * pad);
        const y = pad + (1 - (v - min) / span) * (height - 2 * pad);
        return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join("");
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      style={{ display: "block", overflow: "visible" }}
    >
      {series.map((s, i) => (
        <path
          key={i}
          d={path(s.values)}
          fill="none"
          stroke={s.color}
          strokeWidth={s.dashed ? 1.25 : 2}
          strokeDasharray={s.dashed ? "3 3" : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
