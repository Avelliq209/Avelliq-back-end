import { Reflector } from '@nestjs/core';

import { ROLES_KEY } from '../common/decorators/roles.decorator';
import {
  buildProfessionalWhere,
  buildUserWhere,
  type ProfessionalRow,
  toProfessionalDetail,
  toProfessionalSummary,
  toUserDetail,
  toUserSummary,
  type UserRow,
} from './admin-mappers';
import {
  AdminProfessionalsSearchDto,
  AdminUsersSearchDto,
  type AdminUserStatus,
} from './dto/admin-query.dto';

jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../auth/sessions.service', () => ({ SessionsService: class {} }));
jest.mock('../bookings/bookings.service', () => ({
  BookingsService: class {},
}));
import { AdminController } from './admin.controller';

const USER_ID = '6f1c9a52-4a1f-4c9f-9d55-6a1c2f3e4b5a';
const CREATED = new Date('2026-11-19T15:24:00Z');
const NOW = new Date('2026-12-10T12:00:00Z');
const VERIFIED = new Date('2026-11-19T15:40:00Z');

const userRow = (overrides: Partial<UserRow> = {}): UserRow => ({
  id: USER_ID,
  email: 'sarah@example.com',
  role: 'CLIENT',
  emailVerifiedAt: VERIFIED,
  suspendedAt: null,
  createdAt: CREATED,
  clientProfile: {
    fullName: 'Sarah Mitchell',
    phoneNumber: '+1 512 555 0148',
    city: 'Austin',
  },
  professionalProfile: null,
  ...overrides,
});

const LISTING = {
  careType: 'Elderly companionship',
  roleTitle: 'Senior caregiver',
  hourlyRate: 32,
  experienceYears: 6,
  availableDays: [1, 2, 3],
  headline: 'Patient, kind care',
  about: 'Six years caring for older adults.',
  tagline: '',
  likes: '',
  dislikes: '',
  pitch: '',
};

const professionalRow = (
  overrides: Partial<ProfessionalRow> = {},
): ProfessionalRow => ({
  userId: USER_ID,
  firstName: 'Eneoma',
  lastName: 'Adebayo',
  city: 'Austin',
  state: 'TX',
  serviceArea: '',
  serviceCategory: 'senior-care',
  certifications: 'CNA',
  backgroundCheckConsentAt: CREATED,
  backgroundCheckedAt: null,
  applicationStatus: 'PENDING_REVIEW',
  ...LISTING,
  user: {
    email: 'eneoma@example.com',
    createdAt: CREATED,
    emailVerifiedAt: VERIFIED,
    suspendedAt: null,
  },
  ...overrides,
});

const usersQuery = (values: Partial<AdminUsersSearchDto>) =>
  Object.assign(new AdminUsersSearchDto(), values);
const professionalsQuery = (values: Partial<AdminProfessionalsSearchDto>) =>
  Object.assign(new AdminProfessionalsSearchDto(), values);

describe('admin routes', () => {
  it('are all limited to admins', () => {
    expect(new Reflector().get(ROLES_KEY, AdminController)).toEqual(['ADMIN']);
  });
});

describe('buildUserWhere', () => {
  const now = new Date('2026-12-10T12:00:00Z');

  it('lists only clients and professionals', () => {
    expect(buildUserWhere(usersQuery({}), now)).toEqual({
      AND: [{ role: { in: ['CLIENT', 'PROFESSIONAL'] } }],
    });
  });

  it('requires every search word to match a name or email', () => {
    const where = buildUserWhere(usersQuery({ query: 'sarah  mitchell' }), now);
    expect(where.AND).toHaveLength(3);
  });

  it('keeps suspended accounts out of the other statuses', () => {
    const filterFor = (status: AdminUserStatus) =>
      (buildUserWhere(usersQuery({ status }), now).AND as unknown[]).at(-1);

    expect(filterFor('suspended')).toEqual({ suspendedAt: { not: null } });
    expect(filterFor('active')).toMatchObject({ suspendedAt: null });
    expect(filterFor('pending')).toMatchObject({ suspendedAt: null });
  });

  it('filters by date joined', () => {
    const where = buildUserWhere(usersQuery({ joined: '7-days' }), now);
    expect(where.AND).toContainEqual({
      createdAt: { gte: new Date('2026-12-03T12:00:00Z') },
    });
  });
});

