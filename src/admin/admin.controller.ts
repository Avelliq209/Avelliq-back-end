import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';

import { Roles } from '../common/decorators/roles.decorator';
import { AdminBookingsService } from './admin-bookings.service';
import { AdminOverviewService } from './admin-overview.service';
import { AdminPaymentsService } from './admin-payments.service';
import { AdminProfessionalsService } from './admin-professionals.service';
import { AdminReportsService } from './admin-reports.service';
import { AdminReviewsService } from './admin-reviews.service';
import { AdminUsersService } from './admin-users.service';
import {
  AdminBookingsSearchDto,
  AdminCancelBookingDto,
  AdminOverviewQueryDto,
  AdminPaymentsSearchDto,
  AdminProfessionalsSearchDto,
  AdminReportQueryDto,
  AdminReviewsSearchDto,
  AdminUsersSearchDto,
  DecideApplicationDto,
  ModerateReviewDto,
  SetSuspensionDto,
} from './dto/admin-query.dto';
import type {
  AdminActivityDto,
  AdminGrowthPointDto,
  AdminOverviewTotalsDto,
  AdminTopServiceDto,
  AdminBookingDetailDto,
  AdminBookingMetricsDto,
  AdminBookingSummaryDto,
  AdminPageDto,
  AdminPaymentDto,
  AdminPaymentMetricsDto,
  AdminReportDto,
  AdminReviewDto,
  AdminReviewMetricsDto,
  AdminProfessionalDetailDto,
  AdminProfessionalMetricsDto,
  AdminProfessionalSummaryDto,
  AdminUserDetailDto,
  AdminUserMetricsDto,
  AdminUserSummaryDto,
} from './dto/admin-response.dto';

const idPipe = new ParseUUIDPipe({ version: '4' });

@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly overview: AdminOverviewService,
    private readonly users: AdminUsersService,
    private readonly professionals: AdminProfessionalsService,
    private readonly bookings: AdminBookingsService,
    private readonly payments: AdminPaymentsService,
    private readonly reviews: AdminReviewsService,
    private readonly reports: AdminReportsService,
  ) {}

  @Get('overview/totals')
  overviewTotals(
    @Query() { period }: AdminOverviewQueryDto,
  ): Promise<AdminOverviewTotalsDto> {
    return this.overview.totals(period);
  }

  @Get('overview/growth')
  overviewGrowth(
    @Query() { period }: AdminOverviewQueryDto,
  ): Promise<AdminGrowthPointDto[]> {
    return this.overview.growth(period);
  }

  @Get('overview/top-services')
  topServices(): Promise<AdminTopServiceDto[]> {
    return this.overview.topServices();
  }

  @Get('overview/activity')
  recentActivity(): Promise<AdminActivityDto[]> {
    return this.overview.activity();
  }

  @Post('users/search')
  @HttpCode(HttpStatus.OK)
  searchUsers(
    @Body() search: AdminUsersSearchDto,
  ): Promise<AdminPageDto<AdminUserSummaryDto>> {
    return this.users.search(search);
  }

  @Get('users/metrics')
  userMetrics(): Promise<AdminUserMetricsDto> {
    return this.users.metrics();
  }

  @Get('users/:id')
  userDetail(@Param('id', idPipe) id: string): Promise<AdminUserDetailDto> {
    return this.users.detail(id);
  }

  @Put('users/:id/suspension')
  @HttpCode(HttpStatus.NO_CONTENT)
  setSuspension(
    @Param('id', idPipe) id: string,
    @Body() { suspended }: SetSuspensionDto,
  ): Promise<void> {
    return this.users.setSuspension(id, suspended);
  }

  @Post('professionals/search')
  @HttpCode(HttpStatus.OK)
  searchProfessionals(
    @Body() search: AdminProfessionalsSearchDto,
  ): Promise<AdminPageDto<AdminProfessionalSummaryDto>> {
    return this.professionals.search(search);
  }

  @Get('professionals/metrics')
  professionalMetrics(): Promise<AdminProfessionalMetricsDto> {
    return this.professionals.metrics();
  }

  @Get('professionals/:id')
  professionalDetail(
    @Param('id', idPipe) id: string,
  ): Promise<AdminProfessionalDetailDto> {
    return this.professionals.detail(id);
  }

  @Put('professionals/:id/application')
  @HttpCode(HttpStatus.NO_CONTENT)
  decideApplication(
    @Param('id', idPipe) id: string,
    @Body() { decision }: DecideApplicationDto,
  ): Promise<void> {
    return this.professionals.decideApplication(id, decision);
  }

  @Post('bookings/search')
  @HttpCode(HttpStatus.OK)
  searchBookings(
    @Body() search: AdminBookingsSearchDto,
  ): Promise<AdminPageDto<AdminBookingSummaryDto>> {
    return this.bookings.search(search);
  }

  @Get('bookings/metrics')
  bookingMetrics(): Promise<AdminBookingMetricsDto> {
    return this.bookings.metrics();
  }

  @Get('bookings/:reference')
  bookingDetail(
    @Param('reference') reference: string,
  ): Promise<AdminBookingDetailDto> {
    return this.bookings.detail(reference);
  }

  @Post('bookings/:reference/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancelBooking(
    @Param('reference') reference: string,
    @Body() { refund }: AdminCancelBookingDto,
  ): Promise<void> {
    return this.bookings.cancel(reference, refund);
  }

  @Post('payments/search')
  @HttpCode(HttpStatus.OK)
  searchPayments(
    @Body() search: AdminPaymentsSearchDto,
  ): Promise<AdminPageDto<AdminPaymentDto>> {
    return this.payments.search(search);
  }

  @Get('payments/metrics')
  paymentMetrics(): Promise<AdminPaymentMetricsDto> {
    return this.payments.metrics();
  }

  @Post('reviews/search')
  @HttpCode(HttpStatus.OK)
  searchReviews(
    @Body() search: AdminReviewsSearchDto,
  ): Promise<AdminPageDto<AdminReviewDto>> {
    return this.reviews.search(search);
  }

  @Get('reviews/metrics')
  reviewMetrics(): Promise<AdminReviewMetricsDto> {
    return this.reviews.metrics();
  }

  @Put('reviews/:id/status')
  @HttpCode(HttpStatus.NO_CONTENT)
  moderateReview(
    @Param('id', idPipe) id: string,
    @Body() decision: ModerateReviewDto,
  ): Promise<void> {
    return this.reviews.moderate(id, decision);
  }

  @Get('reports')
  report(@Query() { end }: AdminReportQueryDto): Promise<AdminReportDto> {
    return this.reports.report(end);
  }
}
