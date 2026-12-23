"use client";

interface Coord {
  x: number;
  y: number;
  role: string;
}

const FORMATION_COORDS: Record<string, Coord[]> = {
  "4-3-3": [
    { x: 50, y: 90, role: "GK" },
    { x: 18, y: 72, role: "LB" },
    { x: 38, y: 75, role: "LCB" },
    { x: 62, y: 75, role: "RCB" },
    { x: 82, y: 72, role: "RB" },
    { x: 50, y: 56, role: "DM" },
    { x: 32, y: 44, role: "LCM" },
    { x: 68, y: 44, role: "RCM" },
    { x: 20, y: 24, role: "LW" },
    { x: 50, y: 18, role: "CF" },
    { x: 80, y: 24, role: "RW" },
  ],
  "4-2-3-1": [
    { x: 50, y: 90, role: "GK" },
    { x: 18, y: 72, role: "LB" },
    { x: 38, y: 75, role: "LCB" },
    { x: 62, y: 75, role: "RCB" },
    { x: 82, y: 72, role: "RB" },
    { x: 38, y: 56, role: "LDM" },
    { x: 62, y: 56, role: "RDM" },
    { x: 20, y: 34, role: "LW" },
    { x: 50, y: 36, role: "AM" },
    { x: 80, y: 34, role: "RW" },
    { x: 50, y: 17, role: "CF" },
  ],
  "3-4-2-1": [
    { x: 50, y: 90, role: "GK" },
    { x: 26, y: 75, role: "LCB" },
    { x: 50, y: 77, role: "CCB" },
    { x: 74, y: 75, role: "RCB" },
    { x: 15, y: 50, role: "LWB" },
    { x: 40, y: 54, role: "LCM" },
    { x: 60, y: 54, role: "RCM" },
    { x: 85, y: 50, role: "RWB" },
    { x: 35, y: 32, role: "LAM" },
    { x: 65, y: 32, role: "RAM" },
    { x: 50, y: 17, role: "CF" },
  ],
  "4-4-2": [
    { x: 50, y: 90, role: "GK" },
    { x: 18, y: 73, role: "LB" },
    { x: 38, y: 75, role: "LCB" },
    { x: 62, y: 75, role: "RCB" },
    { x: 82, y: 73, role: "RB" },
    { x: 18, y: 48, role: "LM" },
    { x: 40, y: 51, role: "LCM" },
    { x: 60, y: 51, role: "RCM" },
    { x: 82, y: 48, role: "RM" },
    { x: 38, y: 22, role: "LCF" },
    { x: 62, y: 22, role: "RCF" },
  ],
};

interface TacticalPitchCardProps {
  formation: string;
  caption: string;
  highlightRoles?: string[];
}

export function TacticalPitchCard({
  formation,
  caption,
  highlightRoles = [],
}: TacticalPitchCardProps) {
  const nodes = FORMATION_COORDS[formation] || FORMATION_COORDS["4-3-3"];
  const highlightSet = new Set(highlightRoles.map((r) => r.toUpperCase()));

  return (
    <div className="rounded-xl border border-line bg-card p-5 shadow-card">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-ink">{caption}</span>
        <span className="font-mono text-xs text-ink-muted tabular-nums">
          {formation}
        </span>
      </div>

      {/* Print-style architectural pitch diagram: warm paper, ink lines, half-space zones & burnt orange markers */}
      <div className="mt-3 overflow-hidden rounded-lg border border-line bg-[#F4EFE6]">
        <svg viewBox="0 0 100 105" className="h-64 w-full">
          {/* Subtle tactical half-space corridors in burnt orange wash */}
          <rect
            x="22"
            y="4"
            width="15"
            height="97"
            fill="rgba(184, 74, 28, 0.06)"
          />
          <rect
            x="63"
            y="4"
            width="15"
            height="97"
            fill="rgba(184, 74, 28, 0.06)"
          />

          {/* Crisp ink pitch boundaries */}
          <rect
            x="4"
            y="4"
            width="92"
            height="97"
            fill="none"
            stroke="rgba(31, 27, 22, 0.24)"
            strokeWidth="0.55"
          />
          <line
            x1="4"
            y1="52.5"
            x2="96"
            y2="52.5"
            stroke="rgba(31, 27, 22, 0.22)"
            strokeWidth="0.55"
          />
          <circle
            cx="50"
            cy="52.5"
            r="11"
            fill="none"
            stroke="rgba(31, 27, 22, 0.22)"
            strokeWidth="0.55"
          />
          <rect
            x="24"
            y="4"
            width="52"
            height="16"
            fill="none"
            stroke="rgba(31, 27, 22, 0.22)"
            strokeWidth="0.55"
          />
          <rect
            x="24"
            y="85"
            width="52"
            height="16"
            fill="none"
            stroke="rgba(31, 27, 22, 0.22)"
            strokeWidth="0.55"
          />

          {/* Positional tokens: burnt orange outfield markers, warm ink goalkeeper */}
          {nodes.map((pt) => {
            const isGK = pt.role === "GK";
            const isHighlighted =
              !isGK && (highlightSet.size === 0 || highlightSet.has(pt.role));
            return (
              <g key={pt.role} transform={`translate(${pt.x}, ${pt.y})`}>
                <circle
                  r="4.7"
                  fill={isHighlighted ? "#B84A1C" : "#1F1B16"}
                  stroke="#FDFBF7"
                  strokeWidth="0.8"
                />
                <text
                  y="1.15"
                  textAnchor="middle"
                  fontSize="3.0"
                  fontFamily="monospace"
                  fontWeight="500"
                  fill="#FDFBF7"
                >
                  {pt.role}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
