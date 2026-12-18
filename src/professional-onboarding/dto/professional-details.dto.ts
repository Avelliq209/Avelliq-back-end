import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { trimString } from '../../common/validation/transforms';
import {
  ADVANCE_NOTICE,
  CLIENT_TYPES,
  COMMUNICATION_STYLES,
  EXPERIENCE_LEVELS,
  FEEDBACK_PREFERENCES,
  PROFESSIONAL_SERVICES,
  WORKING_STYLES,
  YES_NO,
  YES_NO_CONDITIONAL,
  YES_NO_NOT_APPLICABLE,
} from '../professional-onboarding-options';

const LONG_ANSWER_MAX_LENGTH = 2000;
const MAX_RATE = 10_000;
const HOURS_IN_WEEK = 168;

const Choice = (options: readonly string[]) =>
  applyDecorators(IsOptional(), IsIn(options));

const Choices = (options: readonly string[]) =>
  applyDecorators(
    IsOptional(),
    IsArray(),
    ArrayUnique(),
    IsIn(options, { each: true }),
  );

const Text = (maxLength: number) =>
  applyDecorators(
    IsOptional(),
    Transform(trimString),
    IsString(),
    MaxLength(maxLength),
  );

const LongText = () => Text(LONG_ANSWER_MAX_LENGTH);

const WholeNumber = (min: number, max: number) =>
  applyDecorators(IsOptional(), IsInt(), Min(min), Max(max));

const Scale = () => WholeNumber(1, 5);

/** Every answer is optional: professionals complete their profile over time. */
export class ProfessionalDetailsDto {
  @Choice(PROFESSIONAL_SERVICES) primaryCategory?: string;
  @Choices(PROFESSIONAL_SERVICES) secondaryCategories?: string[];
  @Choice(EXPERIENCE_LEVELS) experienceLevel?: string;
  @WholeNumber(0, 60) paidExperienceYears?: number;
  @Text(100) currentTitle?: string;
  @LongText() professionalBackground?: string;
  @LongText() recentResponsibilities?: string;
  @Choices(CLIENT_TYPES) clientTypes?: string[];
  @Choice(YES_NO) multipleHouseholds?: string;
  @Choice(YES_NO) highProfileHouseholds?: string;
  @Choice(YES_NO) corporateClients?: string;
  @Choice(YES_NO) supervisedProfessionals?: string;
  @Choice(YES_NO) leadershipRole?: string;
  @LongText() greatestAccomplishment?: string;
  @LongText() distinguishingQualities?: string;
  @LongText() developingSkills?: string;

  @Choices(WORKING_STYLES) workingStyles?: string[];
  @Scale() autonomyPreference?: number;
  @Scale() initiativeComfort?: number;
  @LongText() unexpectedChanges?: string;
  @Choices(FEEDBACK_PREFERENCES) feedbackPreferences?: string[];
  @LongText() constructiveCriticism?: string;
  @LongText() stressManagement?: string;
  @LongText() prioritization?: string;
  @Choice(COMMUNICATION_STYLES) communicationStyle?: string;

  @WholeNumber(0, HOURS_IN_WEEK) minWeeklyHours?: number;
  @WholeNumber(0, HOURS_IN_WEEK) maxWeeklyHours?: number;
  @WholeNumber(1, 24) minBookingHours?: number;
  @Choice(ADVANCE_NOTICE) advanceNotice?: string;
  @Choice(YES_NO_CONDITIONAL) publicHolidays?: string;
  @Choice(YES_NO) lastMinuteRequests?: string;
  @Choice(YES_NO) backupAssignments?: string;
  @Choice(YES_NO) multipleClients?: string;
  @Text(500) schedulingRestrictions?: string;

  @Choice(YES_NO) reliableTransportation?: string;
  @Choice(YES_NO_NOT_APPLICABLE) driversLicense?: string;
  @Choice(YES_NO) driveClientVehicle?: string;
  @Choice(YES_NO) transportClients?: string;
  @Choice(YES_NO) domesticTravel?: string;
  @Choice(YES_NO) internationalTravel?: string;
  @Choice(YES_NO) relocation?: string;
  @Choice(YES_NO) remoteOpportunities?: string;

  @WholeNumber(0, MAX_RATE) overnightRate?: number;
  @WholeNumber(0, MAX_RATE) holidayRate?: number;
  @WholeNumber(0, MAX_RATE) shortNoticeRate?: number;
  @Scale() negotiationComfort?: number;
  @Choice(YES_NO) rateAssistance?: string;
  @Choice(YES_NO) offerReviewAssistance?: string;
}

export type ProfessionalDetailsAnswers = ProfessionalDetailsDto;
