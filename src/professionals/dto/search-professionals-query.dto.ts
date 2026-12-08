import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  SERVICE_CATEGORIES,
  type ServiceCategory,
} from '../../auth/professional-options';

export const EXPERIENCE_BANDS = {
  '1-3': { gte: 1, lte: 3 },
  '3-5': { gte: 3, lte: 5 },
  '5+': { gte: 5 },
} as const;

export type ExperienceBand = keyof typeof EXPERIENCE_BANDS;

export const SEARCH_SORTS = [
  'recommended',
  'price-asc',
  'price-desc',
  'experience',
] as const;

export type SearchSort = (typeof SEARCH_SORTS)[number];

export const DEFAULT_PAGE_SIZE = 6;
export const MAX_PAGE_SIZE = 24;

const splitList = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : value;

const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class SearchProfessionalsQueryDto {
  @IsIn(SERVICE_CATEGORIES)
  category: ServiceCategory;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  /** A service area exactly as the areas endpoint lists it. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  area?: string;

  /** Weekday the client needs care on, as returned by Date.getDay(). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  day?: number;

  /** Comma-separated. */
  @IsOptional()
  @Transform(splitList)
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  careTypes?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxRate?: number;

  /** Comma-separated; a professional matches if they fall in any band. */
  @IsOptional()
  @Transform(splitList)
  @IsArray()
  @IsIn(Object.keys(EXPERIENCE_BANDS), { each: true })
  experience?: ExperienceBand[];

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  verified?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  backgroundChecked?: boolean;

  @IsOptional()
  @IsIn(SEARCH_SORTS)
  sort?: SearchSort;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number;
}

export class ServiceAreasQueryDto {
  @IsIn(SERVICE_CATEGORIES)
  category: ServiceCategory;
}
