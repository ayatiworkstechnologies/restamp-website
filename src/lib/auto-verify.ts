/**
 * Listings require manual Admin approval (no automatic verification).
 */
export const AUTO_VERIFY_MINUTES = 0;
export const AUTO_VERIFY_MS = 0;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Parses ISO dates and the "28 Oct 2026, 09:15 AM" format used by property records. */
export function parseSubmitted(v: string | undefined): number | null {
  if (!v) return null;
  const m = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})(?:, (\d{1,2}):(\d{2})\s*(AM|PM))?/i.exec(v.trim());
  if (m) {
    const mi = MONTHS.findIndex((x) => x.toLowerCase() === m[2].toLowerCase());
    if (mi < 0) return null;
    let h = m[4] ? Number(m[4]) % 12 : 0;
    if (m[6]?.toUpperCase() === "PM") h += 12;
    return new Date(Number(m[3]), mi, Number(m[1]), h, m[5] ? Number(m[5]) : 0).getTime();
  }
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
}

export function msUntilVerified(_submittedAt: string | undefined, _now = Date.now()) {
  return 0;
}

export function verifyCountdown(_submittedAt: string | undefined, _now = Date.now()) {
  return "Awaiting Admin Review";
}
