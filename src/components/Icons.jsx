// Consistent minimal stroke SVG icon kit (24x24 viewBox, uniform 1.85 stroke weight).
// Replaces ad-hoc symbols and ensures crisp alignment, accessibility and high-contrast clarity.

function Svg({ size = 16, className = '', label, children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `ico ${className}` : 'ico'}
      aria-hidden={label ? undefined : 'true'}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      {children}
    </svg>
  );
}

export const IconShield = (p) => (
  <Svg {...p}>
    <path d="M12 2 20 6v6c0 5-3.4 9.2-8 10-4.6-.8-8-5-8-10V6l8-4Z" />
  </Svg>
);

export const IconCard = (p) => (
  <Svg {...p}>
    <rect x="2" y="5" width="20" height="14" rx="2" />
    <path d="M2 10h20" />
    <path d="M6 15h4" />
  </Svg>
);

export const IconContactless = (p) => (
  <Svg {...p}>
    <path d="M6 8.5a6.5 6.5 0 0 1 0 7" />
    <path d="M10 6.5a9.5 9.5 0 0 1 0 11" />
    <path d="M14 4.5a12.5 12.5 0 0 1 0 15" />
    <path d="M18 3a15 15 0 0 1 0 18" />
  </Svg>
);

export const IconQr = (p) => (
  <Svg {...p}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h1M20 14h1" />
  </Svg>
);

export const IconCash = (p) => (
  <Svg {...p}>
    <rect x="2" y="6" width="20" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6 12h.01M18 12h.01" />
  </Svg>
);

export const IconReceipt = (p) => (
  <Svg {...p}>
    <path d="M5 3v18l2.5-1.5L10 21l2-1.5L14 21l2.5-1.5L19 21V3H5Z" />
    <path d="M8 8h8M8 12h8M8 16h5" />
  </Svg>
);

export const IconEye = (p) => (
  <Svg {...p}>
    <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
    <circle cx="12" cy="12" r="2.5" />
  </Svg>
);

export const IconEyeOff = (p) => (
  <Svg {...p}>
    <path d="M3 3l18 18" />
    <path d="M10.6 10.6a2.5 2.5 0 0 0 2.8 2.8" />
    <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1" />
    <path d="M6.4 6.4A16.5 16.5 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4.3-.9" />
  </Svg>
);

export const IconAccessibility = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="5" r="2" />
    <path d="M5 9h14" />
    <path d="M12 9v6" />
    <path d="M9 21l3-6 3 6" />
  </Svg>
);

export const IconVolume = (p) => (
  <Svg {...p}>
    <path d="M11 5 6 9H3v6h3l5 4V5Z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M18.5 6a8.5 8.5 0 0 1 0 12" />
  </Svg>
);

export const IconFingerprint = (p) => (
  <Svg {...p}>
    <path d="M12 10a2 2 0 0 0-2 2c0 2.2-.6 4.5-1.5 6.5" />
    <path d="M14 12c0 3-.8 6-2 8.5" />
    <path d="M17.2 17.5c.5-1.7.8-3.6.8-5.5a6 6 0 0 0-12 0c0 1.4-.2 2.8-.6 4" />
    <path d="M2 12a10 10 0 0 1 18-6" />
    <path d="M8.6 21a16 16 0 0 0 2.4-6" />
  </Svg>
);

export const IconAlert = (p) => (
  <Svg {...p}>
    <path d="M12 3 2.5 19.5h19L12 3Z" />
    <path d="M12 9v4.5" />
    <path d="M12 17h.01" />
  </Svg>
);

export const IconCheck = (p) => (
  <Svg {...p}>
    <path d="M5 12.5 9.5 17 19 7.5" />
  </Svg>
);

export const IconClock = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Svg>
);

export const IconWifi = (p) => (
  <Svg {...p}>
    <path d="M5 12.5a10 10 0 0 1 14 0" />
    <path d="M8.5 16a5.5 5.5 0 0 1 7 0" />
    <path d="M12 19.5h.01" />
  </Svg>
);

export const IconWifiOff = (p) => (
  <Svg {...p}>
    <path d="M2 2l20 20" />
    <path d="M8.5 16a5.5 5.5 0 0 1 6.5-.4" />
    <path d="M5 12.5a10 10 0 0 1 4.2-2.4" />
    <path d="M15 10.2a10 10 0 0 1 4 2.3" />
    <path d="M12 19.5h.01" />
  </Svg>
);

export const IconPrinter = (p) => (
  <Svg {...p}>
    <path d="M6 9V3h12v6" />
    <rect x="4" y="9" width="16" height="8" rx="2" />
    <path d="M6 14h12v7H6z" />
  </Svg>
);

export const IconRefresh = (p) => (
  <Svg {...p}>
    <path d="M20 11a8 8 0 1 0-2.3 5.6" />
    <path d="M20 4v7h-7" />
  </Svg>
);

export const IconGlobe = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z" />
  </Svg>
);

export const IconZap = (p) => (
  <Svg {...p}>
    <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
  </Svg>
);

export const IconCamera = (p) => (
  <Svg {...p}>
    <path d="M4 8h3l2-3h6l2 3h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" />
    <circle cx="12" cy="14" r="3.5" />
  </Svg>
);

export const IconPause = (p) => (
  <Svg {...p}>
    <rect x="6" y="4" width="4" height="16" rx="1" />
    <rect x="14" y="4" width="4" height="16" rx="1" />
  </Svg>
);

export const IconPlay = (p) => (
  <Svg {...p}>
    <polygon points="6 4 20 12 6 20 6 4" />
  </Svg>
);

export const IconStop = (p) => (
  <Svg {...p}>
    <rect x="5" y="5" width="14" height="14" rx="2" />
  </Svg>
);

export const IconVolumeOff = (p) => (
  <Svg {...p}>
    <path d="M11 5 6 9H3v6h3l5 4V5Z" />
    <path d="M22 9l-6 6" />
    <path d="M16 9l6 6" />
  </Svg>
);

export const IconMic = (p) => (
  <Svg {...p}>
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 10a7 7 0 0 0 14 0" />
    <path d="M12 17v5" />
    <path d="M8 22h8" />
  </Svg>
);

export const IconMicOff = (p) => (
  <Svg {...p}>
    <path d="M2 2l20 20" />
    <path d="M15 9.3V5a3 3 0 0 0-5.7-1.3" />
    <path d="M9 9v2a3 3 0 0 0 5.1 2.1" />
    <path d="M5 10a7 7 0 0 0 11.4 5.4" />
    <path d="M12 17v5" />
    <path d="M8 22h8" />
  </Svg>
);
