import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { FieldEncryptionService } from '../common/crypto/field-encryption.service';
import type { Prisma } from '../generated/prisma/client';
import { notificationTemplates } from '../notifications/notification-templates';
import { FREE_APPLICATIONS_PER_MONTH } from '../memberships/membership-plans';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { LISTED_PROFILE_WHERE } from '../professionals/profile-completion';
import { pageCountFor } from '../professionals/professional-search';
import {
  CARE_REQUEST_PAGE_SIZE,
  OPEN_CARE_REQUEST_WHERE,
} from './care-request-options';
import {
  CARE_REQUEST_BASE_SELECT,
  type ProfessionalCareRequestDto,
  type ProfessionalCareRequestPageDto,
  toCareRequestBase,
} from './dto/care-request.dto';
import type { ProfessionalCareRequestView } from './dto/care-request-query.dto';
import type { CareRequestDetails } from './dto/create-care-request.dto';

const NOT_FOUND_MESSAGE = 'Care request not found.';
/** Professionals never see a client's surname or email. */
const CLIENT_NAME_FALLBACK = 'Client';

/** Requests from suspended clients take no applications. */
const openToProfessionalsWhere = (now: Date) =>
  ({
    ...OPEN_CARE_REQUEST_WHERE(now),
    client: { suspendedAt: null },
  }) satisfies Prisma.CareRequestWhereInput;

const professionalRequestSelect = (professionalId: string) =>
  ({
    ...CARE_REQUEST_BASE_SELECT,
    client: {
      select: { id: true, clientProfile: { select: { fullName: true } } },
    },
    applications: {
      where: { professionalId },
      select: { message: true, createdAt: true },
    },
  }) satisfies Prisma.CareRequestSelect;

type ProfessionalRequestRecord = Prisma.CareRequestGetPayload<{
  select: ReturnType<typeof professionalRequestSelect>;
}>;

