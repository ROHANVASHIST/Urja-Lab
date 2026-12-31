export interface UrjaLabLogoProps {
  /** Pixel size of the square emblem mark */
  size?: number;
  /** Show the 'Urja Lab' wordmark next to the icon */
  showWordmark?: boolean;
  /** Subtitle beneath wordmark (used sparingly, e.g. hero/about) */
  subtitle?: string;
  className?: string;
}

/**
 * Urja Lab geometric brand mark:
 * An isometric cutaway cube/hex representing 3D physical systems sliced open,
 * enclosing a dynamic energy flux chevron (cobalt -> teal).
 */
export function UrjaLabLogo({
  size = 28,
  showWordmark = true,
  subtitle,
  className = '',
}: UrjaLabLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="urja-grad-left" x1="6" y1="12" x2="20" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
          <linearGradient id="urja-grad-right" x1="20" y1="12" x2="34" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0D9488" />
            <stop offset="100%" stopColor="#0F766E" />
          </linearGradient>
          <linearGradient id="urja-grad-top" x1="8" y1="5" x2="32" y2="17" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#14B8A6" />
          </linearGradient>
        </defs>

        {/* Rounded subtle studio badge */}
        <rect width="40" height="40" rx="9" fill="#0F172A" />

        {/* Isometric hexagon outer cutaway frame */}
        <path d="M20 5.5L33 13V27L20 34.5L7 27V13L20 5.5Z" fill="#1E293B" stroke="#334155" strokeWidth="1" />

        {/* Top open cutaway facet */}
        <path d="M20 6.5L31.5 13.1L20 19.7L8.5 13.1L20 6.5Z" fill="url(#urja-grad-top)" opacity="0.92" />

        {/* Left cobalt solid face */}
        <path d="M8.5 13.8L19.4 20.1V32.8L8.5 26.5V13.8Z" fill="url(#urja-grad-left)" />

        {/* Right teal cutaway face */}
        <path d="M31.5 13.8L20.6 20.1V32.8L31.5 26.5V13.8Z" fill="url(#urja-grad-right)" />

        {/* Clean inner energy bolt / flux core bridging the cutaway */}
        <path
          d="M21.8 11.2L14.5 21.2H20.1L18.2 28.8L25.5 18.8H19.9L21.8 11.2Z"
          fill="#FFFFFF"
          stroke="#0F172A"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
      </svg>

      {showWordmark && (
        <span className="flex flex-col leading-none text-left">
          <span className="text-[16.5px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Urja <span className="text-blue-700">Lab</span>
          </span>
          {subtitle && (
            <span className="mt-0.5 text-[10px] font-medium tracking-wide text-slate-500 whitespace-nowrap">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
