import { createHash } from 'node:crypto';

/**
 * Derives the conversation's id from its two participants, so the primary key guarantees one
 * conversation per pair even when both people write first at the same moment.
 */
export function conversationIdFor(userId: string, contactId: string): string {
  const pair = [userId.toLowerCase(), contactId.toLowerCase()].sort().join(':');
  const bytes = createHash('sha256').update(pair).digest().subarray(0, 16);

  // RFC 9562 version 8 (custom) and variant bits.
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  return bytes
    .toString('hex')
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
