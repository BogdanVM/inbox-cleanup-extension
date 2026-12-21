import { describe, expect, it } from 'vitest';
import { BUILT_IN_RULES } from '../constants/built-in-rules.constants';
import { aMessage } from '../testing/in-memory.fakes';
import type { Rule } from '../types/triage.types';
import { suggestFromRules, toReviewItems } from './rule-evaluation.utils';

const NOW = new Date('2026-12-21T12:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

describe('built-in rules', () => {
  it.each([
    [
      'trashes unread promotions older than 30 days',
      { isUnread: true, labelIds: ['INBOX', 'CATEGORY_PROMOTIONS'], receivedAt: daysAgo(31) },
      'stale-unread-promotions',
    ],
    [
      'leaves read promotions alone',
      { isUnread: false, labelIds: ['INBOX', 'CATEGORY_PROMOTIONS'], receivedAt: daysAgo(31) },
      undefined,
    ],
    [
      'leaves recent promotions alone',
      { isUnread: true, labelIds: ['INBOX', 'CATEGORY_PROMOTIONS'], receivedAt: daysAgo(29) },
      undefined,
    ],
    [
      'archives social notifications older than 30 days',
      { labelIds: ['INBOX', 'CATEGORY_SOCIAL'], receivedAt: daysAgo(31) },
      'stale-social',
    ],
    [
      'archives newsletters older than 90 days',
      { isMailingList: true, receivedAt: daysAgo(91) },
      'stale-newsletters',
    ],
    ['leaves newer newsletters alone', { isMailingList: true, receivedAt: daysAgo(60) }, undefined],
    [
      'prefers trash for an unread promotional newsletter',
      {
        isUnread: true,
        isMailingList: true,
        labelIds: ['INBOX', 'CATEGORY_PROMOTIONS'],
        receivedAt: daysAgo(120),
      },
      'stale-unread-promotions',
    ],
  ])('%s', (_name, overrides, expectedRuleId) => {
    const suggestion = suggestFromRules(aMessage(overrides), BUILT_IN_RULES, NOW);
    expect(suggestion?.ruleId).toBe(expectedRuleId);
  });
});

describe('suggestFromRules', () => {
  it('takes action and reason from the first rule that matches', () => {
    const rules: Rule[] = [
      { id: 'never', reason: 'n', action: { type: 'trash' }, matches: () => false },
      { id: 'first', reason: 'First', action: { type: 'archive' }, matches: () => true },
      { id: 'second', reason: 'Second', action: { type: 'trash' }, matches: () => true },
    ];

    expect(suggestFromRules(aMessage(), rules, NOW)).toEqual({
      action: { type: 'archive' },
      reason: 'First',
      ruleId: 'first',
    });
  });
});

describe('toReviewItems', () => {
  it('attaches a suggestion only where a rule matches', () => {
    const matching = aMessage({ isMailingList: true, receivedAt: daysAgo(100) });
    const plain = aMessage();

    const items = toReviewItems([matching, plain], BUILT_IN_RULES, NOW);

    expect(items[0]!.suggestion?.ruleId).toBe('stale-newsletters');
    expect(items[1]).toEqual({ message: plain });
  });
});
