import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import {
  ADMIN_PAYMENT_SELECT,
  buildPaymentWhere,
  PAYMENT_STATUS_WHERE,
  toAdminPayment,
} from './admin-payment-mappers';
import type {
  AdminPaymentsSearchDto,
  AdminPaymentStatus,
} from './dto/admin-query.dto';
import type {
  AdminPageDto,
  AdminPaymentDto,
  AdminPaymentMetricsDto,
} from './dto/admin-response.dto';

@Injectable()
export class AdminPaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    search: AdminPaymentsSearchDto,
    now = new Date(),
  ): Promise<AdminPageDto<AdminPaymentDto>> {
    const { page, pageSize } = search;
    const where = buildPaymentWhere(search, now);
    const [rows, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        select: ADMIN_PAYMENT_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return { items: rows.map(toAdminPayment), total, page, pageSize };
  }

  async metrics(): Promise<AdminPaymentMetricsDto> {
    const [collectedCents, pendingCents, refundedCents, failedCount] =
      await Promise.all([
        this.totalCents('paid'),
        this.totalCents('pending'),
        this.totalCents('refunded'),
        this.prisma.booking.count({ where: PAYMENT_STATUS_WHERE.failed }),
      ]);

    return { collectedCents, pendingCents, refundedCents, failedCount };
  }

  private async totalCents(status: AdminPaymentStatus): Promise<number> {
    const { _sum } = await this.prisma.booking.aggregate({
      where: PAYMENT_STATUS_WHERE[status],
      _sum: { totalCents: true },
    });
    return _sum.totalCents ?? 0;
  }
}
