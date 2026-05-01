// Tiny SVG sparkline for the admin metric cards. Stateless, server-renderable
// — no Framer needed; CSS handles the colour shift on hover from the parent.
// Pass 7 (or more) numbers; the chart auto-scales between min and max within
// a 4px top/bottom padding so flat-line series still read.
import * as React from "react";

export function Sparkline({
  series,
  className,
  width = 80,
  height = 22,
}: {
  series: number[];
  className?: string;
  width?: number;
  height?: number;
}) {
  if (series.length < 2) return null;
  const min = Math.min(...series);
  const max = Math.max(...series);
  const range = max - min || 1;
  const pad = 2;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const step = innerW / (series.length - 1);
  const points = series.map((v, i) => {
    const x = pad + i * step;
    const y = pad + innerH - ((v - min) / range) * innerH;
    return `${x},${y}`;
  });
  const path = `M ${points.join(" L ")}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={className}
      role="img"
      aria-label="Trend over the last 7 days"
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Last point dot, for a touch of life. */}
      <circle
        cx={pad + (series.length - 1) * step}
        cy={pad + innerH - ((series[series.length - 1] - min) / range) * innerH}
        r={1.6}
        fill="currentColor"
      />
    </svg>
  );
}
