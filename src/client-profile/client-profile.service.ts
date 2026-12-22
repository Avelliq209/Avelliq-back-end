import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import {
  CLIENT_PROFILE_SELECT,
  type ClientProfileDto,
} from './dto/client-profile.dto';
import type { UpdateClientProfileDto } from './dto/update-client-profile.dto';

@Injectable()
export class ClientProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<ClientProfileDto> {
    const profile = await this.prisma.clientProfile.findUnique({
      where: { userId },
      select: CLIENT_PROFILE_SELECT,
    });
    if (!profile) throw new NotFoundException('Client profile not found.');
    return profile;
  }

  update(
    userId: string,
    dto: UpdateClientProfileDto,
  ): Promise<ClientProfileDto> {
    return this.prisma.clientProfile.update({
      where: { userId },
      data: dto,
      select: CLIENT_PROFILE_SELECT,
    });
  }
}
