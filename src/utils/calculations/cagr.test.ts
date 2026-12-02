import { calculateCagr, yearsBetween } from './cagr';

describe('calculateCagr', () => {
  it('uses aggregate invested and current values, not an average of holding CAGRs', () => {
    const years = 2;
    const holdings = [
      { invested: 10, current: 40 }, // CAGR 100%
      { invested: 90, current: 135 }, // CAGR ~22.5%
    ];
    const avgHoldingCagr =
      holdings.reduce((s, h) => s + calculateCagr(h.invested, h.current, years)!, 0) / holdings.length;
    const portfolioCagr = calculateCagr(
      holdings.reduce((s, h) => s + h.invested, 0),
      holdings.reduce((s, h) => s + h.current, 0),
      years
    );

    expect(avgHoldingCagr).toBeCloseTo(0.6124, 3);
    expect(portfolioCagr).toBeCloseTo(0.3229, 3);
  });

  it('annualizes displayed totals instead of using cumulative return', () => {
    expect(calculateCagr(100, 208.9, 1.25)).toBeCloseTo(0.802, 2);
    expect(calculateCagr(100, 227.7, 1.22)).toBeCloseTo(0.964, 2);
    expect((208.9 - 100) / 100).toBeCloseTo(1.089, 3);
    expect((227.7 - 100) / 100).toBeCloseTo(1.277, 3);
  });

  it('uses 365.25-day year fraction', () => {
    const years = yearsBetween(new Date('2024-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z'));
    expect(years).toBeCloseTo(2, 2);
  });

  it('returns null for invalid inputs', () => {
    expect(calculateCagr(0, 100, 1)).toBeNull();
    expect(calculateCagr(100, 0, 1)).toBeNull();
    expect(calculateCagr(100, 110, 0)).toBeNull();
  });
});
