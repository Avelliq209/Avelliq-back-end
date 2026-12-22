import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CARE_TYPES, isServiceCategory } from '../auth/professional-options';
import { notificationTemplates } from '../notifications/notification-templates';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { findRatings } from '../reviews/ratings';
import {
  displayServiceArea,
  PROFESSIONAL_PROFILE_SELECT,
  type ProfessionalProfileDto,
  toProfessionalProfile,
} from './dto/professional-profile.dto';
import {
  listingSelect,
  type ProfessionalListingDto,
  type ProfessionalSearchResultDto,
  toProfessionalListing,
} from './dto/professional-listing.dto';
import {
  DEFAULT_PAGE_SIZE,
  type SearchProfessionalsQueryDto,
} from './dto/search-professionals-query.dto';
import type { UpdateProfessionalProfileDto } from './dto/update-professional-profile.dto';
import {
  buildSearchOrder,
  buildSearchWhere,
  pageCountFor,
} from './professional-search';
import { LISTED_PROFILE_WHERE } from './profile-completion';

const PROFILE_NOT_FOUND_MESSAGE = 'Professional profile not found.';
const LISTING_NOT_FOUND_MESSAGE = 'Professional not found.';

@Injectable()
export class ProfessionalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async getMyProfile(userId: string): Promise<ProfessionalProfileDto> {
    const profile = await this.prisma.professionalProfile.findUnique({
      where: { userId },
      select: PROFESSIONAL_PROFILE_SELECT,
    });
    if (!profile) throw new NotFoundException(PROFILE_NOT_FOUND_MESSAGE);
    return toProfessionalProfile(profile);
  }

  async updateMyProfile(
    userId: string,
    dto: UpdateProfessionalProfileDto,
  ): Promise<ProfessionalProfileDto> {
    const current = await this.prisma.professionalProfile.findUnique({
      where: { userId },
      select: { serviceCategory: true, careType: true },
    });
    if (!current) throw new NotFoundException(PROFILE_NOT_FOUND_MESSAGE);

    const careType = resolveCareType(
      dto.serviceCategory ?? current.serviceCategory,
      current.careType,
      dto.careType,
    );

    const profile = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.professionalProfile.update({
        where: { userId },
        data: { ...dto, careType },
        select: PROFESSIONAL_PROFILE_SELECT,
      });
      await this.notifications.notify(
        [{ userId, ...notificationTemplates.profileUpdated() }],
        tx,
      );
      return updated;
    });
    return toProfessionalProfile(profile);
  }

  async search(
    clientId: string,
    query: SearchProfessionalsQueryDto,
  ): Promise<ProfessionalSearchResultDto> {
    const where = buildSearchWhere(query);
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const total = await this.prisma.professionalProfile.count({ where });
    const pageCount = pageCountFor(total, pageSize);
    const page = Math.min(query.page ?? 1, pageCount);

    const profiles = await this.prisma.professionalProfile.findMany({
      where,
      orderBy: buildSearchOrder(query.sort),
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: listingSelect(clientId),
    });

    const ratingOf = await findRatings(
      this.prisma,
      profiles.map(({ userId }) => userId),
    );

    return {
      items: profiles.map((profile) =>
        toProfessionalListing(profile, ratingOf(profile.userId)),
      ),
      total,
      page,
      pageSize,
      pageCount,
    };
  }

  async getListing(
    clientId: string,
    professionalId: string,
  ): Promise<ProfessionalListingDto> {
    const profile = await this.prisma.professionalProfile.findFirst({
      where: { ...LISTED_PROFILE_WHERE, userId: professionalId },
      select: listingSelect(clientId),
    });
    if (!profile) throw new NotFoundException(LISTING_NOT_FOUND_MESSAGE);
    const ratingOf = await findRatings(this.prisma, [professionalId]);
    return toProfessionalListing(profile, ratingOf(professionalId));
  }

  /** Distinct areas of listed professionals in a category, for the location picker. */
  async listServiceAreas(category: string): Promise<string[]> {
    const profiles = await this.prisma.professionalProfile.findMany({
      where: { ...LISTED_PROFILE_WHERE, serviceCategory: category },
      select: { serviceArea: true, city: true, state: true },
    });
    return [...new Set(profiles.map(displayServiceArea))].sort((a, b) =>
      a.localeCompare(b),
    );
  }

  async save(clientId: string, professionalId: string): Promise<void> {
    const listed = await this.prisma.professionalProfile.count({
      where: { ...LISTED_PROFILE_WHERE, userId: professionalId },
    });
    if (listed === 0) throw new NotFoundException(LISTING_NOT_FOUND_MESSAGE);

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.savedProfessional.createMany({
        data: { clientId, professionalId },
        skipDuplicates: true,
      });
      // Saving again is a no-op, so the professional hears about each client once.
      if (count === 0) return;
      await this.notifications.notify(
        [{ userId: professionalId, ...notificationTemplates.profileSaved() }],
        tx,
      );
    });
  }

  async unsave(clientId: string, professionalId: string): Promise<void> {
    await this.prisma.savedProfessional.deleteMany({
      where: { clientId, professionalId },
    });
  }
}

/**
 * The care type to store after an update. A care type must belong to the category; when only the
 * category changes, a care type from the old category is cleared rather than left inconsistent.
 */
export function resolveCareType(
  category: string | null,
  currentCareType: string | null,
  requested: string | null | undefined,
): string | null {
  const careTypes =
    category && isServiceCategory(category) ? CARE_TYPES[category] : [];

  if (requested === undefined) {
    return currentCareType && careTypes.includes(currentCareType)
      ? currentCareType
      : null;
  }
  if (requested === null || requested === '') return null;
  if (!careTypes.includes(requested)) {
    throw new BadRequestException(
      'Choose a care type from your service category.',
    );
  }
  return requested;
}
