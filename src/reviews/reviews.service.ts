import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  BOOKING_NOT_FOUND_MESSAGE,
  VISIBLE_BOOKING_STATUSES,
} from '../bookings/booking-queries';
import type { Prisma } from '../generated/prisma/client';
import type { BookingStatus } from '../generated/prisma/enums';
import { notificationTemplates } from '../notifications/notification-templates';
import { NotificationsService } from '../notifications/notifications.service';
import { isUniqueConstraintError } from '../prisma/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { pageCountFor } from '../professionals/professional-search';
import { LISTED_PROFILE_WHERE } from '../professionals/profile-completion';
import {
  PUBLIC_REVIEW_SELECT,
  type PublicReviewDto,
  type RatingCountsDto,
  RECEIVED_REVIEW_SELECT,
  type ReceivedReviewDto,
  type ReviewPageDto,
  toPublicReview,
  toReceivedReview,
} from './dto/review.dto';
import {
  type CreateReviewDto,
  MAX_RATING,
  MIN_RATING,
  type ReceivedReviewsQueryDto,
} from './dto/review-input.dto';
import {
  REVIEW_NOT_FOUND_MESSAGE,
  VISIBLE_REVIEW_WHERE,
} from './review-queries';

const PAGE_SIZE = 10;

/** Confirmed bookings count as completed once they end; nothing updates their status. */
const REVIEWABLE_STATUSES: BookingStatus[] = ['CONFIRMED', 'COMPLETED'];

const NEWEST_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.ReviewOrderByWithRelationInput[];

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** One review per booking, once the care has ended. */
  async create(
    clientId: string,
    reference: string,
    { rating, comment }: CreateReviewDto,
    now = new Date(),
  ): Promise<void> {
    const booking = await this.prisma.booking.findFirst({
      where: { clientId, reference, status: { in: VISIBLE_BOOKING_STATUSES } },
      select: { id: true, professionalId: true, status: true, endsAt: true },
    });
    if (!booking) throw new NotFoundException(BOOKING_NOT_FOUND_MESSAGE);
    if (!REVIEWABLE_STATUSES.includes(booking.status) || booking.endsAt > now) {
      throw new ConflictException(
        'You can review a booking once the care is complete.',
      );
    }

    const { id: bookingId, professionalId } = booking;
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.review.create({
          data: { bookingId, professionalId, rating, comment },
        });
        await this.notifications.notify(
          [
            {
              userId: professionalId,
              ...notificationTemplates.reviewReceived(rating),
            },
          ],
          tx,
        );
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('You have already reviewed this booking.');
      }
      throw error;
    }
  }

  /** Reviews on a public profile; professionals who are not listed have none to show. */
  async listPublic(
    professionalId: string,
    page = 1,
  ): Promise<ReviewPageDto<PublicReviewDto>> {
    const where: Prisma.ReviewWhereInput = {
      ...VISIBLE_REVIEW_WHERE,
      professionalId,
      professional: { professionalProfile: { is: LISTED_PROFILE_WHERE } },
    };
    const paging = await this.paginate(where, page);
    const reviews = await this.prisma.review.findMany({
      where,
      orderBy: NEWEST_FIRST,
      skip: (paging.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: PUBLIC_REVIEW_SELECT,
    });
    return { items: reviews.map(toPublicReview), ...paging };
  }

  async listReceived(
    professionalId: string,
    { page = 1, rating }: ReceivedReviewsQueryDto,
  ): Promise<ReviewPageDto<ReceivedReviewDto>> {
    const where: Prisma.ReviewWhereInput = {
      ...VISIBLE_REVIEW_WHERE,
      professionalId,
      rating,
    };
    const paging = await this.paginate(where, page);
    const reviews = await this.prisma.review.findMany({
      where,
      orderBy: NEWEST_FIRST,
      skip: (paging.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: RECEIVED_REVIEW_SELECT,
    });
    return { items: reviews.map(toReceivedReview), ...paging };
  }

  async countRatings(professionalId: string): Promise<RatingCountsDto> {
    const groups = await this.prisma.review.groupBy({
      by: ['rating'],
      where: { ...VISIBLE_REVIEW_WHERE, professionalId },
      _count: { _all: true },
    });
    const counts: Record<number, number> = {};
    for (let stars = MIN_RATING; stars <= MAX_RATING; stars++) {
      counts[stars] =
        groups.find(({ rating }) => rating === stars)?._count._all ?? 0;
    }
    return { counts };
  }

  /** Posts the public reply, or replaces the current one. */
  async reply(
    professionalId: string,
    reviewId: string,
    reply: string,
  ): Promise<ReceivedReviewDto> {
    const review = await this.prisma.review.findFirst({
      where: { ...VISIBLE_REVIEW_WHERE, id: reviewId, professionalId },
      select: { reply: true, booking: { select: { clientId: true } } },
    });
    if (!review) throw new NotFoundException(REVIEW_NOT_FOUND_MESSAGE);

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.review.update({
        where: { id: reviewId },
        data: { reply, repliedAt: new Date() },
        select: {
          ...RECEIVED_REVIEW_SELECT,
          professional: {
            select: { professionalProfile: { select: { firstName: true } } },
          },
        },
      });
      if (review.reply === null) {
        const firstName = saved.professional.professionalProfile?.firstName;
        await this.notifications.notify(
          [
            {
              userId: review.booking.clientId,
              ...notificationTemplates.reviewReplied(
                firstName ?? 'Your professional',
              ),
            },
          ],
          tx,
        );
      }
      return saved;
    });
    return toReceivedReview(updated);
  }

  async deleteReply(professionalId: string, reviewId: string): Promise<void> {
    const { count } = await this.prisma.review.updateMany({
      where: { id: reviewId, professionalId },
      data: { reply: null, repliedAt: null },
    });
    if (count === 0) throw new NotFoundException(REVIEW_NOT_FOUND_MESSAGE);
  }

  /** Asks an admin to check a review. It stays public meanwhile, and can be reported once. */
  async report(
    professionalId: string,
    reviewId: string,
    reportReason: string,
  ): Promise<void> {
    const review = await this.prisma.review.findFirst({
      where: { ...VISIBLE_REVIEW_WHERE, id: reviewId, professionalId },
      select: { id: true },
    });
    if (!review) throw new NotFoundException(REVIEW_NOT_FOUND_MESSAGE);

    const { count } = await this.prisma.review.updateMany({
      where: { id: reviewId, status: 'PUBLISHED', reportedAt: null },
      data: { status: 'FLAGGED', reportReason, reportedAt: new Date() },
    });
    if (count === 0) {
      throw new ConflictException('You have already reported this review.');
    }
  }

  /** Clamps the page to the last one, as Find Care does. */
  private async paginate(where: Prisma.ReviewWhereInput, page: number) {
    const total = await this.prisma.review.count({ where });
    const pageCount = pageCountFor(total, PAGE_SIZE);
    return {
      total,
      page: Math.min(page, pageCount),
      pageSize: PAGE_SIZE,
      pageCount,
    };
  }
}
