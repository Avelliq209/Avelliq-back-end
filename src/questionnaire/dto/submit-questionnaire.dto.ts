import { IsIn } from 'class-validator';

import { ChoicesField, ZipCodeField } from '../../auth/dto/validators';
import {
  INVOLVEMENT_LEVELS,
  LIFE_SEASONS,
  PRIORITIES,
  START_TIMELINES,
  SUPPORT_AREAS,
  SUPPORT_FREQUENCIES,
  SUPPORT_RECIPIENTS,
} from '../questionnaire-options';

export class SubmitQuestionnaireDto {
  @ChoicesField(SUPPORT_RECIPIENTS, 'Select who you are looking to support.')
  supportRecipients: string[];

  @ChoicesField(SUPPORT_AREAS, 'Select at least one area of support.')
  supportAreas: string[];

  @IsIn(SUPPORT_FREQUENCIES, { message: 'Select how often you need support.' })
  supportFrequency: string;

  @IsIn(INVOLVEMENT_LEVELS, {
    message: 'Select how involved you would like to be.',
  })
  involvement: string;

  @ChoicesField(PRIORITIES, 'Select at least one priority.')
  priorities: string[];

  @ChoicesField(LIFE_SEASONS, 'Select at least one season of life.')
  lifeSeasons: string[];

  @IsIn(START_TIMELINES, { message: 'Select when you would like to begin.' })
  startTimeline: string;

  @ZipCodeField()
  zipCode: string;
}
