import { describe, expect, it } from 'vitest';
import type { Label, Message } from '@/app/mailbox/data-access';
import {
  aMessage,
  InMemoryDecisionLog,
  InMemoryMailbox,
  InMemoryUndoLog,
} from '../testing/in-memory.fakes';
import type { Decision } from '../types/triage.types';
import { SCAN_BASE_QUERY, TriageService } from './triage.service';

const NOW = new Date('2026-12-21T12:00:00Z');
const WORK: Label = { id: 'Label_work', name: 'Work', type: 'user' };
const MEDIUM = { name: 'Medium', email: 'noreply@medium.com', domain: 'medium.com' };

function setup(messages: Message[] = []) {
  const mailbox = new InMemoryMailbox(messages);
  const undoLog = new InMemoryUndoLog();
  const decisionLog = new InMemoryDecisionLog();
  let ids = 0;
  const service = new TriageService({
    mailbox,
    undoLog,
    decisionLog,
    now: () => NOW,
    newId: () => `batch-${++ids}`,
  });
  return { service, mailbox, undoLog, decisionLog };
}

describe('TriageService.scanInbox', () => {
  it('scans the inbox without starred mail, adding the filter as a group', async () => {
    const { service, mailbox } = setup();

    await service.scanInbox({ limit: 10 });
    await service.scanInbox({ filter: ' older_than:1y OR category:social ', limit: 10 });

    expect(mailbox.queries).toEqual([
      SCAN_BASE_QUERY,
      `${SCAN_BASE_QUERY} (older_than:1y OR category:social)`,
    ]);
    expect(SCAN_BASE_QUERY).toBe('in:inbox -is:starred');
  });

  it('attaches rule suggestions to the scanned messages', async () => {
    const promo = aMessage({
      isUnread: true,
      labelIds: ['INBOX', 'CATEGORY_PROMOTIONS'],
      receivedAt: new Date('2026-10-01'),
    });
    const { service } = setup([promo, aMessage({ receivedAt: new Date('2026-12-20') })]);

    const items = await service.scanInbox({ limit: 10 });

    expect(items.map((item) => item.suggestion?.action.type)).toEqual([undefined, 'trash']);
  });

  it('loads a sender backlog by address', async () => {
    const { service, mailbox } = setup();

    await service.scanSender(MEDIUM);

    expect(mailbox.queries).toEqual([`${SCAN_BASE_QUERY} (from:(noreply@medium.com))`]);
    await expect(service.scanSender({ name: 'Daemon', email: '', domain: '' })).rejects.toThrow();
  });
});

describe('TriageService.applyDecisions and undoLast', () => {
  it('applies a batch, then restores the exact previous state on undo', async () => {
    const messages = [
      aMessage({ id: 't', labelIds: ['INBOX', 'UNREAD'] }),
      aMessage({ id: 'a', labelIds: ['INBOX'] }),
      aMessage({ id: 'l', labelIds: ['INBOX', 'Label_work'] }),
      aMessage({ id: 'k', labelIds: ['INBOX'] }),
    ];
    const { service, mailbox } = setup(messages);
    const before = messages.map((m) => mailbox.labelsOf(m.id));

    const decisions: Decision[] = [
      { message: messages[0]!, action: { type: 'trash' } },
      { message: messages[1]!, action: { type: 'archive' } },
      { message: messages[2]!, action: { type: 'label', label: WORK } },
      { message: messages[3]!, action: { type: 'keep' } },
    ];
    await service.applyDecisions(decisions);

    expect([...mailbox.trashed]).toEqual(['t']);
    expect(mailbox.labelsOf('t')).toEqual(['UNREAD']); // trash also left the inbox
    expect(mailbox.labelsOf('a')).toEqual([]);
    expect(mailbox.labelsOf('l')).toEqual(['Label_work']);
    expect(mailbox.labelsOf('k')).toEqual(['INBOX']);

    await service.undoLast();

    expect(mailbox.trashed.size).toBe(0);
    expect(messages.map((m) => mailbox.labelsOf(m.id))).toEqual(before);
  });

  it('records the undo entry first, so a batch that fails halfway can still be undone', async () => {
    const message = aMessage({ id: 'x', labelIds: ['INBOX'] });
    const { service, mailbox, undoLog, decisionLog } = setup([message]);
    mailbox.modifyLabels = async () => {
      throw new Error('network down');
    };

    await expect(
      service.applyDecisions([{ message, action: { type: 'archive' } }]),
    ).rejects.toThrow('network down');

    expect(undoLog.entries).toHaveLength(1);
    expect(decisionLog.records).toHaveLength(0);
  });

  it('logs each decision with what was suggested, and forgets it on undo', async () => {
    const message = aMessage({ id: 'x', sender: MEDIUM, subject: 'Weekly digest' });
    const { service, decisionLog, undoLog } = setup([message]);

    const entry = await service.applyDecisions([
      {
        message,
        action: { type: 'label', label: WORK },
        suggestion: { action: { type: 'trash' }, reason: 'r', ruleId: 'stale-unread-promotions' },
      },
    ]);

    expect(entry).toMatchObject({
      id: 'batch-1',
      createdAt: NOW,
      summary: 'Moved 1 message from Medium to Work',
    });
    expect(decisionLog.records).toEqual([
      {
        batchId: 'batch-1',
        messageId: 'x',
        senderEmail: 'noreply@medium.com',
        senderName: 'Medium',
        subject: 'Weekly digest',
        action: 'label',
        labelId: 'Label_work',
        suggestedAction: 'trash',
        ruleId: 'stale-unread-promotions',
        decidedAt: NOW,
      },
    ]);

    await expect(service.undoLast()).resolves.toEqual(entry);
    expect(decisionLog.records).toEqual([]);
    expect(undoLog.entries).toEqual([]);
    await expect(service.undoLast()).resolves.toBeUndefined();
  });

  it('undoes the newest batch first', async () => {
    const [first, second] = [aMessage({ sender: MEDIUM }), aMessage({ sender: MEDIUM })];
    const { service } = setup([first!, second!]);

    await service.applyDecisions([{ message: first!, action: { type: 'trash' } }]);
    await service.applyDecisions([{ message: second!, action: { type: 'archive' } }]);

    expect((await service.undoLast())?.summary).toBe('Archived 1 message from Medium');
    expect((await service.latestUndo())?.summary).toBe('Trashed 1 message from Medium');
  });

  it('refuses an empty batch', async () => {
    await expect(setup().service.applyDecisions([])).rejects.toThrow();
  });
});
