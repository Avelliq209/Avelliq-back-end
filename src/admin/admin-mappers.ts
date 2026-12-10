import type { ServiceCategory } from '../auth/professional-options';
import type { Prisma } from '../generated/prisma/client';
import {
  type BookingStatus,
  ProfessionalApplicationStatus,
  Role,
} from '../generated/prisma/enums';
import { getProfileCompletion } from '../professionals/profile-completion';
import type {
  AdminProfessionalsQueryDto,
  AdminUsersQueryDto,
  JoinedWithin,
} from './dto/admin-query.dto';
import type {
  AdminCredentialDto,
  AdminProfessionalActivityDto,
  AdminProfessionalDetailDto,
  AdminProfessionalSummaryDto,
  AdminUserActivityDto,
  AdminUserDetailDto,
  AdminUserSummaryDto,
  VerificationStatus,
} from './dto/admin-response.dto';

const DAY_MS = 86_400_000;

const JOINED_WITHIN_DAYS: Record<JoinedWithin, number> = {
  '7-days': 7,
  '30-days': 30,
  '90-days': 90,
};

/** The users the admin directory lists: people who use the marketplace, not staff. */
export const DIRECTORY_ROLES = [Role.CLIENT, Role.PROFESSIONAL];

/** Bookings that still count: paid for, or not yet cancelled. */
export const ACTIVE_BOOKING_STATUSES: BookingStatus[] = [
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
];
export const UPCOMING_BOOKING_STATUSES: BookingStatus[] = [
  'PENDING',
  'CONFIRMED',
];

const insensitive = (value: string) => ({
  contains: value,
  mode: 'insensitive' as const,
});

/** Each word must match somewhere, so "jane doe" finds a Jane whose last name is Doe. */
const searchWords = (query: string | undefined) =>
  (query ?? '').split(/\s+/).filter(Boolean);

export const USER_ROW_SELECT = {
  id: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  createdAt: true,
  clientProfile: { select: { fullName: true, phoneNumber: true, city: true } },
  professionalProfile: {
    select: {
      firstName: true,
      lastName: true,
      phoneNumber: true,
      city: true,
      state: true,
      serviceArea: true,
    },
  },
} satisfies Prisma.UserSelect;

export type UserRow = Prisma.UserGetPayload<{ select: typeof USER_ROW_SELECT }>;

export function buildUserWhere(
  query: AdminUsersQueryDto,
  now: Date,
): Prisma.UserWhereInput {
  const conditions: Prisma.UserWhereInput[] = [
    { role: { in: DIRECTORY_ROLES } },
    ...searchWords(query.q).map((word) => ({
      OR: [
        { email: insensitive(word) },
        { clientProfile: { is: { fullName: insensitive(word) } } },
        {
          professionalProfile: {
            is: {
              OR: [
                { firstName: insensitive(word) },
                { lastName: insensitive(word) },
              ],
            },
          },
        },
      ],
    })),
  ];

  if (query.status === 'active') {
    conditions.push({ emailVerifiedAt: { not: null } });
  } else if (query.status === 'pending') {
    conditions.push({ emailVerifiedAt: null });
  } else if (query.status === 'suspended') {
    // Suspension does not exist yet, so no account can match.
    conditions.push({ id: { in: [] } });
  }

  if (query.joined) {
    const days = JOINED_WITHIN_DAYS[query.joined];
    conditions.push({
      createdAt: { gte: new Date(now.getTime() - days * DAY_MS) },
    });
  }

  return { AND: conditions };
}

export function displayName(row: UserRow): string {
  if (row.clientProfile) return row.clientProfile.fullName;
  if (row.professionalProfile) {
    const { firstName, lastName } = row.professionalProfile;
    return `${firstName} ${lastName}`;
  }
  return row.email;
}

const accountId = (id: string) => `AVL-${id.slice(0, 8).toUpperCase()}`;

