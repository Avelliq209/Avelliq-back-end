import { Controller, Get, Query } from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { ProfessionalBookingDto } from './dto/professional-booking.dto';
import { ScheduleQueryDto } from './dto/schedule-query.dto';
import { ProfessionalBookingsService } from './professional-bookings.service';

@Roles('PROFESSIONAL')
@Controller('professional/bookings')
export class ProfessionalBookingsController {
  constructor(private readonly bookings: ProfessionalBookingsService) {}

  @Get()
  listBookings(
    @CurrentUser() user: AuthenticatedUser,
    @Query() { from, to }: ScheduleQueryDto,
  ): Promise<ProfessionalBookingDto[]> {
    return this.bookings.listBookings(user.id, from, to);
  }
}
