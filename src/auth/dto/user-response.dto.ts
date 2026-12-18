import type { Prisma } from '../../generated/prisma/client';
import {
  type ProfessionalApplicationStatus,
  Role,
} from '../../generated/prisma/enums';
import { professionalName } from '../../professionals/professional-name';

export class UserResponseDto {
  id: string;
  email: string;
  role: Role;
  displayName: string;
  emailVerified: boolean;
  applicationStatus: ProfessionalApplicationStatus | null;
  /** True while a client or professional still has to answer the questionnaire that opens their dashboard. */
  needsQuestionnaire: boolean;
}

export const USER_RESPONSE_SELECT = {
  id: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  clientProfile: { select: { fullName: true } },
  clientQuestionnaire: { select: { userId: true } },
  professionalRegistration: { select: { userId: true } },
  professionalProfile: {
    select: { firstName: true, lastName: true, applicationStatus: true },
  },
} satisfies Prisma.UserSelect;

export type UserForResponse = Prisma.UserGetPayload<{
  select: typeof USER_RESPONSE_SELECT;
}>;

function needsQuestionnaire(user: UserForResponse) {
  if (user.role === Role.CLIENT) return !user.clientQuestionnaire;
  if (user.role === Role.PROFESSIONAL) return !user.professionalRegistration;
  return false;
}

export function toUserResponse(user: UserForResponse): UserResponseDto {
  const { clientProfile, professionalProfile } = user;
  const displayName =
    clientProfile?.fullName ??
    (professionalProfile ? professionalName(professionalProfile) : user.email);

  return {
    id: user.id,
    email: user.email,
    role: user.role,
    displayName,
    emailVerified: user.emailVerifiedAt !== null,
    applicationStatus: professionalProfile?.applicationStatus ?? null,
    needsQuestionnaire: needsQuestionnaire(user),
  };
}
