import { professionalName, splitFullName } from './professional-name';

describe('splitFullName', () => {
  it.each([
    ['Jane Doe', { firstName: 'Jane', lastName: 'Doe' }],
    ['  Mary  Ann   Smith ', { firstName: 'Mary', lastName: 'Ann Smith' }],
    ['Cher', { firstName: 'Cher', lastName: '' }],
  ])('splits "%s"', (fullName, expected) => {
    expect(splitFullName(fullName)).toEqual(expected);
  });
});

describe('professionalName', () => {
  it('joins both names, skipping an empty last name', () => {
    expect(professionalName({ firstName: 'Jane', lastName: 'Doe' })).toBe(
      'Jane Doe',
    );
    expect(professionalName({ firstName: 'Cher', lastName: '' })).toBe('Cher');
  });
});
