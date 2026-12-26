import { useId } from 'react';

interface UdamoLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

/**
 * Upgraded student-friendly UDAMO emblem:
 * A sculpted deep-forest crest framing a geometric open book that forms the letter "U",
 * with a rising golden leaf-flame beacon symbolizing curiosity and breakthrough understanding.
 */
export function UdamoLogo({
  compact = false,
  size = 'md',
  showTagline = false,
}: UdamoLogoProps) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const iconSize = size === 'sm' ? 30 : size === 'lg' ? 46 : 36;
  const textSize =
    size === 'sm'
      ? 'text-[17px]'
      : size === 'lg'
        ? 'text-[26px]'
        : 'text-[20px]';
  const gradId = `udamo-crest-grad-${rawId}`;
  const leafId = `udamo-gold-grad-${rawId}`;

  return (
    <span className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5"
        style={{ filter: 'drop-shadow(0 2px 6px rgba(35, 70, 56, 0.18))' }}
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2E5D4A" />
            <stop offset="100%" stopColor="#1B392D" />
          </linearGradient>
          <linearGradient id={leafId} x1="16" y1="6" x2="25" y2="23" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F0D898" />
            <stop offset="100%" stopColor="#C6A96B" />
          </linearGradient>
        </defs>

        {/* Rounded Crest */}
        <rect x="1" y="1" width="38" height="38" rx="11" fill={`url(#${gradId})`} />
        <rect
          x="1.75"
          y="1.75"
          width="36.5"
          height="36.5"
          rx="10.25"
          stroke="#A8BDA5"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />

        {/* Subtle Inner Orbit Ring */}
        <path
          d="M11 10.5C13.5 8 16.6 6.8 20 6.8"
          stroke="#DCE9DC"
          strokeOpacity="0.32"
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* Left & Right Open-Book Pages forming the "U" cradle */}
        <path
          d="M9.5 15.5C9.5 14.3 10.5 13.4 11.7 13.7C14.7 14.4 17.5 16.1 19.3 18.6V30.5C15.9 29.8 12.1 27.6 10.3 23.7C9.7 22.4 9.5 21.1 9.5 19.8V15.5Z"
          fill="#F7F6EF"
        />
        <path
          d="M30.5 15.5C30.5 14.3 29.5 13.4 28.3 13.7C25.3 14.4 22.5 16.1 20.7 18.6V30.5C24.1 29.8 27.9 27.6 29.7 23.7C30.3 22.4 30.5 21.1 30.5 19.8V15.5Z"
          fill="#DCE9DC"
        />

        {/* Bottom spine arc completing the bold "U" */}
        <path
          d="M12.5 26.8C14.3 29.7 17 31.3 20 31.3C23 31.3 25.7 29.7 27.5 26.8"
          stroke="#F7F6EF"
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Golden Rising Insight Flame / Leaf Beacon */}
        <path
          d="M20 7.2C20 7.2 25.6 11.9 25.6 16.8C25.6 20 23.1 22.4 20 22.4C16.9 22.4 14.4 20 14.4 16.8C14.4 11.9 20 7.2 20 7.2Z"
          fill={`url(#${leafId})`}
        />
        {/* Inner stem vein for sharpness */}
        <path
          d="M20 11.8V19.6"
          stroke="#234638"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
        {/* Bright spark dot */}
        <circle cx="29.5" cy="9.5" r="1.75" fill="#F0D898" />
      </svg>

      {!compact && (
        <span className="inline-flex flex-col leading-none">
          <span
            className={`${textSize} font-bold tracking-[0.04em] text-[var(--ud-text)] inline-flex items-baseline`}
          >
            <span>UD</span>
            <span className="text-[var(--ud-primary)]">A</span>
            <span>MO</span>
            <span
              aria-hidden="true"
              className="inline-block w-1.5 h-1.5 rounded-full ml-0.5 mb-0.5"
              style={{ backgroundColor: 'var(--ud-gold)' }}
            />
          </span>
          {showTagline && (
            <span className="text-[11px] font-medium tracking-[0.02em] text-[var(--ud-text-muted)] mt-1">
              Don&apos;t just watch. Understand.
            </span>
          )}
        </span>
      )}
    </span>
  );
}
