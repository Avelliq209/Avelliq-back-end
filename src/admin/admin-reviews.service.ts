import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { roundRating } from '../reviews/ratings';
import {
  REVIEW_NOT_FOUND_MESSAGE,
  VISIBLE_REVIEW_WHERE,
} from '../reviews/review-queries';
import {
  ADMIN_REVIEW_SELECT,
  buildReviewWhere,
  REVIEW_QUEUE_ORDER,
  STORED_REVIEW_STATUS,
  toAdminReview,
} from './admin-review-mappers';
import type {
  AdminReviewsSearchDto,
  ModerateReviewDto,
} from './dto/admin-query.dto';
import type {
  AdminPageDto,
  AdminReviewDto,
  AdminReviewMetricsDto,
} from './dto/admin-response.dto';

@Injectable()
export class AdminReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    search: AdminReviewsSearchDto,
  ): Promise<AdminPageDto<AdminReviewDto>> {
    const { page, pageSize } = search;
    const where = buildReviewWhere(search);
    const [rows, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        select: ADMIN_REVIEW_SELECT,
        orderBy: REVIEW_QUEUE_ORDER,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.review.count({ where }),
    ]);

    return { items: rows.map(toAdminReview), total, page, pageSize };
  }

  async metrics(): Promise<AdminReviewMetricsDto> {
    const [visible, flagged, hidden] = await Promise.all([
      this.prisma.review.aggregate({
        where: VISIBLE_REVIEW_WHERE,
        _avg: { rating: true },
        _count: { _all: true },
      }),
      this.prisma.review.count({ where: { status: 'FLAGGED' } }),
      this.prisma.review.count({ where: { status: 'HIDDEN' } }),
    ]);

    return {
      averageRating: roundRating(visible._avg.rating),
      total: visible._count._all + hidden,
      flagged,
      hidden,
    };
  }

  /** Publishing a flagged review closes its report; publishing a hidden one restores it. */
  async moderate(id: string, { status }: ModerateReviewDto): Promise<void> {
    const { count } = await this.prisma.review.updateMany({
      where: { id },
      data: { status: STORED_REVIEW_STATUS[status], moderatedAt: new Date() },
    });
    if (count === 0) throw new NotFoundException(REVIEW_NOT_FOUND_MESSAGE);
  }
}
