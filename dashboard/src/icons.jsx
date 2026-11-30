const PATHS = {
  overview: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  traces: "M4 6h16M4 12h16M4 18h10",
  prompts: "M5 4h14v12H9l-4 4z",
  keys: "M12 9a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM11 12l9 9M17 18l2-2",
  platform: "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  users: "M16 20v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM20 20v-1a4 4 0 0 0-3-3.9M16 4.2a3.5 3.5 0 0 1 0 6.6",
  invites: "M4 6h16v12H4zM4 7l8 6 8-6",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z",
  logout: "M9 4H5v16h4M16 8l4 4-4 4M20 12H9",
  menu: "M4 7h16M4 12h16M4 17h16",
  check: "M5 12l5 5 9-10",
};

export function Icon({ name, className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

// The mark: a rounded square with an arrow that points up. invert swaps the colours (for the accent panel).
export function Logo({ className = "h-8 w-8", invert = false }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill={invert ? "rgb(var(--on-accent))" : "rgb(var(--accent-600))"} />
      <path d="M9 22l7-13 7 13h-4.6L16 17.4 13.6 22z" fill={invert ? "rgb(var(--accent-700))" : "rgb(var(--on-accent))"} />
    </svg>
  );
}