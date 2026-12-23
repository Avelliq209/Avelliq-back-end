import type { Prisma } from '../../generated/prisma/client';
import { displayServiceArea } from '../../professionals/dto/professional-profile.dto';
import { professionalName } from '../../professionals/professional-name';
import { openStartDateCutoff } from '../care-request-options';
import type { CareRequestDetails } from './create-care-request.dto';

/** Closed requests were ended by the client; expired ones passed their start date while open. */
export type CareRequestState = 'open' | 'closed' | 'expired';

interface CareRequestBaseDto extends CareRequestDetails {
  id: string;
  status: CareRequestState;
  serviceCategory: string;
  location: string;
  /** YYYY-MM-DD. */
  startDate: string;
  postedAt: string;
}

export interface ClientCareRequestDto extends CareRequestBaseDto {
  applicantCount: number;
  /** Applicants the client has not looked at yet. */
  newApplicantCount: number;
}

export interface CareRequestApplicantDto {
  professional: {
    id: string;
    name: string;
    firstName: string;
    role: string;
    hourlyRate: number | null;
    experienceYears: number | null;
    area: string;
    isVerified: boolean;
    isBackgroundChecked: boolean;
  };
  message: string;
  appliedAt: string;
  isNew: boolean;
}

export interface ClientCareRequestDetailDto extends ClientCareRequestDto {
  applicants: CareRequestApplicantDto[];
}

/** A request as professionals see it: the client is named by first name only. */
export interface ProfessionalCareRequestDto extends CareRequestBaseDto {
  client: { id: string; firstName: string };
  application: { message: string; appliedAt: string } | null;
}

export interface CareRequestPageDto<Item> {
  items: Item[];
  total: number;
  page: number;
  pageCount: number;
}

export interface ProfessionalCareRequestPageDto extends CareRequestPageDto<ProfessionalCareRequestDto> {
  /** False until the professional's listing is complete; they can browse but not apply. */
  canApply: boolean;
  /** Applications left this month on the Free plan; null when unlimited. */
  applicationsLeft: number | null;
}

export const CARE_REQUEST_BASE_SELECT = {
  id: true,
  status: true,
  serviceCategory: true,
  location: true,
  startDate: true,
  details: true,
  createdAt: true,
} satisfies Prisma.CareRequestSelect;

type CareRequestBaseRecord = Prisma.CareRequestGetPayload<{
  select: typeof CARE_REQUEST_BASE_SELECT;
}>;

export const APPLICANT_SELECT = {
  message: true,
  createdAt: true,
  viewedAt: true,
  professional: {
    select: {
      id: true,
      professionalProfile: {
        select: {
          firstName: true,
          lastName: true,
          roleTitle: true,
          hourlyRate: true,
          experienceYears: true,
          serviceArea: true,
          city: true,
          state: true,
          applicationStatus: true,
          backgroundCheckedAt: true,
        },
      },
    },
  },
} satisfies Prisma.CareRequestApplicationSelect;

type ApplicantRecord = Prisma.CareRequestApplicationGetPayload<{
  select: typeof APPLICANT_SELECT;
}>;

const toIsoDate = (date: Date) => date.toISOString().slice(0, 10);

export function toCareRequestBase(
  record: CareRequestBaseRecord,
  details: CareRequestDetails,
  now: Date,
): CareRequestBaseDto {
  const expired =
    record.status === 'OPEN' && record.startDate < openStartDateCutoff(now);

  return {
    ...details,
    id: record.id,
    status:
      record.status === 'OPEN' ? (expired ? 'expired' : 'open') : 'closed',
    serviceCategory: record.serviceCategory,
    location: record.location,
    startDate: toIsoDate(record.startDate),
    postedAt: record.createdAt.toISOString(),
  };
}

/** Null when the professional has since removed their profile. */
export function toApplicant({
  message,
  createdAt,
  viewedAt,
  professional,
}: ApplicantRecord): CareRequestApplicantDto | null {
  const profile = professional.professionalProfile;
  if (!profile) return null;

  return {
    professional: {
      id: professional.id,
      name: professionalName(profile),
      firstName: profile.firstName,
      role: profile.roleTitle,
      hourlyRate: profile.hourlyRate,
      experienceYears: profile.experienceYears,
      area: displayServiceArea(profile),
      isVerified: profile.applicationStatus === 'APPROVED',
      isBackgroundChecked: profile.backgroundCheckedAt !== null,
    },
    message,
    appliedAt: createdAt.toISOString(),
    isNew: viewedAt === null,
  };
}
