import type { Message } from '@/app/mailbox/data-access';
import type { ReviewItem, Rule, Suggestion } from '../types/triage.types';

const DAY_MS = 24 * 60 * 60 * 1000;

export function isOlderThan(message: Message, days: number, now: Date): boolean {
  return now.getTime() - message.receivedAt.getTime() > days * DAY_MS;
}

/** The first matching rule wins, so order rules from most to least specific. */
export function suggestFromRules(
  message: Message,
  rules: readonly Rule[],
  now: Date,
): Suggestion | undefined {
  const rule = rules.find((candidate) => candidate.matches(message, now));
  return rule && { action: rule.action, reason: rule.reason, ruleId: rule.id };
}

export function toReviewItems(
  messages: readonly Message[],
  rules: readonly Rule[],
  now: Date,
): ReviewItem[] {
  return messages.map((message) => {
    const suggestion = suggestFromRules(message, rules, now);
    return suggestion ? { message, suggestion } : { message };
  });
}