export function toUserSummary(row: UserRow): AdminUserSummaryDto {
  return {
    id: row.id,
    accountId: accountId(row.id),
    name: displayName(row),
    email: row.email,
    isEmailVerified: row.emailVerifiedAt !== null,
    type: row.role === Role.PROFESSIONAL ? 'professional' : 'client',
    status: row.emailVerifiedAt ? 'active' : 'pending',
    joinedAt: row.createdAt.toISOString(),
  };
}

const formatServiceArea = (profile: {
  serviceArea: string;
  city: string;
  state: string;
}) => profile.serviceArea || `${profile.city}, ${profile.state}`;

export interface UserDetailExtras {
  lastActiveAt: Date | null;
  bookings: { upcoming: number; completed: number; totalCents: number };
  upcomingBooking: { service: string; startsAt: Date } | null;
  latestBooking: { status: BookingStatus; createdAt: Date } | null;
}

const BOOKING_ACTIVITY_LABELS: Partial<Record<BookingStatus, string>> = {
  PENDING: 'Booking requested',
  CONFIRMED: 'Booking confirmed',
  COMPLETED: 'Booking completed',
  CANCELLED: 'Booking cancelled',
};

const newestFirst = <T extends { at: string }>(items: T[]) =>
  items.sort((first, second) => second.at.localeCompare(first.at));

export function toUserDetail(
  row: UserRow,
  extras: UserDetailExtras,
): AdminUserDetailDto {
  const profile = row.clientProfile ?? row.professionalProfile;
  const location = row.professionalProfile
    ? formatServiceArea(row.professionalProfile)
    : (row.clientProfile?.city ?? '');

  const activity: AdminUserActivityDto[] = [
    {
      id: 'created',
      kind: 'created',
      label: 'Account created',
      at: row.createdAt.toISOString(),
    },
  ];
  if (row.emailVerifiedAt) {
    activity.push({
      id: 'verified',
      kind: 'verified',
      label: 'Email address verified',
      at: row.emailVerifiedAt.toISOString(),
    });
  }
  const bookingLabel =
    extras.latestBooking &&
    BOOKING_ACTIVITY_LABELS[extras.latestBooking.status];
  if (extras.latestBooking && bookingLabel) {
    activity.push({
      id: 'booking',
      kind: 'booking',
      label: bookingLabel,
      at: extras.latestBooking.createdAt.toISOString(),
    });
  }

  return {
    ...toUserSummary(row),
    phone: profile?.phoneNumber ?? '',
    location,
    lastActiveAt: extras.lastActiveAt?.toISOString() ?? null,
    bookings: extras.bookings,
    upcomingBooking: extras.upcomingBooking && {
      service: extras.upcomingBooking.service,
      startsAt: extras.upcomingBooking.startsAt.toISOString(),
    },
    activity: newestFirst(activity),
  };
}

/** A rejected application is shown as "action required": the professional has to fix and resubmit. */
const VERIFICATION_BY_STATUS: Record<
  ProfessionalApplicationStatus,
  VerificationStatus
> = {
  APPROVED: 'verified',
  PENDING_REVIEW: 'pending-review',
  REJECTED: 'action-required',
};

export const PROFESSIONAL_ROW_SELECT = {
  userId: true,
  firstName: true,
  lastName: true,
  city: true,
  state: true,
  serviceArea: true,
  serviceCategory: true,
  certifications: true,
  backgroundCheckConsentAt: true,
  backgroundCheckedAt: true,
  applicationStatus: true,
  careType: true,
  roleTitle: true,
  hourlyRate: true,
  experienceYears: true,
  availableDays: true,
  headline: true,
  about: true,
  tagline: true,
  likes: true,
  dislikes: true,
  pitch: true,
  user: { select: { email: true, createdAt: true, emailVerifiedAt: true } },
} satisfies Prisma.ProfessionalProfileSelect;

export type ProfessionalRow = Prisma.ProfessionalProfileGetPayload<{
  select: typeof PROFESSIONAL_ROW_SELECT;
}>;

