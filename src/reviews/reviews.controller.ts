import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';

import { BookingsService } from '../bookings/bookings.service';
import type { BookingDetailDto } from '../bookings/dto/booking-detail.dto';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type {
  PublicReviewDto,
  RatingCountsDto,
  ReceivedReviewDto,
  ReviewPageDto,
} from './dto/review.dto';
import {
  CreateReviewDto,
  ReceivedReviewsQueryDto,
  ReplyToReviewDto,
  ReportReviewDto,
  ReviewPageQueryDto,
} from './dto/review-input.dto';
import { ReviewsService } from './reviews.service';

const idPipe = new ParseUUIDPipe({ version: '4' });

@Controller()
export class ReviewsController {
  constructor(
    private readonly reviews: ReviewsService,
    private readonly bookings: BookingsService,
  ) {}

  @Roles('CLIENT')
  @Post('bookings/:reference/review')
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reference') reference: string,
    @Body() dto: CreateReviewDto,
  ): Promise<BookingDetailDto> {
    await this.reviews.create(user.id, reference, dto);
    return this.bookings.getBooking(user.id, reference);
  }

  /** Professionals use it to preview their own profile. */
  @Roles('CLIENT', 'PROFESSIONAL')
  @Get('professionals/:id/reviews')
  listPublic(
    @Param('id', idPipe) id: string,
    @Query() { page }: ReviewPageQueryDto,
  ): Promise<ReviewPageDto<PublicReviewDto>> {
    return this.reviews.listPublic(id, page);
  }
}

/** The reviews a professional has received. */
@Roles('PROFESSIONAL')
@Controller('professional/reviews')
export class ProfessionalReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ReceivedReviewsQueryDto,
  ): Promise<ReviewPageDto<ReceivedReviewDto>> {
    return this.reviews.listReceived(user.id, query);
  }

  @Get('summary')
  summarize(@CurrentUser() user: AuthenticatedUser): Promise<RatingCountsDto> {
    return this.reviews.countRatings(user.id);
  }

  @Put(':id/reply')
  reply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body() { reply }: ReplyToReviewDto,
  ): Promise<ReceivedReviewDto> {
    return this.reviews.reply(user.id, id, reply);
  }

  @Delete(':id/reply')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteReply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    return this.reviews.deleteReply(user.id, id);
  }

  @Post(':id/report')
  @HttpCode(HttpStatus.NO_CONTENT)
  report(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body() { reason }: ReportReviewDto,
  ): Promise<void> {
    return this.reviews.report(user.id, id, reason);
  }
}
