interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = 'h-5 w-5' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 2.5L20.5 11L12 21.5L3.5 11L12 2.5Z"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="1.25"
      />
      <path
        d="M12 6.5V12M12 12L7.5 15.5M12 12L16.5 15.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
      <circle cx="12" cy="5.5" r="1.75" fill="currentColor" />
      <circle cx="7" cy="16" r="1.6" fill="currentColor" fillOpacity="0.85" />
      <circle cx="17" cy="16" r="1.6" fill="currentColor" fillOpacity="0.85" />
    </svg>
  );
}
