import { Injectable, NotFoundException } from '@nestjs/common';

import { notificationTemplates } from '../notifications/notification-templates';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildProfessionalWhere,
  PROFESSIONAL_ROW_SELECT,
  toProfessionalDetail,
  toProfessionalSummary,
} from './admin-mappers';
import type {
  AdminProfessionalsSearchDto,
  ApplicationDecision,
} from './dto/admin-query.dto';
import type {
  AdminPageDto,
  AdminProfessionalDetailDto,
  AdminProfessionalMetricsDto,
  AdminProfessionalSummaryDto,
} from './dto/admin-response.dto';

const NOT_FOUND_MESSAGE = 'Professional not found.';

const DECISIONS = {
  approved: {
    status: 'APPROVED',
    notification: notificationTemplates.applicationApproved(),
  },
  rejected: {
    status: 'REJECTED',
    notification: notificationTemplates.applicationRejected(),
  },
} as const;

@Injectable()
export class AdminProfessionalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async search(
    search: AdminProfessionalsSearchDto,
  ): Promise<AdminPageDto<AdminProfessionalSummaryDto>> {
    const where = buildProfessionalWhere(search);
    const [rows, total] = await Promise.all([
      this.prisma.professionalProfile.findMany({
        where,
        select: PROFESSIONAL_ROW_SELECT,
        orderBy: [{ user: { createdAt: 'desc' } }, { userId: 'asc' }],
        skip: (search.page - 1) * search.pageSize,
        take: search.pageSize,
      }),
      this.prisma.professionalProfile.count({ where }),
    ]);

    return {
      items: rows.map(toProfessionalSummary),
      total,
      page: search.page,
      pageSize: search.pageSize,
    };
  }

  async metrics(): Promise<AdminProfessionalMetricsDto> {
    const groups = await this.prisma.professionalProfile.groupBy({
      by: ['applicationStatus'],
      _count: { _all: true },
      orderBy: { applicationStatus: 'asc' },
    });
    const countFor = (status: (typeof groups)[number]['applicationStatus']) =>
      groups.find((group) => group.applicationStatus === status)?._count._all ??
      0;

    const verified = countFor('APPROVED');
    const pendingReview = countFor('PENDING_REVIEW');
    const actionRequired = countFor('REJECTED');

    return {
      total: verified + pendingReview + actionRequired,
      verified,
      pendingReview,
      actionRequired,
    };
  }

  async detail(id: string): Promise<AdminProfessionalDetailDto> {
    const row = await this.prisma.professionalProfile.findUnique({
      where: { userId: id },
      select: PROFESSIONAL_ROW_SELECT,
    });
    if (!row) throw new NotFoundException(NOT_FOUND_MESSAGE);

    return toProfessionalDetail(row);
  }

  /** Repeating a decision changes nothing, so the professional hears about each one once. */
  async decideApplication(
    id: string,
    decision: ApplicationDecision,
  ): Promise<void> {
    const { status, notification } = DECISIONS[decision];

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.professionalProfile.updateMany({
        where: { userId: id, applicationStatus: { not: status } },
        data: { applicationStatus: status },
      });
      if (count === 0) {
        const exists = await tx.professionalProfile.count({
          where: { userId: id },
        });
        if (exists === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
        return;
      }
      await this.notifications.notify([{ userId: id, ...notification }], tx);
    });
  }
}
