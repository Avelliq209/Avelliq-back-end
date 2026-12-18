import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getCategoryLabelFor } from '../auth/professional-options';
import { FieldEncryptionService } from '../common/crypto/field-encryption.service';
import { PrismaService } from '../prisma/prisma.service';
import { pageCountFor } from '../professionals/professional-search';
import {
  CARE_REQUEST_PAGE_SIZE,
  MAX_DAYS_AHEAD,
  MAX_OPEN_REQUESTS,
  OPEN_CARE_REQUEST_WHERE,
  openStartDateCutoff,
} from './care-request-options';
import {
  APPLICANT_SELECT,
  CARE_REQUEST_BASE_SELECT,
  type CareRequestApplicantDto,
  type CareRequestPageDto,
  type ClientCareRequestDetailDto,
  type ClientCareRequestDto,
  toApplicant,
  toCareRequestBase,
} from './dto/care-request.dto';
import type {
  CareRequestDetails,
  CreateCareRequestDto,
} from './dto/create-care-request.dto';

const NOT_FOUND_MESSAGE = 'Care request not found.';
const DAY_MS = 24 * 60 * 60 * 1000;

const CLIENT_CARE_REQUEST_SELECT = {
  ...CARE_REQUEST_BASE_SELECT,
  applications: { select: { viewedAt: true } },
} as const;

@Injectable()
export class CareRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: FieldEncryptionService,
  ) {}

  async create(
    clientId: string,
    dto: CreateCareRequestDto,
    now = new Date(),
  ): Promise<ClientCareRequestDto> {
    const startDate = new Date(`${dto.startDate}T00:00:00.000Z`);
    if (
      startDate < openStartDateCutoff(now) ||
      startDate.getTime() > now.getTime() + MAX_DAYS_AHEAD * DAY_MS
    ) {
      throw new BadRequestException(
        `Choose a start date from today up to ${MAX_DAYS_AHEAD} days ahead.`,
      );
    }

    const openCount = await this.prisma.careRequest.count({
      where: { clientId, ...OPEN_CARE_REQUEST_WHERE(now) },
    });
    if (openCount >= MAX_OPEN_REQUESTS) {
      throw new ConflictException(
        `You can have up to ${MAX_OPEN_REQUESTS} open care requests. Close one to post another.`,
      );
    }

    const details: CareRequestDetails = {
      hoursPerSession: dto.hoursPerSession,
      numberOfChildren: dto.numberOfChildren,
      childrenAges: dto.childrenAges,
      timeOfDay: dto.timeOfDay,
      specialRequirements: dto.specialRequirements,
    };
    const record = await this.prisma.careRequest.create({
      data: {
        clientId,
        serviceCategory: dto.serviceType,
        title: `${getCategoryLabelFor(dto.serviceType)} in ${dto.location}`,
        location: dto.location,
        startDate,
        details: this.encryption.encrypt(JSON.stringify(details)),
      },
      select: CLIENT_CARE_REQUEST_SELECT,
    });
    return this.toClientRequest(record, now);
  }

  /** Newest first. */
  async list(
    clientId: string,
    page = 1,
    now = new Date(),
  ): Promise<CareRequestPageDto<ClientCareRequestDto>> {
    const [total, records] = await Promise.all([
      this.prisma.careRequest.count({ where: { clientId } }),
      this.prisma.careRequest.findMany({
        where: { clientId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * CARE_REQUEST_PAGE_SIZE,
        take: CARE_REQUEST_PAGE_SIZE,
        select: CLIENT_CARE_REQUEST_SELECT,
      }),
    ]);

    return {
      items: records.map((record) => this.toClientRequest(record, now)),
      total,
      page,
      pageCount: pageCountFor(total, CARE_REQUEST_PAGE_SIZE),
    };
  }

  async get(
    clientId: string,
    id: string,
    now = new Date(),
  ): Promise<ClientCareRequestDetailDto> {
    const record = await this.prisma.careRequest.findFirst({
      where: { id, clientId },
      select: {
        ...CLIENT_CARE_REQUEST_SELECT,
        applications: {
          orderBy: { createdAt: 'desc' },
          select: APPLICANT_SELECT,
        },
      },
    });
    if (!record) throw new NotFoundException(NOT_FOUND_MESSAGE);

    return {
      ...this.toClientRequest(record, now),
      applicants: record.applications
        .map(toApplicant)
        .filter((applicant): applicant is CareRequestApplicantDto =>
          Boolean(applicant),
        ),
    };
  }

  /** Called once the client has seen the applicants, so they stop counting as new. */
  async markApplicantsViewed(clientId: string, id: string): Promise<void> {
    await this.assertOwned(clientId, id);
    await this.prisma.careRequestApplication.updateMany({
      where: { careRequestId: id, viewedAt: null },
      data: { viewedAt: new Date() },
    });
  }

  /** Idempotent: closing a closed request returns it unchanged. */
  async close(
    clientId: string,
    id: string,
  ): Promise<ClientCareRequestDetailDto> {
    await this.assertOwned(clientId, id);
    await this.prisma.careRequest.updateMany({
      where: { id, clientId, status: 'OPEN' },
      data: { status: 'CLOSED' },
    });
    return this.get(clientId, id);
  }

  private async assertOwned(clientId: string, id: string) {
    const count = await this.prisma.careRequest.count({
      where: { id, clientId },
    });
    if (count === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
  }

  private toClientRequest(
    record: Parameters<typeof toCareRequestBase>[0] & {
      applications: { viewedAt: Date | null }[];
    },
    now: Date,
  ): ClientCareRequestDto {
    return {
      ...toCareRequestBase(record, this.decryptDetails(record.details), now),
      applicantCount: record.applications.length,
      newApplicantCount: record.applications.filter(
        ({ viewedAt }) => viewedAt === null,
      ).length,
    };
  }

  private decryptDetails(details: string): CareRequestDetails {
    return JSON.parse(this.encryption.decrypt(details)) as CareRequestDetails;
  }
}
