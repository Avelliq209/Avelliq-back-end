import { OPEN_CARE_REQUEST_WHERE } from '../care-requests/care-request-options';
import { Injectable, UnauthorizedException } from '@nestjs/common';

import { upcomingBookingsWhere } from '../bookings/booking-queries';
import {
  BOOKING_SUMMARY_SELECT,
  toBookingSummary,
} from '../bookings/dto/booking-summary.dto';
import { PrismaService } from '../prisma/prisma.service';
import { formatCityState } from '../professionals/dto/professional-profile.dto';
import { professionalName } from '../professionals/professional-name';
import type {
  DashboardHeaderDto,
  DashboardOverviewDto,
} from './dto/dashboard-response.dto';

export const firstNameOf = (fullName: string) =>
  fullName.trim().split(/\s+/)[0] ?? fullName;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getHeader(userId: string): Promise<DashboardHeaderDto> {
    const [user, unreadNotifications] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          email: true,
          clientProfile: { select: { fullName: true, city: true } },
          professionalProfile: {
            select: {
              firstName: true,
              lastName: true,
              city: true,
              state: true,
            },
          },
        },
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    if (!user) throw new UnauthorizedException();

    const { clientProfile: client, professionalProfile: pro } = user;
    const fullName =
      client?.fullName ?? (pro ? professionalName(pro) : user.email);

    return {
      fullName,
      firstName: pro?.firstName ?? firstNameOf(fullName),
      location: client?.city ?? (pro ? formatCityState(pro) || null : null),
      unreadNotifications,
    };
  }

  async getOverview(
    userId: string,
    now = new Date(),
  ): Promise<DashboardOverviewDto> {
    const upcoming = upcomingBookingsWhere(userId, now);

    const [
      upcomingBookings,
      nextBooking,
      activeCareRequests,
      newApplicants,
      savedProfessionals,
      unreadMessages,
    ] = await Promise.all([
      this.prisma.booking.count({ where: upcoming }),
      this.prisma.booking.findFirst({
        where: upcoming,
        orderBy: { startsAt: 'asc' },
        select: BOOKING_SUMMARY_SELECT,
      }),
      this.prisma.careRequest.count({
        where: { clientId: userId, ...OPEN_CARE_REQUEST_WHERE(now) },
      }),
      this.prisma.careRequestApplication.count({
        where: {
          viewedAt: null,
          careRequest: { clientId: userId, ...OPEN_CARE_REQUEST_WHERE(now) },
        },
      }),
      this.prisma.savedProfessional.count({ where: { clientId: userId } }),
      this.countUnreadMessages(userId),
    ]);

    return {
      upcomingBookings,
      nextBooking: nextBooking ? toBookingSummary(nextBooking) : null,
      activeCareRequests,
      newApplicants,
      savedProfessionals,
      unreadMessages,
    };
  }

  /** Messages from others sent after the user last read each conversation. */
  private async countUnreadMessages(userId: string): Promise<number> {
    // Prisma's query API cannot compare two columns, so the read cut-off check is done in SQL.
    const [{ count }] = await this.prisma.$queryRaw<[{ count: number }]>`
      SELECT COUNT(*)::int AS count
      FROM messages m
      JOIN conversation_participants p
        ON p."conversationId" = m."conversationId" AND p."userId" = ${userId}::uuid
      WHERE m."senderId" <> ${userId}::uuid
        AND (p."lastReadAt" IS NULL OR m."createdAt" > p."lastReadAt")
    `;
    return count;
  }
}
