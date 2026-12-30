export const BRAND = 'Kestrel Ops'
export const DESCRIPTOR = 'Operations Dashboard'

export function Logomark({ className = 'h-8 w-8 shrink-0', id = 'kestrel-mark' }) {
  return (
    <svg viewBox="0 0 32 32" className={className} role="img" aria-label={BRAND}>
      <rect width="32" height="32" rx="8" fill={`url(#${id})`} />
      <path d="M9 21.5V14M16 21.5V9.5M23 21.5v-4.5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity="0.92" />
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D4834F" />
          <stop offset="1" stopColor="#91421F" />
        </linearGradient>
      </defs>
    </svg>
  )
}
