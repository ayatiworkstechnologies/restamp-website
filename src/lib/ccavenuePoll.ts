/**
 * Backoff for polling GET /payments/cca-avenue/status while a payment is
 * still INITIATED: 2s, 4s, 8s, then 8s steps, stopping once ~60s are spent.
 * Mirrors nextCCAvenuePollDelayMs in the mobile app (Restamp-latest).
 */
export const CCAVENUE_POLL_BUDGET_MS = 60_000;

export function nextCCAvenuePollDelayMs(attempt: number): number | null {
  const n = Math.max(0, Math.floor(Number(attempt) || 0));
  const delays = [2000, 4000, 8000];
  let spent = 0;
  for (let i = 0; i <= n; i += 1) {
    const d = delays[i] ?? 8000;
    if (spent + d > CCAVENUE_POLL_BUDGET_MS) return null;
    if (i === n) return d;
    spent += d;
  }
  return null;
}
