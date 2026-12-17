import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { SubmitQuestionnaireDto } from './submit-questionnaire.dto';

const VALID = {
  supportRecipients: ['myself', 'children'],
  supportAreas: ['childcare'],
  supportFrequency: 'weekly',
  involvement: 'self-managed',
  priorities: ['trust-safety'],
  lifeSeasons: ['busy-career'],
  startTimeline: 'as-soon-as-possible',
  zipCode: '94103',
};

const invalidFields = (overrides: Record<string, unknown> = {}) =>
  validateSync(
    plainToInstance(SubmitQuestionnaireDto, { ...VALID, ...overrides }),
  ).map(({ property }) => property);

describe('SubmitQuestionnaireDto', () => {
  it('accepts a complete questionnaire', () => {
    expect(invalidFields()).toEqual([]);
  });

  it('requires every question to be answered', () => {
    const errors = validateSync(plainToInstance(SubmitQuestionnaireDto, {}));
    expect(errors.map(({ property }) => property).sort()).toEqual(
      Object.keys(VALID).sort(),
    );
  });

  it.each([
    ['an empty multiple choice', { priorities: [] }, 'priorities'],
    [
      'a repeated choice',
      { supportAreas: ['childcare', 'childcare'] },
      'supportAreas',
    ],
    ['an unknown choice', { lifeSeasons: ['retired'] }, 'lifeSeasons'],
    [
      'a list for a single choice',
      { involvement: ['self-managed'] },
      'involvement',
    ],
    ['a malformed ZIP code', { zipCode: '9410' }, 'zipCode'],
  ])('rejects %s', (_label, overrides, field) => {
    expect(invalidFields(overrides)).toEqual([field]);
  });
});
