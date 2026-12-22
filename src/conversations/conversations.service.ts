import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { SCHEDULED_BOOKING_STATUSES } from '../bookings/booking-queries';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import {
  conversationLink,
  notificationTemplates,
} from '../notifications/notification-templates';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationEventsService } from './conversation-events.service';
import { conversationIdFor } from './conversation-id';
import {
  CONTACT_SELECT,
  type ContactRecord,
  type ConversationDto,
  MESSAGE_SELECT,
  type MessageDto,
  type MessagePageDto,
  toContact,
  toMessage,
} from './dto/conversation.dto';
import type { SendMessageDto } from './dto/send-message.dto';

const MAX_CONVERSATIONS = 500;
const MESSAGE_PAGE_SIZE = 50;
const NO_BOOKING_MESSAGE =
  'You can message each other once you have a booking together.';

@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: ConversationEventsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Started conversations, latest first, then booked contacts nobody has written to yet. */
  async list(user: AuthenticatedUser): Promise<ConversationDto[]> {
    const [participations, unreadCounts, bookedContacts] = await Promise.all([
      this.prisma.conversationParticipant.findMany({
        where: { userId: user.id },
        orderBy: { conversation: { updatedAt: 'desc' } },
        take: MAX_CONVERSATIONS,
        select: {
          conversationId: true,
          archivedAt: true,
          conversation: {
            select: {
              participants: {
                where: { userId: { not: user.id } },
                select: {
                  lastReadAt: true,
                  user: { select: CONTACT_SELECT },
                },
              },
              messages: {
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                take: 1,
                select: MESSAGE_SELECT,
              },
            },
          },
        },
      }),
      this.countUnreadByConversation(user.id),
      this.findBookedContacts(user),
    ]);

    const bookedIds = new Set(bookedContacts.map(({ id }) => id));

    const started = participations.flatMap(
      ({ conversationId, archivedAt, conversation }) => {
        const lastMessage = conversation.messages.at(0);
        return conversation.participants.map(
          ({ user: contact, lastReadAt }): ConversationDto => ({
            contact: toContact(contact),
            lastMessage: lastMessage ? toMessage(lastMessage) : null,
            unreadCount: unreadCounts.get(conversationId) ?? 0,
            contactLastReadAt: lastReadAt?.toISOString() ?? null,
            canMessage: bookedIds.has(contact.id),
            isArchived:
              archivedAt !== null &&
              (!lastMessage || lastMessage.createdAt <= archivedAt),
          }),
        );
      },
    );

    const startedIds = new Set(started.map(({ contact }) => contact.id));
    const notStarted = bookedContacts
      .filter(({ id }) => !startedIds.has(id))
      .map((contact): ConversationDto => ({
        contact: toContact(contact),
        lastMessage: null,
        unreadCount: 0,
        contactLastReadAt: null,
        canMessage: true,
        isArchived: false,
      }));

    return [...started, ...notStarted];
  }

  /** The id comes from both participants, so a caller can only ever reach their own conversations. */
  async listMessages(
    userId: string,
    contactId: string,
    before?: string,
  ): Promise<MessagePageDto> {
    const messages = await this.prisma.message.findMany({
      where: { conversationId: conversationIdFor(userId, contactId) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MESSAGE_PAGE_SIZE + 1,
      ...(before && { cursor: { id: before }, skip: 1 }),
      select: MESSAGE_SELECT,
    });

    return {
      items: messages.slice(0, MESSAGE_PAGE_SIZE).map(toMessage).reverse(),
      hasEarlier: messages.length > MESSAGE_PAGE_SIZE,
    };
  }

  async sendMessage(
    user: AuthenticatedUser,
    contactId: string,
    { id, body }: SendMessageDto,
  ): Promise<MessageDto> {
    const conversationId = conversationIdFor(user.id, contactId);
    const [bookingCount, conversationCount, sender] = await Promise.all([
      this.prisma.booking.count({
        where: { ...this.bookedWith(user), ...this.contactIs(user, contactId) },
      }),
      this.prisma.conversation.count({ where: { id: conversationId } }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: user.id },
        select: CONTACT_SELECT,
      }),
    ]);
    if (bookingCount === 0) throw new ForbiddenException(NO_BOOKING_MESSAGE);
    if (conversationCount === 0) {
      await this.startConversation(conversationId, [user.id, contactId]);
    }

    const sentAt = new Date();
    const record = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          id,
          conversationId,
          senderId: user.id,
          body,
          createdAt: sentAt,
        },
        select: MESSAGE_SELECT,
      });
      // The inbox is ordered by this.
      await tx.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: sentAt },
        select: { id: true },
      });
      await this.notifications.replaceByLink(
        {
          userId: contactId,
          ...notificationTemplates.newMessage(
            toContact(sender).fullName,
            conversationLink(
              user.role === 'CLIENT' ? 'PROFESSIONAL' : 'CLIENT',
              user.id,
            ),
          ),
        },
        tx,
      );
      return created;
    });

    const message = toMessage(record);
    this.events.publish(contactId, {
      type: 'message',
      contactId: user.id,
      message,
    });
    // The sender may have the conversation open in another tab.
    this.events.publish(user.id, { type: 'message', contactId, message });
    return message;
  }

  async markRead(
    { id: userId, role }: AuthenticatedUser,
    contactId: string,
  ): Promise<void> {
    const lastReadAt = new Date();
    const { count } = await this.prisma.conversationParticipant.updateMany({
      where: { userId, conversationId: conversationIdFor(userId, contactId) },
      data: { lastReadAt },
    });
    if (count === 0) return;
    await this.notifications.markReadByLink(
      userId,
      conversationLink(role, contactId),
    );

    const read = {
      type: 'read' as const,
      readerId: userId,
      readAt: lastReadAt.toISOString(),
    };
    this.events.publish(contactId, { ...read, contactId: userId });
    this.events.publish(userId, { ...read, contactId });
  }

  /** Only the caller's inbox changes; the contact is not told. */
  async setArchived(
    userId: string,
    contactId: string,
    isArchived: boolean,
  ): Promise<void> {
    const { count } = await this.prisma.conversationParticipant.updateMany({
      where: { userId, conversationId: conversationIdFor(userId, contactId) },
      data: { archivedAt: isArchived ? new Date() : null },
    });
    if (count === 0) throw new NotFoundException('Conversation not found.');
  }

  /** Both people may write first at once, so rows the other request already added are skipped. */
  private async startConversation(id: string, userIds: string[]) {
    await this.prisma.$transaction([
      this.prisma.conversation.createMany({
        data: { id },
        skipDuplicates: true,
      }),
      this.prisma.conversationParticipant.createMany({
        data: userIds.map((userId) => ({ conversationId: id, userId })),
        skipDuplicates: true,
      }),
    ]);
  }

  private bookedWith({ id, role }: AuthenticatedUser) {
    return {
      ...(role === 'CLIENT' ? { clientId: id } : { professionalId: id }),
      status: { in: SCHEDULED_BOOKING_STATUSES },
    };
  }

  private contactIs({ role }: AuthenticatedUser, contactId: string) {
    return role === 'CLIENT'
      ? { professionalId: contactId }
      : { clientId: contactId };
  }

  private findBookedContacts(
    user: AuthenticatedUser,
  ): Promise<ContactRecord[]> {
    const some = this.bookedWith(user);
    return this.prisma.user.findMany({
      where:
        user.role === 'CLIENT'
          ? { professionalBookings: { some } }
          : { clientBookings: { some } },
      orderBy: { createdAt: 'desc' },
      take: MAX_CONVERSATIONS,
      select: CONTACT_SELECT,
    });
  }

  private async countUnreadByConversation(
    userId: string,
  ): Promise<Map<string, number>> {
    // Prisma's query API cannot compare two columns, so the read cut-off check is done in SQL.
    const rows = await this.prisma.$queryRaw<
      { conversationId: string; count: number }[]
    >`
      SELECT m."conversationId", COUNT(*)::int AS count
      FROM messages m
      JOIN conversation_participants p
        ON p."conversationId" = m."conversationId" AND p."userId" = ${userId}::uuid
      WHERE m."senderId" <> ${userId}::uuid
        AND (p."lastReadAt" IS NULL OR m."createdAt" > p."lastReadAt")
      GROUP BY m."conversationId"
    `;
    return new Map(
      rows.map(({ conversationId, count }) => [conversationId, count]),
    );
  }
}
