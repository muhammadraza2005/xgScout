"use client";

export type FloorTone = "teal" | "gold" | "coral";

/**
 * Dotted halftone floor strip anchored at the bottom of a card or stage.
 */
export function HalftoneFloor({
  tone = "teal",
  heightClass = "h-12",
}: {
  tone?: FloorTone;
  heightClass?: string;
}) {
  const toneClass =
    tone === "gold"
      ? "halftone-gold"
      : tone === "coral"
      ? "halftone-coral"
      : "halftone-teal";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 bottom-0 ${heightClass} halftone-floor ${toneClass}`}
    />
  );
}

/**
 * Signature typographic pairing: one thin Urbanist line + one chunky Bungee keyword.
 */
export function ReelHeadline({
  kicker,
  thinLead,
  keyword,
  keywordAccent = "ink",
  subtitle,
  rightMeta,
}: {
  kicker: string;
  thinLead: string;
  keyword: string;
  keywordAccent?: "ink" | "teal" | "coral";
  subtitle?: string;
  rightMeta?: React.ReactNode;
}) {
  const kwColor =
    keywordAccent === "teal"
      ? "text-teal-dark"
      : keywordAccent === "coral"
      ? "text-coral-dark"
      : "text-ink";

  return (
    <header className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet px-6 pt-5 pb-6 shadow-sheet">
      <HalftoneFloor tone={keywordAccent === "coral" ? "coral" : "teal"} heightClass="h-9" />
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="font-mono text-xs text-ink-muted">{kicker}</div>
          <h1 className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 leading-[1.1]">
            <span className="font-sans text-[26px] font-light tracking-normal text-ink sm:text-[32px]">
              {thinLead}
            </span>
            <span
              className={`font-display text-[26px] tracking-normal sm:text-[34px] ${kwColor}`}
            >
              {keyword}
            </span>
          </h1>
          {subtitle && (
            <p className="mt-2 max-w-2xl text-[14px] font-normal leading-5 text-ink-soft">
              {subtitle}
            </p>
          )}
        </div>
        {rightMeta && <div className="relative z-10">{rightMeta}</div>}
      </div>
    </header>
  );
}

/**
 * Small purposeful props from the reel world: Trophy (top target / winner) or Rain Cloud (risk / trigger).
 */
export function TrophyProp({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      aria-label="Priority trophy"
      fill="none"
    >
      <path
        d="M10 6h12v7a6 6 0 0 1-12 0V6Z"
        fill="#D9AE45"
        stroke="#232126"
        strokeWidth="1.8"
      />
      <path
        d="M10 8H6.5a2.5 2.5 0 0 0 0 5H10M22 8h3.5a2.5 2.5 0 0 1 0 5H22"
        stroke="#232126"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M16 19v5M11 25h10"
        stroke="#232126"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RainCloudProp({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      aria-label="Risk cloud"
      fill="none"
    >
      <path
        d="M10.5 20h11a4.5 4.5 0 0 0 .6-8.96A6 6 0 0 0 10.3 9.5 4.5 4.5 0 0 0 10.5 20Z"
        fill="#ECEAEE"
        stroke="#232126"
        strokeWidth="1.8"
      />
      <path
        d="M12 23.5 10.8 27M16.5 23.5 15.3 27M21 23.5 19.8 27"
        stroke="#E8655A"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

/**
 * Gold-outlined player cut-out SVG silhouette inside a slightly tilted gold-framed card
 * grounded on a halftone floor, with outlined readable caption.
 */
export function PlayerCutoutCard({
  playerName,
  squad,
  role,
  metricBadge,
  floorTone = "gold",
  tilt = "left",
  prop = "none",
  compact = false,
}: {
  playerName: string;
  squad: string;
  role?: string | null;
  metricBadge?: string;
  floorTone?: FloorTone;
  tilt?: "left" | "right" | "none";
  prop?: "trophy" | "rain" | "none";
  compact?: boolean;
}) {
  const tiltClass =
    tilt === "left"
      ? "-rotate-[1.2deg]"
      : tilt === "right"
      ? "rotate-[1.2deg]"
      : "";
  const initials = getInitials(playerName);
  const surname = playerName.trim().split(/\s+/).slice(-1)[0] || playerName;

  const isAttacker =
    (role || "").toLowerCase().includes("wing") ||
    (role || "").toLowerCase().includes("forward") ||
    (role || "").toLowerCase().includes("striker") ||
    (role || "").includes("FW");

  return (
    <div
      className={`relative overflow-hidden rounded-xl border-2 border-gold bg-paper-sheet shadow-cardGold ${tiltClass} ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <HalftoneFloor
        tone={floorTone}
        heightClass={compact ? "h-12" : "h-16"}
      />

      {/* Top corner role & optional prop */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <span className="rounded bg-paper px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
          {role || "Starter"}
        </span>
        {prop === "trophy" && <TrophyProp className="h-6 w-6 shrink-0" />}
        {prop === "rain" && <RainCloudProp className="h-6 w-6 shrink-0" />}
      </div>

      {/* Die-cut footballer silhouette with thick Gold (#D9AE45) cut-out contour */}
      <div className="relative z-10 mx-auto mt-1 flex items-center justify-center">
        <svg
          viewBox="0 0 120 116"
          className={compact ? "h-24 w-24" : "h-32 w-32"}
          aria-label={`${playerName} gold-outlined cut-out`}
        >
          {/* Outer Gold Cut-Out Sticker Halo */}
          <g
            stroke="#D9AE45"
            strokeWidth="7"
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="#D9AE45"
          >
            <circle cx="60" cy="24" r="12" />
            {isAttacker ? (
              <path d="M40 42c6-4 34-4 40 0l12 18-9 6-8-10-4 22 15 24-10 5-14-21-14 21-10-5 13-24-3-22-9 10-9-6 10-18Z" />
            ) : (
              <path d="M42 41c7-4 29-4 36 0l10 20-9 5-6-11-3 23 11 25-10 4-11-22-11 22-10-4 11-25-3-23-6 11-9-5 10-20Z" />
            )}
            <circle cx="90" cy="103" r="6.5" />
          </g>

          {/* Inner Ink Black Player Cut-Out Fill */}
          <g fill="#232126">
            <circle cx="60" cy="24" r="11" />
            {isAttacker ? (
              <path d="M40 42c6-4 34-4 40 0l12 18-9 6-8-10-4 22 15 24-10 5-14-21-14 21-10-5 13-24-3-22-9 10-9-6 10-18Z" />
            ) : (
              <path d="M42 41c7-4 29-4 36 0l10 20-9 5-6-11-3 23 11 25-10 4-11-22-11 22-10-4 11-25-3-23-6 11-9-5 10-20Z" />
            )}
          </g>

          {/* Kit collar & diagonal sash in Teal or Coral */}
          <path
            d="M49 41h22l-4 25H53l-4-25Z"
            fill={
              floorTone === "coral"
                ? "#E8655A"
                : floorTone === "teal"
                ? "#2F9C7D"
                : "#2F9C7D"
            }
            opacity="0.9"
          />

          {/* Football at boots */}
          <circle
            cx="90"
            cy="103"
            r="5.8"
            fill="#ECEAEE"
            stroke="#232126"
            strokeWidth="1.8"
          />

          {/* Jersey Monogram */}
          <text
            x="60"
            y="58"
            textAnchor="middle"
            fontFamily="Bungee, sans-serif"
            fontSize="11"
            fill="#ECEAEE"
          >
            {initials}
          </text>
        </svg>
      </div>

      {/* Outlined Caption Over Cut-Out & Halftone Floor */}
      <div className="relative z-10 -mt-2 text-center">
        <div
          className={`caption-outlined truncate font-display tracking-normal ${
            compact ? "text-xs" : "text-sm"
          }`}
        >
          {surname}
        </div>
        <div className="caption-outlined text-xs font-medium">{squad}</div>
        {metricBadge && (
          <div className="mt-1.5 inline-block rounded border border-ink/20 bg-paper px-2 py-0.5 font-mono text-[11px] font-medium text-ink tabular-nums">
            {metricBadge}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Strictly Black & White vertical-line reaction block (per palette rule: B&W for reaction photos only).
 */
export function AnalystReactionStrip({
  label,
  verdictTitle,
  notes,
  hasWarning = false,
}: {
  label: string;
  verdictTitle: string;
  notes: string[];
  hasWarning?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-ink/20 bg-paper-sheet p-4 sm:flex-row sm:items-center">
      {/* Monochrome B&W Reaction Frame with Vertical Lines */}
      <div className="bw-vertical-lines relative flex h-20 w-24 shrink-0 items-end justify-center overflow-hidden rounded-lg border border-ink">
        <svg
          viewBox="0 0 80 72"
          className="h-18 w-20"
          aria-label="Sporting director monochrome reaction portrait"
        >
          {/* High-contrast B&W coach/director bust */}
          <circle cx="40" cy="24" r="12" fill="#232126" />
          <path
            d="M16 70c2-17 13-26 24-26s22 9 24 26H16Z"
            fill="#232126"
          />
          {/* Tactician lapel collar in off-white */}
          <path d="M33 45 40 58 47 45" fill="#ECEAEE" />
          {/* Glasses detail */}
          <rect
            x="32"
            y="21"
            width="6.5"
            height="4"
            rx="1"
            stroke="#ECEAEE"
            strokeWidth="1.2"
            fill="none"
          />
          <rect
            x="41.5"
            y="21"
            width="6.5"
            height="4"
            rx="1"
            stroke="#ECEAEE"
            strokeWidth="1.2"
            fill="none"
          />
        </svg>
        <span className="caption-outlined absolute bottom-1 left-1.5 font-mono text-[10px] font-medium">
          {label}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-ink">{verdictTitle}</span>
          {hasWarning && <RainCloudProp className="h-5 w-5" />}
        </div>
        <ul className="mt-1.5 space-y-1 text-[13px] leading-5 text-ink-soft">
          {notes.map((n, idx) => (
            <li key={idx}>• {n}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
