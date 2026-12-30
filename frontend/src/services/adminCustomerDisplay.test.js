import {
  adminDateKey,
  formatAdminDateTime,
  isInAdminDateRange,
  maskCustomerEmail,
  maskCustomerPhone,
  sortCustomersByJoinedDate,
} from './adminCustomerDisplay';

describe('admin customer display helpers', () => {
  test('formats and filters joined dates in Asia/Kolkata', () => {
    const now = new Date('2026-12-30T00:00:00.000Z');

    expect(adminDateKey('2026-12-29T20:00:00.000Z')).toBe('2026-12-30');
    expect(isInAdminDateRange('2026-12-29T20:00:00.000Z', 'today', now)).toBe(true);
    expect(isInAdminDateRange('2026-12-23T18:29:59.000Z', '7', now)).toBe(false);
    expect(isInAdminDateRange('2026-12-23T18:30:00.000Z', '7', now)).toBe(true);
    expect(isInAdminDateRange('2026-11-30T18:29:59.000Z', '30', now)).toBe(false);
    expect(isInAdminDateRange('2026-11-30T18:30:00.000Z', '30', now)).toBe(true);
    expect(isInAdminDateRange(null, 'today', now)).toBe(false);
    expect(isInAdminDateRange(null, 'all', now)).toBe(true);
    expect(formatAdminDateTime('invalid')).toBe('Unknown');
    expect(formatAdminDateTime('2026-12-29T20:00:00.000Z')).toMatch(/30 Dec 2026/);
  });

  test('sorts dated customers newest first and leaves unknown dates last', () => {
    const customers = [
      { id: 'unknown', created_at: null },
      { id: 'older', created_at: '2026-12-28T00:00:00Z' },
      { id: 'newer', created_at: '2026-12-29T00:00:00Z' },
    ];

    expect(sortCustomersByJoinedDate(customers).map((customer) => customer.id)).toEqual([
      'newer',
      'older',
      'unknown',
    ]);
  });

  test('masks contact values for admin list views', () => {
    expect(maskCustomerEmail('alex@example.com')).toBe('a***@example.com');
    expect(maskCustomerPhone('+91 98765 43210')).toBe('***-***-3210');
    expect(maskCustomerEmail('—')).toBe('—');
    expect(maskCustomerPhone('')).toBe('—');
  });
});
