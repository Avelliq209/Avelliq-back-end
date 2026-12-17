import { toUserResponse, type UserForResponse } from './user-response.dto';

const client: UserForResponse = {
  id: 'user-1',
  email: 'jane@example.com',
  role: 'CLIENT',
  emailVerifiedAt: null,
  clientProfile: { fullName: 'Jane Doe' },
  professionalProfile: null,
  clientQuestionnaire: null,
};

describe('toUserResponse', () => {
  it('asks clients without answers to fill the questionnaire', () => {
    expect(toUserResponse(client).needsQuestionnaire).toBe(true);
  });

  it('stops asking once the questionnaire is saved', () => {
    const answered = { ...client, clientQuestionnaire: { userId: client.id } };
    expect(toUserResponse(answered).needsQuestionnaire).toBe(false);
  });

  it('never asks other roles', () => {
    const professional = { ...client, role: 'PROFESSIONAL' as const };
    expect(toUserResponse(professional).needsQuestionnaire).toBe(false);
  });
});
