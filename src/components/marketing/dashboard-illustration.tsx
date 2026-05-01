// Inline SVG mock of the Knewtons dashboard, used in the hero. Moss + oat
// palette, white cards, gold highlights — no external assets.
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
        <linearGradient id="oat" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbf8ed" />
          <stop offset="100%" stopColor="#f0ead8" />
        </linearGradient>
        <linearGradient id="bar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#566445" />
          <stop offset="100%" stopColor="#3d4a35" />
        </linearGradient>
      </defs>

      {/* Frame */}
      <rect x="0" y="0" width="480" height="360" rx="16" fill="url(#oat)" />
      <rect x="12" y="12" width="456" height="336" rx="12" fill="#ffffff" stroke="#dcd4b8" />

      {/* Sidebar */}
      <rect x="12" y="12" width="84" height="336" rx="12" fill="#fbf8ed" />
      <rect x="22" y="22" width="64" height="20" rx="4" fill="#3d4a35" />
      <rect x="22" y="60" width="64" height="10" rx="3" fill="#dcd4b8" />
      <rect x="22" y="80" width="64" height="10" rx="3" fill="#dcd4b8" />
      <rect x="22" y="100" width="64" height="10" rx="3" fill="#dcd4b8" />
      <rect x="22" y="120" width="64" height="10" rx="3" fill="#d4c89e" />
      <rect x="22" y="140" width="64" height="10" rx="3" fill="#dcd4b8" />

      {/* Top bar */}
      <rect x="108" y="22" width="180" height="14" rx="4" fill="#1a1a1a" />
      <rect x="108" y="42" width="120" height="10" rx="3" fill="#7d735a" />

      {/* Metric cards */}
      {[108, 224, 340].map((x, i) => (
        <g key={x}>
          <rect x={x} y="68" width="108" height="64" rx="8" fill="#ffffff" stroke="#e8e0c8" />
          <rect x={x + 10} y="78" width="50" height="8" rx="2" fill="#566445" />
          <rect x={x + 10} y="94" width={[60, 48, 40][i]} height="22" rx="3" fill="#1a1a1a" />
          <circle cx={x + 96} cy="80" r="3.5" fill="#a89968" />
        </g>
      ))}

      {/* Chart card */}
      <rect x="108" y="148" width="224" height="184" rx="8" fill="#ffffff" stroke="#e8e0c8" />
      <rect x="120" y="160" width="100" height="10" rx="3" fill="#1a1a1a" />
      <rect x="120" y="176" width="64" height="8" rx="2" fill="#7d735a" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const x = 124 + i * 30;
        const heights = [60, 90, 70, 110, 80, 130, 100];
        const h = heights[i];
        const y = 320 - h;
        return <rect key={i} x={x} y={y} width="20" height={h} rx="3" fill="url(#bar)" />;
      })}

      {/* Side list card */}
      <rect x="340" y="148" width="108" height="184" rx="8" fill="#ffffff" stroke="#e8e0c8" />
      <rect x="350" y="160" width="60" height="10" rx="3" fill="#1a1a1a" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(0,${i * 36})`}>
          <circle cx="362" cy="194" r="8" fill="#e8dfc4" />
          <rect x="376" y="186" width="56" height="8" rx="2" fill="#1a1a1a" />
          <rect x="376" y="198" width="40" height="6" rx="2" fill="#7d735a" />
        </g>
      ))}

      {/* Accent dot */}
      <circle cx="450" cy="30" r="6" fill="#a89968" />
    </svg>
  );
}
