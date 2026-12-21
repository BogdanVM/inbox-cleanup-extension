import { describe, expect, it } from 'vitest';
import { aMessage } from '../testing/in-memory.fakes';
import type { ReviewItem } from '../types/triage.types';
import { groupBySender, senderDisplayName, senderKey } from './sender-grouping.utils';

const item = (overrides: Parameters<typeof aMessage>[0]): ReviewItem => ({
  message: aMessage(overrides),
});
const from = (email: string, name = '') => ({
  sender: { name, email, domain: email.split('@')[1] ?? '' },
});

describe('senderKey / senderDisplayName', () => {
  it('uses the address, then the name, then a placeholder', () => {
    expect(senderKey({ name: 'Jane', email: 'jane@x.io', domain: 'x.io' })).toBe('jane@x.io');
    expect(senderKey({ name: 'Mail Daemon', email: '', domain: '' })).toBe('mail daemon');
    expect(senderKey({ name: '', email: '', domain: '' })).toBe('(unknown sender)');

    expect(senderDisplayName({ name: 'Jane', email: 'jane@x.io', domain: 'x.io' })).toBe('Jane');
    expect(senderDisplayName({ name: '', email: 'jane@x.io', domain: 'x.io' })).toBe('jane@x.io');
  });
});

describe('groupBySender', () => {
  it('groups by address, biggest first, ties broken by the most recent message', () => {
    const groups = groupBySender([
      item({ ...from('a@x.io'), receivedAt: new Date('2026-12-01') }),
      item({ ...from('b@x.io'), receivedAt: new Date('2026-12-03') }),
      item({ ...from('c@x.io'), receivedAt: new Date('2026-12-02') }),
      item({ ...from('c@x.io'), receivedAt: new Date('2026-11-01') }),
    ]);

    expect(groups.map((g) => [g.key, g.items.length])).toEqual([
      ['c@x.io', 2],
      ['b@x.io', 1],
      ['a@x.io', 1],
    ]);
  });

  it('sorts items newest first and summarizes the group', () => {
    const [group] = groupBySender([
      item({ ...from('news@x.io', ''), receivedAt: new Date('2026-12-03'), isUnread: true }),
      item({
        ...from('news@x.io', 'X News'),
        receivedAt: new Date('2026-12-01'),
        isMailingList: true,
      }),
      item({ ...from('news@x.io', ''), receivedAt: new Date('2026-12-05'), isUnread: true }),
    ]);

    expect(group!.items.map((i) => i.message.receivedAt.getUTCDate())).toEqual([5, 3, 1]);
    expect(group!.unreadCount).toBe(2);
    expect(group!.isMailingList).toBe(true);
    // The newest message has no display name, so the newest one that has it is used.
    expect(group!.sender).toEqual({ name: 'X News', email: 'news@x.io', domain: 'x.io' });
  });
});
