import { Injectable, NotFoundException } from '@nestjs/common';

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

@Injectable()
export class AdminUsersService {
  constructor(private readonly prisma: PrismaService) {}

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

    const [total, active, newThisMonth] = await Promise.all([
      this.prisma.user.count({ where: inDirectory }),
      this.prisma.user.count({
        where: { ...inDirectory, emailVerifiedAt: { not: null } },
      }),
      this.prisma.user.count({
        where: { ...inDirectory, createdAt: { gte: startOfMonth } },
      }),
    ]);

    return { total, active, newThisMonth, suspended: 0 };
  }

  async detail(id: string): Promise<AdminUserDetailDto> {
    const row = await this.prisma.user.findFirst({
      where: { id, role: { in: DIRECTORY_ROLES } },
      select: USER_ROW_SELECT,
    });
    if (!row) throw new NotFoundException('User not found.');

    return toUserDetail(row, await this.detailExtras(row.id, row.role));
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