@Injectable()
export class ProfessionalCareRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: FieldEncryptionService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * "open": requests in the professional's category still taking applicants, soonest first.
   * "applied": every request they applied to, most recent application first.
   */
  async list(
    professionalId: string,
    view: ProfessionalCareRequestView = 'open',
    page = 1,
    now = new Date(),
  ): Promise<ProfessionalCareRequestPageDto> {
    const profile = await this.findProfile(professionalId);
    const empty = { items: [], total: 0, page, pageCount: 1 };
    if (!profile?.serviceCategory) {
      return { ...empty, canApply: false, applicationsLeft: null };
    }

    const where: Prisma.CareRequestWhereInput =
      view === 'open'
        ? {
            ...openToProfessionalsWhere(now),
            serviceCategory: profile.serviceCategory,
            applications: { none: { professionalId } },
          }
        : { applications: { some: { professionalId } } };

    const [total, records, applicationsLeft] = await Promise.all([
      this.prisma.careRequest.count({ where }),
      this.prisma.careRequest.findMany({
        where,
        orderBy:
          view === 'open'
            ? [{ startDate: 'asc' }, { createdAt: 'asc' }]
            : { updatedAt: 'desc' },
        skip: (page - 1) * CARE_REQUEST_PAGE_SIZE,
        take: CARE_REQUEST_PAGE_SIZE,
        select: professionalRequestSelect(professionalId),
      }),
      this.countApplicationsLeft(professionalId, now),
    ]);

    return {
      items: records.map((record) => this.toProfessionalRequest(record, now)),
      total,
      page,
      pageCount: pageCountFor(total, CARE_REQUEST_PAGE_SIZE),
      canApply: profile.isListed,
      // Below zero after a paid membership ends mid-month.
      applicationsLeft: applicationsLeft && Math.max(0, applicationsLeft),
    };
  }

  /** Applying again updates the note. The client hears about the first application only. */
  async apply(
    professionalId: string,
    id: string,
    message: string,
    now = new Date(),
  ): Promise<ProfessionalCareRequestDto> {
    const profile = await this.findProfile(professionalId);
    if (!profile?.isListed) {
      throw new ConflictException(
        'You can apply once your profile is complete and our team has approved it.',
      );
    }

    const request = await this.prisma.careRequest.findFirst({
      where: {
        id,
        ...openToProfessionalsWhere(now),
        serviceCategory: profile.serviceCategory ?? undefined,
      },
      select: { clientId: true, serviceCategory: true },
    });
    if (!request) {
      throw new NotFoundException(
        'This care request is no longer taking applications.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      // Locks per professional until the transaction ends, so simultaneous applications are all counted.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${professionalId}, 1))`;
      // ON CONFLICT DO NOTHING, so a repeated or simultaneous apply updates the note instead of failing.
      const { count } = await tx.careRequestApplication.createMany({
        data: [{ careRequestId: id, professionalId, message }],
        skipDuplicates: true,
      });
      if (count === 0) {
        await tx.careRequestApplication.update({
          where: {
            careRequestId_professionalId: { careRequestId: id, professionalId },
          },
          data: { message },
        });
        return;
      }

      const left = await this.countApplicationsLeft(professionalId, now, tx);
      if (left !== null && left < 0) {
        throw new ConflictException(
          `You have used your ${FREE_APPLICATIONS_PER_MONTH} free applications this month. Upgrade your membership to keep applying.`,
        );
      }

      await this.notifications.notify(
        [
          {
            userId: request.clientId,
            ...notificationTemplates.careRequestApplication(
              profile.firstName,
              request.serviceCategory,
            ),
          },
        ],
        tx,
      );
    });
    return this.get(professionalId, id, now);
  }

  async withdraw(professionalId: string, id: string): Promise<void> {
    const { count } = await this.prisma.careRequestApplication.deleteMany({
      where: { careRequestId: id, professionalId },
    });
    if (count === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
  }

  /** Null when the professional's plan has no limit. Withdrawn applications do not count. */
  private async countApplicationsLeft(
    professionalId: string,
    now: Date,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<number | null> {
    const membership = await db.membership.findUnique({
      where: { userId: professionalId },
      select: { plan: true },
    });
    if (membership && membership.plan !== 'FREE') return null;

    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth()),
    );
    const used = await db.careRequestApplication.count({
      where: { professionalId, createdAt: { gte: monthStart } },
    });
    return FREE_APPLICATIONS_PER_MONTH - used;
  }

  private async get(
    professionalId: string,
    id: string,
    now: Date,
  ): Promise<ProfessionalCareRequestDto> {
    const record = await this.prisma.careRequest.findUniqueOrThrow({
      where: { id },
      select: professionalRequestSelect(professionalId),
    });
    return this.toProfessionalRequest(record, now);
  }

  private async findProfile(professionalId: string) {
    const [profile, listed] = await Promise.all([
      this.prisma.professionalProfile.findUnique({
        where: { userId: professionalId },
        select: { serviceCategory: true, firstName: true },
      }),
      this.prisma.professionalProfile.count({
        where: { ...LISTED_PROFILE_WHERE, userId: professionalId },
      }),
    ]);
    return profile && { ...profile, isListed: listed > 0 };
  }

  private toProfessionalRequest(
    record: ProfessionalRequestRecord,
    now: Date,
  ): ProfessionalCareRequestDto {
    const details = JSON.parse(
      this.encryption.decrypt(record.details),
    ) as CareRequestDetails;
    const application = record.applications.at(0);
    const fullName = record.client.clientProfile?.fullName.trim() ?? '';

    return {
      ...toCareRequestBase(record, details, now),
      client: {
        id: record.client.id,
        firstName: fullName.split(/\s+/)[0] || CLIENT_NAME_FALLBACK,
      },
      application: application
        ? {
            message: application.message,
            appliedAt: application.createdAt.toISOString(),
          }
        : null,
    };
  }
}