export function buildProfessionalWhere(
  query: AdminProfessionalsQueryDto,
): Prisma.ProfessionalProfileWhereInput {
  const conditions: Prisma.ProfessionalProfileWhereInput[] = searchWords(
    query.q,
  ).map((word) => ({
    OR: [
      { firstName: insensitive(word) },
      { lastName: insensitive(word) },
      { user: { is: { email: insensitive(word) } } },
    ],
  }));

  if (query.service) conditions.push({ serviceCategory: query.service });

  if (query.verification === 'needs-attention') {
    conditions.push({
      applicationStatus: {
        in: [
          ProfessionalApplicationStatus.PENDING_REVIEW,
          ProfessionalApplicationStatus.REJECTED,
        ],
      },
    });
  } else if (query.verification) {
    const status = (
      Object.keys(VERIFICATION_BY_STATUS) as ProfessionalApplicationStatus[]
    ).find((key) => VERIFICATION_BY_STATUS[key] === query.verification);
    conditions.push({ applicationStatus: status });
  }

  return { AND: conditions };
}

export function toProfessionalSummary(
  row: ProfessionalRow,
): AdminProfessionalSummaryDto {
  const isApproved =
    row.applicationStatus === ProfessionalApplicationStatus.APPROVED;

  return {
    id: row.userId,
    name: `${row.firstName} ${row.lastName}`,
    email: row.user.email,
    service: row.serviceCategory as ServiceCategory,
    serviceArea: formatServiceArea(row),
    verification: VERIFICATION_BY_STATUS[row.applicationStatus],
    availability:
      isApproved && getProfileCompletion(row).isListed
        ? 'available'
        : 'not-listed',
    joinedAt: row.user.createdAt.toISOString(),
  };
}

function credentialsFor(row: ProfessionalRow): AdminCredentialDto[] {
  const isRejected =
    row.applicationStatus === ProfessionalApplicationStatus.REJECTED;
  const waitingStatus = isRejected ? 'rejected' : 'awaiting-review';
  const { emailVerifiedAt, createdAt } = row.user;

  const credentials: AdminCredentialDto[] = [
    emailVerifiedAt
      ? { kind: 'email', status: 'verified', at: emailVerifiedAt.toISOString() }
      : {
          kind: 'email',
          status: 'awaiting-review',
          at: createdAt.toISOString(),
        },
    row.backgroundCheckedAt
      ? {
          kind: 'background-check',
          status: 'verified',
          at: row.backgroundCheckedAt.toISOString(),
        }
      : {
          kind: 'background-check',
          status: waitingStatus,
          at: row.backgroundCheckConsentAt.toISOString(),
        },
  ];

  if (row.certifications.trim()) {
    // Approval has no timestamp, so a verified qualification has no date to show.
    credentials.push(
      row.applicationStatus === ProfessionalApplicationStatus.APPROVED
        ? { kind: 'qualification', status: 'verified', at: null }
        : {
            kind: 'qualification',
            status: waitingStatus,
            at: createdAt.toISOString(),
          },
    );
  }

  return credentials;
}

function professionalActivity(
  row: ProfessionalRow,
): AdminProfessionalActivityDto[] {
  const activity: AdminProfessionalActivityDto[] = [
    {
      id: 'submitted',
      kind: 'submitted',
      label: 'Application submitted',
      at: row.user.createdAt.toISOString(),
    },
  ];
  if (row.user.emailVerifiedAt) {
    activity.push({
      id: 'email',
      kind: 'verified',
      label: 'Email address verified',
      at: row.user.emailVerifiedAt.toISOString(),
    });
  }
  if (row.backgroundCheckedAt) {
    activity.push({
      id: 'background-check',
      kind: 'verified',
      label: 'Background check cleared',
      at: row.backgroundCheckedAt.toISOString(),
    });
  }
  return newestFirst(activity);
}

export function toProfessionalDetail(
  row: ProfessionalRow,
): AdminProfessionalDetailDto {
  return {
    ...toProfessionalSummary(row),
    credentials: credentialsFor(row),
    activity: professionalActivity(row),
  };
}
