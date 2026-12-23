export const insensitive = (value: string) => ({
  contains: value,
  mode: 'insensitive' as const,
});

/** Each word must match somewhere, so "jane doe" finds a Jane whose last name is Doe. */
export const searchWords = (query: string | undefined) =>
  (query ?? '').split(/\s+/).filter(Boolean);
