/**
 * A small pre-filter blocklist for chat. This is a stopgap, not moderation
 * (the real pipeline lands in M6, PLAN.md "Safety layer") — it only catches
 * the most obvious slurs before a message ever broadcasts.
 */
const BLOCKED_WORDS = ['nigger', 'faggot', 'retard', 'cunt'];

export function containsBlockedWord(text: string): boolean {
  const lower = text.toLowerCase();
  return BLOCKED_WORDS.some((word) => lower.includes(word));
}
