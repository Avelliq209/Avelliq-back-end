import { getProfileCompletion } from './profile-completion';

type Profile = Parameters<typeof getProfileCompletion>[0];

const EMPTY: Profile = {
  applicationStatus: 'APPROVED',
  careType: null,
  roleTitle: '',
  hourlyRate: null,
  experienceYears: null,
  availableDays: [],
  headline: '',
  about: '',
  tagline: '',
  likes: '',
  dislikes: '',
  pitch: '',
};

const REQUIRED_FILLED: Profile = {
  ...EMPTY,
  careType: 'Nannies',
  roleTitle: 'Nanny',
  hourlyRate: 30,
  experienceYears: 4,
  availableDays: [1, 3],
  headline: 'Warm, patient nanny',
  about: 'I have cared for children for four years.',
};

describe('getProfileCompletion', () => {
  it('starts at zero and asks for the care type first', () => {
    expect(getProfileCompletion(EMPTY)).toEqual({
      percent: 0,
      hasRequiredFields: false,
      isListed: false,
      nextStep: 'Choose the type of care you offer',
    });
  });

  it('lists the profile once every required field is filled', () => {
    expect(getProfileCompletion(REQUIRED_FILLED)).toEqual({
      percent: 64,
      hasRequiredFields: true,
      isListed: true,
      nextStep: 'Add a tagline',
    });
  });

  it.each(['PENDING_REVIEW', 'REJECTED'] as const)(
    'keeps a filled profile unlisted while the application is %s',
    (applicationStatus) => {
      expect(
        getProfileCompletion({ ...REQUIRED_FILLED, applicationStatus }),
      ).toMatchObject({ hasRequiredFields: true, isListed: false });
    },
  );

  it('reaches 100% with no next step when everything is filled', () => {
    const complete = {
      ...REQUIRED_FILLED,
      tagline: 'Brooklyn-based',
      likes: 'Story time',
      dislikes: 'Screens at dinner',
      pitch: 'Reliable and CPR certified.',
    };

    expect(getProfileCompletion(complete)).toEqual({
      percent: 100,
      hasRequiredFields: true,
      isListed: true,
      nextStep: null,
    });
  });

  it('treats zero years of experience as filled', () => {
    expect(
      getProfileCompletion({ ...REQUIRED_FILLED, experienceYears: 0 }).isListed,
    ).toBe(true);
  });

  it('treats whitespace-only text as empty', () => {
    const completion = getProfileCompletion({
      ...REQUIRED_FILLED,
      about: '   ',
    });

    expect(completion.isListed).toBe(false);
    expect(completion.nextStep).toBe('Tell families about yourself');
  });
});
