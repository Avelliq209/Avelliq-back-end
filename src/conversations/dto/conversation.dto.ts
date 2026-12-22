import type { Prisma } from '../../generated/prisma/client';

/** Neither side's email is ever shown to the other. */
const CLIENT_NAME_FALLBACK = 'Client';
const PROFESSIONAL_NAME_FALLBACK = 'Care professional';

export class MessageDto {
  id: string;
  senderId: string;
  body: string;
  sentAt: string;
}

export class MessagePageDto {
  /** Oldest first. */
  items: MessageDto[];
  hasEarlier: boolean;
}

export class ContactDto {
  /** The other person's user id. */
  id: string;
  fullName: string;
  firstName: string;
  /** Null for clients. */
  roleTitle: string | null;
  isVerified: boolean;
}

/** There is one conversation per contact, so it is addressed by the contact's id. */
export class ConversationDto {
  contact: ContactDto;
  /** Null until someone writes; booked contacts are listed from the moment they are booked. */
  lastMessage: MessageDto | null;
  unreadCount: number;
  /** The contact has read everything sent up to this time. */
  contactLastReadAt: string | null;
  /** False once no booking links the two people any more; the history stays readable. */
  canMessage: boolean;
  /** Archived by the caller, with nothing written since. */
  isArchived: boolean;
}

export const MESSAGE_SELECT = {
  id: true,
  senderId: true,
  body: true,
  createdAt: true,
} satisfies Prisma.MessageSelect;

type MessageRecord = Prisma.MessageGetPayload<{
  select: typeof MESSAGE_SELECT;
}>;

export const toMessage = ({
  createdAt,
  ...message
}: MessageRecord): MessageDto => ({
  ...message,
  sentAt: createdAt.toISOString(),
});

export const CONTACT_SELECT = {
  id: true,
  clientProfile: { select: { fullName: true } },
  professionalProfile: {
    select: {
      firstName: true,
      lastName: true,
      roleTitle: true,
      applicationStatus: true,
    },
  },
} satisfies Prisma.UserSelect;

export type ContactRecord = Prisma.UserGetPayload<{
  select: typeof CONTACT_SELECT;
}>;

export function toContact({
  id,
  clientProfile,
  professionalProfile: pro,
}: ContactRecord): ContactDto {
  if (pro) {
    return {
      id,
      fullName:
        `${pro.firstName} ${pro.lastName}`.trim() || PROFESSIONAL_NAME_FALLBACK,
      firstName: pro.firstName || PROFESSIONAL_NAME_FALLBACK,
      roleTitle: pro.roleTitle,
      isVerified: pro.applicationStatus === 'APPROVED',
    };
  }
  const fullName = clientProfile?.fullName.trim() || CLIENT_NAME_FALLBACK;
  return {
    id,
    fullName,
    firstName: fullName.split(/\s+/)[0],
    roleTitle: null,
    isVerified: false,
  };
}
