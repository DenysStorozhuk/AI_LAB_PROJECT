"use client";

/**
 * Full POLE emblem: waveform (voice input) + checklist (structured output)
 * side by side in a rounded accent badge — the two halves of what the
 * product actually does. SVG so it stays crisp at any size.
 */
export function PolLogo({ size = 34 }: { size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-xl bg-accent"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 44 44" width={size * 0.72} height={size * 0.72} fill="none" aria-hidden="true">
        {/* waveform */}
        <rect x="4" y="16" width="3" height="12" rx="1.5" fill="white" />
        <rect x="9" y="10" width="3" height="24" rx="1.5" fill="white" />
        <rect x="14" y="13" width="3" height="18" rx="1.5" fill="white" />
        <rect x="19" y="18" width="3" height="8" rx="1.5" fill="white" />

        {/* checklist */}
        <rect x="27" y="10" width="6" height="6" rx="1.5" stroke="white" strokeWidth="1.4" />
        <path
          d="M28.4 13.1l1.3 1.3 2.6-2.6"
          stroke="white"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1="36" y1="13" x2="42" y2="13" stroke="white" strokeWidth="1.6" strokeLinecap="round" />

        <rect x="27" y="19" width="6" height="6" rx="1.5" stroke="white" strokeWidth="1.4" />
        <line x1="36" y1="22" x2="42" y2="22" stroke="white" strokeWidth="1.6" strokeLinecap="round" />

        <rect x="27" y="28" width="6" height="6" rx="1.5" stroke="white" strokeWidth="1.4" />
        <line x1="36" y1="31" x2="42" y2="31" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </div>
  );
}
