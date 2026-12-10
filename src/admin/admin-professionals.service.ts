import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import {
  buildProfessionalWhere,
  PROFESSIONAL_ROW_SELECT,
  toProfessionalDetail,
  toProfessionalSummary,
} from './admin-mappers';
import type { AdminProfessionalsQueryDto } from './dto/admin-query.dto';
import type {
  AdminPageDto,
  AdminProfessionalDetailDto,
  AdminProfessionalMetricsDto,
  AdminProfessionalSummaryDto,
} from './dto/admin-response.dto';

@Injectable()
export class AdminProfessionalsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: AdminProfessionalsQueryDto,
  ): Promise<AdminPageDto<AdminProfessionalSummaryDto>> {
    const where = buildProfessionalWhere(query);
    const [rows, total] = await Promise.all([
      this.prisma.professionalProfile.findMany({
        where,
        select: PROFESSIONAL_ROW_SELECT,
        orderBy: [{ user: { createdAt: 'desc' } }, { userId: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.professionalProfile.count({ where }),
    ]);

    return {
      items: rows.map(toProfessionalSummary),
      total,
      page: query.page,
      pageSize: query.pageSize,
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
    if (!row) throw new NotFoundException('Professional not found.');

    return toProfessionalDetail(row);
  }
}
