/** Year fraction using 365.25-day convention. */
export function yearsBetween(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
}

/**
 * Portfolio / sleeve CAGR from aggregate invested and current values.
 * Do not average per-holding CAGRs.
 *
 * Only valid when all money is invested at the start (lump sum). For staggered
 * cash flows (SIP), this understates the annual return roughly 2x — use XIRR.
 */
export function calculateCagr(invested: number, current: number, years: number): number | null {
  if (!(invested > 0) || !(current > 0) || !(years > 0)) return null;
  const cagr = Math.pow(current / invested, 1 / years) - 1;
  return Number.isFinite(cagr) ? cagr : null;
}
