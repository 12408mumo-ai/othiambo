interface LogoProps {
  dark?: boolean;
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}
const SIZES = { sm: 36, md: 40, lg: 48 } as const;

/** RAFNA's supplied mark, kept in its original proportions. */
export default function Logo({ dark = false, compact = false, size = 'md' }: LogoProps) {
  const px = SIZES[size];
  return (
    <span className="flex items-center gap-3" aria-label="RafnaStore, RAFNA INVESTMENTS administration">
      <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1" style={{ width: px, height: px }}>
        <img src="/icons/rafna-logo.png" alt="" className="h-full w-full object-contain" />
      </span>
      {!compact && <span className="leading-tight"><span className={`block font-display text-xl font-semibold tracking-wide ${dark ? 'text-white' : 'text-navy-900'}`}>RafnaStore</span><span className={`block text-[10px] font-medium tracking-[0.2em] uppercase ${dark ? 'text-champagne-300' : 'text-champagne-600'}`}>RAFNA INVESTMENTS</span></span>}
    </span>
  );
}
