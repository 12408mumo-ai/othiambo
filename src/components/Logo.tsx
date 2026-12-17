interface LogoProps {
  /** Inverts the wordmark for dark backgrounds (sidebar). */
  dark?: boolean;
  /** Hide the wordmark, show only the mark (mobile top bar). */
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = { sm: 9, md: 10, lg: 12 } as const;

/**
 * The RAFNA INVESTMENTS logo, reproduced exactly as it appears on the public
 * website (src/components/Logo.tsx) — do not redesign or distort it.
 */
export default function Logo({ dark = false, compact = false, size = 'md' }: LogoProps) {
  const px = SIZES[size];
  return (
    <span className="flex items-center gap-3" aria-label="Rafna Investment">
      <svg
        viewBox="0 0 64 64"
        role="img"
        aria-label="Rafna Investment logo"
        className="shrink-0"
        style={{ width: `${px * 4}px`, height: `${px * 4}px` }}
      >
        <rect width="64" height="64" rx="12" fill="#122216" />
        <rect x="6" y="6" width="52" height="52" rx="8" fill="none" stroke="#b08d57" strokeWidth="1.6" />
        <text
          x="32"
          y="42"
          textAnchor="middle"
          fontSize="30"
          fontWeight="600"
          fill="#c9a86a"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          R
        </text>
      </svg>
      {!compact && (
        <span className="leading-tight">
          <span
            className={`block font-display text-xl font-semibold tracking-wide ${dark ? 'text-white' : 'text-navy-900'}`}
          >
            Rafna
          </span>
          <span
            className={`block text-[10px] font-medium tracking-[0.34em] uppercase ${
              dark ? 'text-champagne-300' : 'text-champagne-600'
            }`}
          >
            Investment
          </span>
        </span>
      )}
    </span>
  );
}
