import type { Prisma } from '../../generated/prisma/client';
import {
  type ProfessionalApplicationStatus,
  Role,
} from '../../generated/prisma/enums';

export class UserResponseDto {
  id: string;
  email: string;
  role: Role;
  displayName: string;
  emailVerified: boolean;
  applicationStatus: ProfessionalApplicationStatus | null;
  /** True while a client still has to answer the questionnaire that opens their dashboard. */
  needsQuestionnaire: boolean;
}

export const USER_RESPONSE_SELECT = {
  id: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  clientProfile: { select: { fullName: true } },
  clientQuestionnaire: { select: { userId: true } },
  professionalProfile: {
    select: { firstName: true, lastName: true, applicationStatus: true },
  },
} satisfies Prisma.UserSelect;

export type UserForResponse = Prisma.UserGetPayload<{
  select: typeof USER_RESPONSE_SELECT;
}>;

export function toUserResponse(user: UserForResponse): UserResponseDto {
  const { clientProfile, professionalProfile } = user;
  const displayName =
    clientProfile?.fullName ??
    (professionalProfile
      ? `${professionalProfile.firstName} ${professionalProfile.lastName}`
      : user.email);

  return {
    id: user.id,
    email: user.email,
    role: user.role,
    displayName,
    emailVerified: user.emailVerifiedAt !== null,
    applicationStatus: professionalProfile?.applicationStatus ?? null,
    needsQuestionnaire: user.role === Role.CLIENT && !user.clientQuestionnaire,
  };
}
