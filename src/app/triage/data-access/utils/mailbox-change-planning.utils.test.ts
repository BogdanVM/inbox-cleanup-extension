import { describe, expect, it } from 'vitest';
import type { Label } from '@/app/mailbox/data-access';
import { aMessage } from '../testing/in-memory.fakes';
import type { Action, Decision } from '../types/triage.types';
import { planMailboxChanges } from './mailbox-change-planning.utils';

const WORK: Label = { id: 'Label_work', name: 'Work', type: 'user' };

const decide = (id: string, labelIds: string[], action: Action): Decision => ({
  message: aMessage({ id, labelIds }),
  action,
});

describe('planMailboxChanges', () => {
  it('trashes and reverts with untrash, then puts inbox messages back in the inbox', () => {
    const plan = planMailboxChanges([
      decide('a', ['INBOX'], { type: 'trash' }),
      decide('b', ['Label_old'], { type: 'trash' }),
    ]);

    expect(plan.apply).toEqual([{ type: 'trash', ids: ['a', 'b'] }]);
    expect(plan.revert).toEqual([
      { type: 'untrash', ids: ['a', 'b'] },
      { type: 'modifyLabels', ids: ['a'], add: ['INBOX'], remove: [] },
    ]);
  });

  it('archives only what is in the inbox', () => {
    const plan = planMailboxChanges([
      decide('a', ['INBOX', 'UNREAD'], { type: 'archive' }),
      decide('b', [], { type: 'archive' }),
    ]);

    expect(plan.apply).toEqual([{ type: 'modifyLabels', ids: ['a'], add: [], remove: ['INBOX'] }]);
    expect(plan.revert).toEqual([{ type: 'modifyLabels', ids: ['a'], add: ['INBOX'], remove: [] }]);
  });

  it('moves to a label, and on undo removes it only where the batch added it', () => {
    const plan = planMailboxChanges([
      decide('a', ['INBOX'], { type: 'label', label: WORK }),
      decide('b', ['INBOX', 'Label_work'], { type: 'label', label: WORK }),
    ]);

    expect(plan.apply).toEqual([
      { type: 'modifyLabels', ids: ['a', 'b'], add: ['Label_work'], remove: ['INBOX'] },
    ]);
    expect(plan.revert).toEqual([
      { type: 'modifyLabels', ids: ['a'], add: [], remove: ['Label_work'] },
      { type: 'modifyLabels', ids: ['a', 'b'], add: ['INBOX'], remove: [] },
    ]);
  });

  it('changes nothing for keep', () => {
    expect(planMailboxChanges([decide('a', ['INBOX'], { type: 'keep' })])).toEqual({
      apply: [],
      revert: [],
    });
  });

  it('combines actions in one batch, untrash before re-adding INBOX', () => {
    const plan = planMailboxChanges([
      decide('t', ['INBOX'], { type: 'trash' }),
      decide('a', ['INBOX'], { type: 'archive' }),
      decide('l', ['INBOX'], { type: 'label', label: WORK }),
    ]);

    expect(plan.apply.map((change) => change.type)).toEqual([
      'trash',
      'modifyLabels',
      'modifyLabels',
    ]);
    expect(plan.revert).toEqual([
      { type: 'untrash', ids: ['t'] },
      { type: 'modifyLabels', ids: ['l'], add: [], remove: ['Label_work'] },
      { type: 'modifyLabels', ids: ['t', 'a', 'l'], add: ['INBOX'], remove: [] },
    ]);
  });
});
