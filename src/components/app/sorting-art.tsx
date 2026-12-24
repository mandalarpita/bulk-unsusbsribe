const TRAYS = [
  { x: 40, fill: "var(--lilac)" },
  { x: 160, fill: "var(--butter)" },
  { x: 280, fill: "var(--sky)" },
];
// Which tray each envelope lands in, how high in the pile, and where it falls from.
const ENVELOPES = [
  { tray: 1, level: 0, from: "-40px", turn: "-30deg" },
  { tray: 0, level: 0, from: "70px", turn: "24deg" },
  { tray: 2, level: 0, from: "-90px", turn: "-18deg" },
  { tray: 1, level: 1, from: "50px", turn: "32deg" },
  { tray: 0, level: 1, from: "110px", turn: "-26deg" },
  { tray: 1, level: 2, from: "-20px", turn: "16deg" },
  { tray: 2, level: 1, from: "-60px", turn: "28deg" },
];

/** Mail falling into three trays. Purely decorative. */
export function SortingArt({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 420 300" className={className}>
      {ENVELOPES.map(({ tray, level, from, turn }, i) => (
        <g key={i} transform={`translate(${TRAYS[tray].x + 14} ${186 - level * 30})`}>
          <g
            className="sort-in"
            style={{ "--from": from, "--turn": turn, animationDelay: `${i * 0.22}s` } as React.CSSProperties}
          >
            <rect width="72" height="48" rx="8" fill="#fff" stroke="#6b6b76" strokeWidth="2" />
            <path d="M4 7l32 23L68 7" fill="none" stroke="#6b6b76" strokeWidth="2" strokeLinejoin="round" />
          </g>
        </g>
      ))}
      {TRAYS.map(({ x, fill }) => (
        <path
          key={x}
          d={`M${x} 206h100v52a18 18 0 0 1-18 18h-64a18 18 0 0 1-18-18z`}
          fill={fill}
          stroke="#6b6b76"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
