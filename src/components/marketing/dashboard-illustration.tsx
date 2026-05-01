// Inline SVG mock of the Knewtons dashboard, used in the hero. No external
// images — pure SVG so it renders crisp at any size and respects brand colours.
import * as React from "react";

export function DashboardIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 480 360"
      role="img"
      aria-label="Knewtons dashboard preview"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#eef2ff" />
          <stop offset="100%" stopColor="#ffffff" />
        </linearGradient>
        <linearGradient id="bar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4f46e5" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
      </defs>

      {/* Card frame */}
      <rect x="0" y="0" width="480" height="360" rx="16" fill="url(#bg)" />
      <rect x="12" y="12" width="456" height="336" rx="12" fill="#ffffff" stroke="#e2e8f0" />

      {/* Sidebar */}
      <rect x="12" y="12" width="84" height="336" rx="12" fill="#f8fafc" />
      <rect x="22" y="22" width="64" height="20" rx="4" fill="#4f46e5" />
      <rect x="22" y="60" width="64" height="10" rx="3" fill="#e2e8f0" />
      <rect x="22" y="80" width="64" height="10" rx="3" fill="#e2e8f0" />
      <rect x="22" y="100" width="64" height="10" rx="3" fill="#e2e8f0" />
      <rect x="22" y="120" width="64" height="10" rx="3" fill="#c7d2fe" />
      <rect x="22" y="140" width="64" height="10" rx="3" fill="#e2e8f0" />

      {/* Top bar */}
      <rect x="108" y="22" width="180" height="14" rx="4" fill="#0f172a" />
      <rect x="108" y="42" width="120" height="10" rx="3" fill="#94a3b8" />

      {/* Metric cards */}
      <g>
        <rect x="108" y="68" width="108" height="64" rx="8" fill="#ffffff" stroke="#e2e8f0" />
        <rect x="118" y="78" width="50" height="8" rx="2" fill="#4f46e5" />
        <rect x="118" y="94" width="60" height="22" rx="3" fill="#0f172a" />
      </g>
      <g>
        <rect x="224" y="68" width="108" height="64" rx="8" fill="#ffffff" stroke="#e2e8f0" />
        <rect x="234" y="78" width="50" height="8" rx="2" fill="#4f46e5" />
        <rect x="234" y="94" width="48" height="22" rx="3" fill="#0f172a" />
      </g>
      <g>
        <rect x="340" y="68" width="108" height="64" rx="8" fill="#ffffff" stroke="#e2e8f0" />
        <rect x="350" y="78" width="50" height="8" rx="2" fill="#4f46e5" />
        <rect x="350" y="94" width="40" height="22" rx="3" fill="#0f172a" />
      </g>

      {/* Chart card */}
      <rect x="108" y="148" width="224" height="184" rx="8" fill="#ffffff" stroke="#e2e8f0" />
      <rect x="120" y="160" width="100" height="10" rx="3" fill="#0f172a" />
      <rect x="120" y="176" width="64" height="8" rx="2" fill="#94a3b8" />
      {/* bars */}
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const x = 124 + i * 30;
        const heights = [60, 90, 70, 110, 80, 130, 100];
        const h = heights[i];
        const y = 320 - h;
        return <rect key={i} x={x} y={y} width="20" height={h} rx="3" fill="url(#bar)" />;
      })}

      {/* Side list card */}
      <rect x="340" y="148" width="108" height="184" rx="8" fill="#ffffff" stroke="#e2e8f0" />
      <rect x="350" y="160" width="60" height="10" rx="3" fill="#0f172a" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(0,${i * 36})`}>
          <circle cx="362" cy="194" r="8" fill="#e0e7ff" />
          <rect x="376" y="186" width="56" height="8" rx="2" fill="#0f172a" />
          <rect x="376" y="198" width="40" height="6" rx="2" fill="#94a3b8" />
        </g>
      ))}

      {/* Accent dot */}
      <circle cx="450" cy="30" r="6" fill="#f59e0b" />
    </svg>
  );
}
