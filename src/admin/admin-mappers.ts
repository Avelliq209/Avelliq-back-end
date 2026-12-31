import type { ServiceCategory } from '../auth/professional-options';
import { insensitive, searchWords } from '../common/search/search-words';
import type { Prisma } from '../generated/prisma/client';
import {
  type BookingStatus,
  ProfessionalApplicationStatus,
  Role,
} from '../generated/prisma/enums';
import { displayServiceArea } from '../professionals/dto/professional-profile.dto';
import { professionalName } from '../professionals/professional-name';
import { getProfileCompletion } from '../professionals/profile-completion';
import type {
  AdminProfessionalsSearchDto,
  AdminUsersSearchDto,
  AdminUserStatus,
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
  ProfessionalAvailability,
  VerificationStatus,
} from './dto/admin-response.dto';

const DAY_MS = 86_400_000;

const JOINED_WITHIN_DAYS: Record<JoinedWithin, number> = {
  '7-days': 7,
  '30-days': 30,
  '90-days': 90,
};

export const joinedSince = (range: JoinedWithin, now: Date) =>
  new Date(now.getTime() - JOINED_WITHIN_DAYS[range] * DAY_MS);

/** Mirrors ADMIN_TIME_ZONE in avelliq-client: admin records are always shown in Central Time. */
export const ADMIN_TIME_ZONE = 'America/Chicago';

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

export const USER_ROW_SELECT = {
  id: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  suspendedAt: true,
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
  search: AdminUsersSearchDto,
  now: Date,
): Prisma.UserWhereInput {
  const conditions: Prisma.UserWhereInput[] = [
    { role: { in: DIRECTORY_ROLES } },
    ...searchWords(search.query).map((word) => ({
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

  if (search.status === 'active') {
    conditions.push({ emailVerifiedAt: { not: null }, suspendedAt: null });
  } else if (search.status === 'pending') {
    conditions.push({ emailVerifiedAt: null, suspendedAt: null });
  } else if (search.status === 'suspended') {
    conditions.push({ suspendedAt: { not: null } });
  }

  if (search.joined) {
    conditions.push({ createdAt: { gte: joinedSince(search.joined, now) } });
  }

  return { AND: conditions };
}

export function displayName(row: UserRow): string {
  if (row.clientProfile) return row.clientProfile.fullName;
  if (row.professionalProfile) return professionalName(row.professionalProfile);
  return row.email;
}

export function userStatus({
  emailVerifiedAt,
  suspendedAt,
}: Pick<UserRow, 'emailVerifiedAt' | 'suspendedAt'>): AdminUserStatus {
  if (suspendedAt) return 'suspended';
  return emailVerifiedAt ? 'active' : 'pending';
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
    status: userStatus(row),
    joinedAt: row.createdAt.toISOString(),
  };
}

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
    ? displayServiceArea(row.professionalProfile)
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
  if (row.suspendedAt) {
    activity.push({
      id: 'suspended',
      kind: 'suspended',
      label: 'Account suspended',
      at: row.suspendedAt.toISOString(),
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
export const VERIFICATION_BY_STATUS: Record<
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
  user: {
    select: {
      email: true,
      createdAt: true,
      emailVerifiedAt: true,
      suspendedAt: true,
    },
  },
} satisfies Prisma.ProfessionalProfileSelect;

export type ProfessionalRow = Prisma.ProfessionalProfileGetPayload<{
  select: typeof PROFESSIONAL_ROW_SELECT;
}>;

export function buildProfessionalWhere(
  search: AdminProfessionalsSearchDto,
): Prisma.ProfessionalProfileWhereInput {
  const conditions: Prisma.ProfessionalProfileWhereInput[] = searchWords(
    search.query,
  ).map((word) => ({
    OR: [
      { firstName: insensitive(word) },
      { lastName: insensitive(word) },
      { user: { is: { email: insensitive(word) } } },
    ],
  }));

  if (search.service) conditions.push({ serviceCategory: search.service });

  if (search.verification === 'needs-attention') {
    conditions.push({
      applicationStatus: {
        in: [
          ProfessionalApplicationStatus.PENDING_REVIEW,
          ProfessionalApplicationStatus.REJECTED,
        ],
      },
    });
  } else if (search.verification) {
    const status = (
      Object.keys(VERIFICATION_BY_STATUS) as ProfessionalApplicationStatus[]
    ).find((key) => VERIFICATION_BY_STATUS[key] === search.verification);
    conditions.push({ applicationStatus: status });
  }

  return { AND: conditions };
}

function availability(row: ProfessionalRow): ProfessionalAvailability {
  if (row.user.suspendedAt) return 'suspended';
  return getProfileCompletion(row).isListed ? 'available' : 'not-listed';
}

export function toProfessionalSummary(
  row: ProfessionalRow,
): AdminProfessionalSummaryDto {
  return {
    id: row.userId,
    name: professionalName(row),
    email: row.user.email,
    service: row.serviceCategory as ServiceCategory | null,
    serviceArea: displayServiceArea(row),
    verification: VERIFICATION_BY_STATUS[row.applicationStatus],
    availability: availability(row),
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
          at: (row.backgroundCheckConsentAt ?? createdAt).toISOString(),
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
