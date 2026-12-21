import { SystemLabelId } from '@/app/mailbox/data-access';
import type { Rule } from '../types/triage.types';
import { isOlderThan } from '../utils/rule-evaluation.utils';

/**
 * Conservative on purpose: only unread, old promotions are suggested for the trash;
 * everything else is archived, which keeps it searchable. First match wins.
 */
export const BUILT_IN_RULES: readonly Rule[] = [
  {
    id: 'stale-unread-promotions',
    reason: 'Unread promotion, older than 30 days',
    action: { type: 'trash' },
    matches: (message, now) =>
      message.isUnread &&
      message.labelIds.includes(SystemLabelId.Promotions) &&
      isOlderThan(message, 30, now),
  },
  {
    id: 'stale-social',
    reason: 'Social notification, older than 30 days',
    action: { type: 'archive' },
    matches: (message, now) =>
      message.labelIds.includes(SystemLabelId.Social) && isOlderThan(message, 30, now),
  },
  {
    id: 'stale-newsletters',
    reason: 'Newsletter, older than 90 days',
    action: { type: 'archive' },
    matches: (message, now) => message.isMailingList && isOlderThan(message, 90, now),
  },
];