describe('toUserSummary and toUserDetail', () => {
  it('reads the name from the matching profile and the status from email verification', () => {
    expect(toUserSummary(userRow())).toMatchObject({
      name: 'Sarah Mitchell',
      type: 'client',
      status: 'active',
      accountId: 'AVL-6F1C9A52',
    });
    expect(toUserSummary(userRow({ emailVerifiedAt: null })).status).toBe(
      'pending',
    );
    expect(toUserSummary(userRow({ suspendedAt: NOW })).status).toBe(
      'suspended',
    );
  });

  it('builds newest-first activity and leaves lastActiveAt empty when never signed in', () => {
    const detail = toUserDetail(userRow(), {
      lastActiveAt: null,
      bookings: { upcoming: 0, completed: 0, totalCents: 0 },
      upcomingBooking: null,
      latestBooking: {
        status: 'CONFIRMED',
        createdAt: new Date('2026-11-20T10:00:00Z'),
      },
    });

    expect(detail.lastActiveAt).toBeNull();
    expect(detail.location).toBe('Austin');
    expect(detail.activity.map(({ label }) => label)).toEqual([
      'Booking confirmed',
      'Email address verified',
      'Account created',
    ]);
  });
});

describe('buildProfessionalWhere', () => {
  it('maps "needs attention" to pending and rejected applications', () => {
    expect(
      buildProfessionalWhere(
        professionalsQuery({ verification: 'needs-attention' }),
      ),
    ).toEqual({
      AND: [{ applicationStatus: { in: ['PENDING_REVIEW', 'REJECTED'] } }],
    });
  });

  it('maps a single verification status back to the application status', () => {
    expect(
      buildProfessionalWhere(
        professionalsQuery({ verification: 'action-required' }),
      ),
    ).toEqual({
      AND: [{ applicationStatus: 'REJECTED' }],
    });
  });
});

describe('toProfessionalSummary and toProfessionalDetail', () => {
  it('is only available once approved with a complete listing', () => {
    expect(toProfessionalSummary(professionalRow()).availability).toBe(
      'not-listed',
    );
    expect(
      toProfessionalSummary(professionalRow({ applicationStatus: 'APPROVED' }))
        .availability,
    ).toBe('available');
    expect(
      toProfessionalSummary(
        professionalRow({ applicationStatus: 'APPROVED', headline: '' }),
      ).availability,
    ).toBe('not-listed');
  });

  it('is suspended whatever the application says', () => {
    const { user, ...row } = professionalRow({ applicationStatus: 'APPROVED' });
    expect(
      toProfessionalSummary({ ...row, user: { ...user, suspendedAt: NOW } })
        .availability,
    ).toBe('suspended');
  });

  it('falls back to city and state for the service area', () => {
    expect(toProfessionalSummary(professionalRow()).serviceArea).toBe(
      'Austin, TX',
    );
  });

  it('lists the credentials that exist, waiting while the application is pending', () => {
    expect(toProfessionalDetail(professionalRow()).credentials).toEqual([
      { kind: 'email', status: 'verified', at: VERIFIED.toISOString() },
      {
        kind: 'background-check',
        status: 'awaiting-review',
        at: CREATED.toISOString(),
      },
      {
        kind: 'qualification',
        status: 'awaiting-review',
        at: CREATED.toISOString(),
      },
    ]);
  });

  it('marks unverified credentials rejected and skips an empty qualification', () => {
    const credentials = toProfessionalDetail(
      professionalRow({ applicationStatus: 'REJECTED', certifications: ' ' }),
    ).credentials;
    expect(credentials.map(({ kind, status }) => [kind, status])).toEqual([
      ['email', 'verified'],
      ['background-check', 'rejected'],
    ]);
  });
});
