export const professionalName = (profile: {
  firstName: string;
  lastName: string;
}) => [profile.firstName, profile.lastName].filter(Boolean).join(' ');

/** Sign-up takes one name field; the first word becomes the first name and the rest the last name. */
export function splitFullName(fullName: string) {
  const [firstName, ...rest] = fullName.trim().split(/\s+/);
  return { firstName, lastName: rest.join(' ') };
}
