import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { overlappingSlotWhere } from '../bookings/booking-queries';
import { assertTimeRange } from '../bookings/booking-rules';
import { PrismaService } from '../prisma/prisma.service';
import { LISTED_PROFILE_WHERE } from '../professionals/profile-completion';
import type {
  BlockedTimeDto,
  UnavailableTimeDto,
} from './dto/blocked-time.dto';
import type { CreateBlockedTimeDto } from './dto/create-blocked-time.dto';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Half a year back and ahead fit in one request. */
const MAX_RANGE_DAYS = 366;
const MAX_BLOCKS_PER_REQUEST = 500;
/** Mirrored by MAX_BLOCK_DAYS_AHEAD in the client. */
const MAX_BLOCK_DAYS_AHEAD = 180;
/** A day lasts 25 hours when daylight saving time ends. */
const MAX_BLOCK_HOURS = 25;

const BLOCKED_TIME_SELECT = {
  id: true,
  startsAt: true,
  endsAt: true,
  isFullDay: true,
} as const;

@Injectable()
export class BlockedTimesService {
  constructor(private readonly prisma: PrismaService) {}

  /** The professional's own blocked time touching [from, to), earliest first. */
  async list(
    professionalId: string,
    from: Date,
    to: Date,
  ): Promise<BlockedTimeDto[]> {
    assertTimeRange(from, to, MAX_RANGE_DAYS);

    return this.prisma.blockedTime.findMany({
      where: overlappingSlotWhere({
        professionalId,
        startsAt: from,
        endsAt: to,
      }),
      orderBy: { startsAt: 'asc' },
      take: MAX_BLOCKS_PER_REQUEST,
      select: BLOCKED_TIME_SELECT,
    });
  }

  /** Empty for professionals clients cannot book. */
  async listForClients(
    professionalId: string,
    from: Date,
    to: Date,
  ): Promise<UnavailableTimeDto[]> {
    assertTimeRange(from, to, MAX_RANGE_DAYS);

    return this.prisma.blockedTime.findMany({
      where: {
        ...overlappingSlotWhere({
          professionalId,
          startsAt: from,
          endsAt: to,
        }),
        professional: { professionalProfile: { is: LISTED_PROFILE_WHERE } },
      },
      orderBy: { startsAt: 'asc' },
      take: MAX_BLOCKS_PER_REQUEST,
      select: { startsAt: true, endsAt: true },
    });
  }

  /** Bookings already made in this time stay as they are. */
  async create(
    professionalId: string,
    { startsAt, endsAt, isFullDay }: CreateBlockedTimeDto,
    now = new Date(),
  ): Promise<BlockedTimeDto> {
    if (endsAt <= startsAt) {
      throw new BadRequestException('The end must be after the start.');
    }
    if (endsAt.getTime() - startsAt.getTime() > MAX_BLOCK_HOURS * HOUR_MS) {
      throw new BadRequestException('Block one day at a time.');
    }
    if (endsAt <= now) {
      throw new BadRequestException('Choose a time that has not passed yet.');
    }
    if (startsAt.getTime() - now.getTime() > MAX_BLOCK_DAYS_AHEAD * DAY_MS) {
      throw new BadRequestException(
        `Time can be blocked up to ${MAX_BLOCK_DAYS_AHEAD} days ahead.`,
      );
    }

    const covering = await this.prisma.blockedTime.findFirst({
      where: {
        professionalId,
        startsAt: { lte: startsAt },
        endsAt: { gte: endsAt },
      },
      select: { id: true },
    });
    if (covering) {
      throw new ConflictException('You have already blocked this time.');
    }

    return this.prisma.blockedTime.create({
      data: { professionalId, startsAt, endsAt, isFullDay },
      select: BLOCKED_TIME_SELECT,
    });
  }

  async remove(professionalId: string, id: string): Promise<void> {
    const { count } = await this.prisma.blockedTime.deleteMany({
      where: { id, professionalId },
    });
    if (count === 0) throw new NotFoundException('Blocked time not found.');
  }
}
