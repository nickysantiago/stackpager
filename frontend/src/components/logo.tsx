export function LogoMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M2 7.5A4.5 4.5 0 0 1 6.5 3h11A4.5 4.5 0 0 1 22 7.5v9a4.5 4.5 0 0 1-4.5 4.5h-11A4.5 4.5 0 0 1 2 16.5z"
        className="fill-ink"
      />
      <rect x="5" y="6" width="14" height="7" rx="1.5" className="fill-canvas" />
      <path d="M7.5 9.5h6" className="stroke-clear" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="7.5" cy="17" r="1.35" className="fill-canvas" />
      <circle cx="12" cy="17" r="1.35" className="fill-canvas" />
      <circle cx="16.5" cy="17" r="1.35" className="fill-clear" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight">
      <LogoMark />
      Stackpager
    </span>
  );
}
