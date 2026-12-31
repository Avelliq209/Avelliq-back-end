import { Injectable, NotFoundException } from '@nestjs/common';

import { SessionsService } from '../auth/sessions.service';
import type { Role } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { bookingStatusWhere } from './admin-booking-mappers';
import {
  ACTIVE_BOOKING_STATUSES,
  buildUserWhere,
  DIRECTORY_ROLES,
  toUserDetail,
  toUserSummary,
  UPCOMING_BOOKING_STATUSES,
  USER_ROW_SELECT,
  type UserDetailExtras,
} from './admin-mappers';
import type { AdminUsersSearchDto } from './dto/admin-query.dto';
import type {
  AdminPageDto,
  AdminUserDetailDto,
  AdminUserMetricsDto,
  AdminUserSummaryDto,
} from './dto/admin-response.dto';

const NOT_FOUND_MESSAGE = 'User not found.';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
  ) {}

  async search(
    search: AdminUsersSearchDto,
  ): Promise<AdminPageDto<AdminUserSummaryDto>> {
    const where = buildUserWhere(search, new Date());
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: USER_ROW_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (search.page - 1) * search.pageSize,
        take: search.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: rows.map(toUserSummary),
      total,
      page: search.page,
      pageSize: search.pageSize,
    };
  }

  async metrics(): Promise<AdminUserMetricsDto> {
    const now = new Date();
    const startOfMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    const inDirectory = { role: { in: DIRECTORY_ROLES } };

    const [total, active, newThisMonth, suspended] = await Promise.all([
      this.prisma.user.count({ where: inDirectory }),
      this.prisma.user.count({
        where: {
          ...inDirectory,
          emailVerifiedAt: { not: null },
          suspendedAt: null,
        },
      }),
      this.prisma.user.count({
        where: { ...inDirectory, createdAt: { gte: startOfMonth } },
      }),
      this.prisma.user.count({
        where: { ...inDirectory, suspendedAt: { not: null } },
      }),
    ]);

    return { total, active, newThisMonth, suspended };
  }

  async detail(id: string): Promise<AdminUserDetailDto> {
    const row = await this.prisma.user.findFirst({
      where: { id, role: { in: DIRECTORY_ROLES } },
      select: USER_ROW_SELECT,
    });
    if (!row) throw new NotFoundException(NOT_FOUND_MESSAGE);

    return toUserDetail(row, await this.detailExtras(row.id, row.role));
  }

  /**
   * Suspending signs the user out everywhere; an access token already issued works until it
   * expires. Bookings stay in place for an admin to cancel. Admins cannot be suspended here.
   */
  async setSuspension(
    id: string,
    suspended: boolean,
    now = new Date(),
  ): Promise<void> {
    const user = { id, role: { in: DIRECTORY_ROLES } };

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { ...user, suspendedAt: suspended ? null : { not: null } },
        data: { suspendedAt: suspended ? now : null },
      });
      if (count === 0) {
        const exists = await tx.user.count({ where: user });
        if (exists === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
        return;
      }
      if (suspended) await this.sessions.revokeAllForUser(id, tx);
    });
  }

  private async detailExtras(
    userId: string,
    role: Role,
  ): Promise<UserDetailExtras> {
    const now = new Date();
    const party =
      role === 'PROFESSIONAL'
        ? { professionalId: userId }
        : { clientId: userId };
    const upcoming = {
      ...party,
      status: { in: UPCOMING_BOOKING_STATUSES },
      startsAt: { gte: now },
    };

    const [
      lastSession,
      upcomingCount,
      completedCount,
      paid,
      nextBooking,
      latestBooking,
    ] = await Promise.all([
      this.prisma.session.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
      this.prisma.booking.count({ where: upcoming }),
      this.prisma.booking.count({
        where: { ...party, ...bookingStatusWhere('completed', now) },
      }),
      this.prisma.booking.aggregate({
        where: {
          ...party,
          status: { in: ACTIVE_BOOKING_STATUSES },
          paidAt: { not: null },
        },
        _sum: { totalCents: true },
      }),
      this.prisma.booking.findFirst({
        where: upcoming,
        orderBy: { startsAt: 'asc' },
        select: { serviceDetail: true, serviceCategory: true, startsAt: true },
      }),
      this.prisma.booking.findFirst({
        where: { ...party, status: { not: 'AWAITING_PAYMENT' } },
        orderBy: { createdAt: 'desc' },
        select: { status: true, createdAt: true },
      }),
    ]);

    return {
      lastActiveAt: lastSession?.createdAt ?? null,
      bookings: {
        upcoming: upcomingCount,
        completed: completedCount,
        totalCents: paid._sum.totalCents ?? 0,
      },
      upcomingBooking: nextBooking && {
        service: nextBooking.serviceDetail || nextBooking.serviceCategory,
        startsAt: nextBooking.startsAt,
      },
      latestBooking,
    };
  }
}
