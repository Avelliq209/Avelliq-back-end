import type { PrismaService } from '../prisma/prisma.service';
import {
  type ReportBookingRow,
  shiftDay,
  toReport,
} from './admin-report-mappers';
import { AdminReportsService } from './admin-reports.service';

// The real service pulls in @nestjs/config, which Jest cannot load as ESM; these tests pass a fake client.
jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));

const row = (changes: Partial<ReportBookingRow>): ReportBookingRow => ({
  bucket: 6,
  service: 'childcare',
  status: 'completed',
  bookings: 1,
  grossCents: 5_000,
  ...changes,
});

describe('shiftDay', () => {
  it('crosses months, years and clock changes', () => {
    expect(shiftDay('2026-12-31', -29)).toBe('2026-12-02');
    expect(shiftDay('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftDay('2026-11-02', -1)).toBe('2026-11-01');
  });
});

describe('toReport', () => {
  it('splits rows between the period and the one before it', () => {
    const { current, prior } = toReport(
      '2026-12-31',
      [
        row({ bucket: 5, bookings: 4, grossCents: 20_000 }),
        row({ bucket: 6, bookings: 2, grossCents: 9_000 }),
        row({ bucket: 6, status: 'cancelled', grossCents: 0 }),
        row({ bucket: 10, service: 'senior-care', status: 'in-progress' }),
        row({ bucket: 10, status: 'upcoming', bookings: 3 }),
      ],
      [{ isCurrent: true, average: 4.5 }],
    );

    expect(current).toEqual({
      start: '2026-12-02',
      end: '2026-12-31',
      bookingVolume: [3, 0, 0, 0, 4],
      outcomes: { completed: 2, upcoming: 3, 'in-progress': 1, cancelled: 1 },
      services: [
        { service: 'childcare', bookings: 6, grossCents: 14_000 },
        { service: 'senior-care', bookings: 1, grossCents: 5_000 },
      ],
      averageRating: 4.5,
    });
    expect(prior).toMatchObject({
      start: '2026-11-02',
      end: '2026-12-01',
      bookingVolume: [0, 0, 0, 0, 4],
      averageRating: null,
    });
  });

  it('is all zeros without bookings', () => {
    expect(toReport('2026-12-31', [], []).current).toMatchObject({
      bookingVolume: [0, 0, 0, 0, 0],
      outcomes: { completed: 0, upcoming: 0, 'in-progress': 0, cancelled: 0 },
      services: [],
      averageRating: null,
    });
  });
});

describe('AdminReportsService', () => {
  it('queries both periods from their first day', async () => {
    const $queryRaw = jest.fn().mockResolvedValue([]);
    const service = new AdminReportsService({
      $queryRaw,
    } as unknown as PrismaService);

    await service.report('2026-12-31');

    expect($queryRaw).toHaveBeenCalledTimes(2);
    for (const [, ...values] of $queryRaw.mock.calls as unknown[][]) {
      expect(values).toContain('2026-11-02');
    }
  });
});
