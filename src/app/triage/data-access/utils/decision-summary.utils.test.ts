import { describe, expect, it } from 'vitest';
import type { Sender } from '@/app/mailbox/data-access';
import { aMessage } from '../testing/in-memory.fakes';
import type { Action, Decision } from '../types/triage.types';
import { summarizeDecisions } from './decision-summary.utils';

const MEDIUM: Sender = { name: 'Medium', email: 'noreply@medium.com', domain: 'medium.com' };
const GITHUB: Sender = { name: 'GitHub', email: 'notifications@github.com', domain: 'github.com' };

const decisions = (count: number, sender: Sender, action: Action): Decision[] =>
  Array.from({ length: count }, () => ({ message: aMessage({ sender }), action }));

describe('summarizeDecisions', () => {
  it('names the sender and the action for a one-sender batch', () => {
    expect(summarizeDecisions(decisions(23, MEDIUM, { type: 'trash' }))).toBe(
      'Trashed 23 messages from Medium',
    );
    expect(summarizeDecisions(decisions(1, MEDIUM, { type: 'archive' }))).toBe(
      'Archived 1 message from Medium',
    );
  });

  it('names the destination label', () => {
    const action: Action = { type: 'label', label: { id: 'L1', name: 'Dev', type: 'user' } };
    expect(summarizeDecisions(decisions(5, GITHUB, action))).toBe(
      'Moved 5 messages from GitHub to Dev',
    );
  });

  it('breaks a mixed batch down by action, largest first', () => {
    const mixed = [
      ...decisions(2, GITHUB, { type: 'archive' }),
      ...decisions(3, MEDIUM, { type: 'trash' }),
    ];
    expect(summarizeDecisions(mixed)).toBe('5 messages from 2 senders: trashed 3, archived 2');
  });
});
