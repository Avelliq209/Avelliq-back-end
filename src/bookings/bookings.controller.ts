import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { BookingReceiptsService } from './booking-receipts.service';
import { BookingsService } from './bookings.service';
import type {
  BookingDetailDto,
  CreateBookingResultDto,
} from './dto/booking-detail.dto';
import type { BookingSummaryDto } from './dto/booking-summary.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { RescheduleBookingDto } from './dto/reschedule-booking.dto';
import { ScheduleQueryDto } from './dto/schedule-query.dto';

@Roles('CLIENT')
@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly receipts: BookingReceiptsService,
  ) {}

  @Get()
  listBookings(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<BookingDetailDto[]> {
    return this.bookings.listBookings(user.id);
  }

  @Post()
  createBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBookingDto,
  ): Promise<CreateBookingResultDto> {
    return this.bookings.createBooking(user.id, dto);
  }

  @Get('schedule')
  getSchedule(
    @CurrentUser() user: AuthenticatedUser,
    @Query() { from, to }: ScheduleQueryDto,
  ): Promise<BookingSummaryDto[]> {
    return this.bookings.getSchedule(user.id, from, to);
  }

  @Get(':reference')
  getBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reference') reference: string,
  ): Promise<BookingDetailDto> {
    return this.bookings.getBooking(user.id, reference);
  }

  @Get(':reference/receipt')
  @Header('Cache-Control', 'private, no-store')
  async getReceipt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reference') reference: string,
  ): Promise<StreamableFile> {
    const pdf = await this.receipts.getReceiptPdf(user.id, reference);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: 'attachment; filename="avelliq-receipt.pdf"',
    });
  }

  @Post(':reference/payment/sync')
  syncPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reference') reference: string,
  ): Promise<BookingDetailDto> {
    return this.bookings.syncPayment(user.id, reference);
  }

  @Post(':reference/cancel')
  @HttpCode(HttpStatus.OK)
  cancelBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reference') reference: string,
    @Body() dto: CancelBookingDto,
  ): Promise<BookingDetailDto> {
    return this.bookings.cancelBooking(user.id, reference, dto);
  }

  @Post(':reference/reschedule')
  @HttpCode(HttpStatus.OK)
  rescheduleBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reference') reference: string,
    @Body() dto: RescheduleBookingDto,
  ): Promise<BookingDetailDto> {
    return this.bookings.rescheduleBooking(user.id, reference, dto);
  }
}
