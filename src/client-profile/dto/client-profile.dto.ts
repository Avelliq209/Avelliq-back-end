import type { Prisma } from '../../generated/prisma/client';

export class ClientProfileDto {
  fullName: string;
  phoneNumber: string | null;
  city: string | null;
  homeAddress: string | null;
}

export const CLIENT_PROFILE_SELECT = {
  fullName: true,
  phoneNumber: true,
  city: true,
  homeAddress: true,
} satisfies Prisma.ClientProfileSelect;
