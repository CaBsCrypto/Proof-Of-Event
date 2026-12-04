interface BrandMarkProps {
  className?: string;
}

/**
 * Geometric diamond lattice emblem inspired by BNB Chain visual precision.
 */
export function BrandMark({ className = 'w-6 h-6' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M16 3L21.5 8.5L19.1 10.9L16 7.8L12.9 10.9L10.5 8.5L16 3Z"
        fill="#F0B90B"
      />
      <path
        d="M16 29L10.5 23.5L12.9 21.1L16 24.2L19.1 21.1L21.5 23.5L16 29Z"
        fill="#F0B90B"
      />
      <path
        d="M3 16L8.5 10.5L10.9 12.9L7.8 16L10.9 19.1L8.5 21.5L3 16Z"
        fill="#F0B90B"
      />
      <path
        d="M29 16L23.5 21.5L21.1 19.1L24.2 16L21.1 12.9L23.5 10.5L29 16Z"
        fill="#F0B90B"
      />
      <rect
        x="16"
        y="11.5"
        width="6.36"
        height="6.36"
        transform="rotate(45 16 11.5)"
        fill="#F0B90B"
      />
    </svg>
  );
}
