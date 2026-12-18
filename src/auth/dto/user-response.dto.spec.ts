import { toUserResponse, type UserForResponse } from './user-response.dto';

const client: UserForResponse = {
  id: 'user-1',
  email: 'jane@example.com',
  role: 'CLIENT',
  emailVerifiedAt: null,
  clientProfile: { fullName: 'Jane Doe' },
  professionalProfile: null,
  clientQuestionnaire: null,
  professionalRegistration: null,
};

describe('toUserResponse', () => {
  it('asks clients without answers to fill the questionnaire', () => {
    expect(toUserResponse(client).needsQuestionnaire).toBe(true);
  });

  it('stops asking once the questionnaire is saved', () => {
    const answered = { ...client, clientQuestionnaire: { userId: client.id } };
    expect(toUserResponse(answered).needsQuestionnaire).toBe(false);
  });

  it('asks professionals until their registration is saved', () => {
    const professional: UserForResponse = {
      ...client,
      role: 'PROFESSIONAL',
      clientProfile: null,
      professionalProfile: {
        firstName: 'Cher',
        lastName: '',
        applicationStatus: 'PENDING_REVIEW',
      },
    };
    expect(toUserResponse(professional)).toMatchObject({
      displayName: 'Cher',
      needsQuestionnaire: true,
    });
    const registered = {
      ...professional,
      professionalRegistration: { userId: client.id },
    };
    expect(toUserResponse(registered).needsQuestionnaire).toBe(false);
  });

  it('never asks admins', () => {
    const admin = { ...client, role: 'ADMIN' as const, clientProfile: null };
    expect(toUserResponse(admin).needsQuestionnaire).toBe(false);
  });
});
