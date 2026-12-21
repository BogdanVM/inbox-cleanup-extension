import { describe, expect, it } from 'vitest';
import { MailboxNotConnectedError, type Message } from '@/app/mailbox/data-access';
import { TriageService } from '../services/triage.service';
import {
  aMessage,
  InMemoryDecisionLog,
  InMemoryMailbox,
  InMemoryUndoLog,
} from '../testing/in-memory.fakes';
import { createTriageStore } from './triage.store';

const MEDIUM = { name: 'Medium', email: 'noreply@medium.com', domain: 'medium.com' };
const JANE = { name: 'Jane', email: 'jane@example.com', domain: 'example.com' };

async function readyStore(messages: Message[]) {
  const mailbox = new InMemoryMailbox(messages);
  mailbox.labels = [
    { id: 'INBOX', name: 'INBOX', type: 'system' },
    { id: 'Label_b', name: 'Bills', type: 'user' },
    { id: 'Label_a', name: 'Archive me', type: 'user' },
  ];
  const triage = new TriageService({
    mailbox,
    undoLog: new InMemoryUndoLog(),
    decisionLog: new InMemoryDecisionLog(),
  });
  const store = createTriageStore({ mailbox, triage });
  await store.start();
  return { store, mailbox };
}

describe('triage store', () => {
  it('starts disconnected when Gmail access was not granted', async () => {
    const mailbox = new InMemoryMailbox();
    mailbox.getAccount = async () => {
      throw new MailboxNotConnectedError();
    };
    const triage = new TriageService({
      mailbox,
      undoLog: new InMemoryUndoLog(),
      decisionLog: new InMemoryDecisionLog(),
    });
    const store = createTriageStore({ mailbox, triage });

    await store.start();

    expect(store.status).toBe('disconnected');
    expect(store.error).toBeUndefined();
  });

  it('loads the account and lists user labels by name', async () => {
    const { store } = await readyStore([]);

    expect(store.status).toBe('ready');
    expect(store.account?.email).toBe('me@example.com');
    expect(store.userLabels.map((label) => label.name)).toEqual(['Archive me', 'Bills']);
  });

  it('groups a scan by sender', async () => {
    const { store } = await readyStore([
      aMessage({ sender: MEDIUM }),
      aMessage({ sender: MEDIUM }),
      aMessage({ sender: JANE }),
    ]);

    await store.scan('', 500);

    expect(store.hasScanned).toBe(true);
    expect(store.groups.map((group) => [group.key, group.items.length])).toEqual([
      ['noreply@medium.com', 2],
      ['jane@example.com', 1],
    ]);
  });

  it("clears a sender's group in one action and brings it back on undo", async () => {
    const { store, mailbox } = await readyStore([
      aMessage({ sender: MEDIUM }),
      aMessage({ sender: MEDIUM }),
      aMessage({ sender: JANE }),
    ]);
    await store.scan('', 500);
    const medium = store.groups[0]!;
    store.setSelected([medium.items[0]!.message.id], true);

    await store.applyAction(medium.items, { type: 'trash' });

    expect(mailbox.trashed.size).toBe(2);
    expect(store.groups.map((group) => group.key)).toEqual(['jane@example.com']);
    expect(store.selectedIds.size).toBe(0);
    expect(store.lastUndo?.summary).toBe('Trashed 2 messages from Medium');

    await store.undo();

    expect(mailbox.trashed.size).toBe(0);
    expect(store.groups.map((group) => group.key)).toEqual([
      'noreply@medium.com',
      'jane@example.com',
    ]);
    expect(store.lastUndo).toBeUndefined();
  });

  it('applies only suggested items with their suggested action', async () => {
    const { store, mailbox } = await readyStore([
      aMessage({ sender: MEDIUM, isMailingList: true, receivedAt: new Date('2020-01-01') }),
      aMessage({ sender: MEDIUM, receivedAt: new Date() }),
    ]);
    await store.scan('', 500);

    expect(store.suggestedItems).toHaveLength(1);
    await store.applySuggestions(store.items);

    expect(store.items).toHaveLength(1);
    expect(mailbox.trashed.size).toBe(0);
    expect(store.lastUndo?.summary).toBe('Archived 1 message from Medium');
  });

  it('adds the rest of a sender backlog without duplicates', async () => {
    const { store } = await readyStore([
      aMessage({ sender: MEDIUM, receivedAt: new Date('2026-12-10') }),
      aMessage({ sender: MEDIUM, receivedAt: new Date('2026-01-10') }),
    ]);
    await store.scan('', 1);
    expect(store.items).toHaveLength(1);

    await store.loadSenderBacklog(store.groups[0]!);

    expect(store.items).toHaveLength(2);
    expect(store.completeSenders.has('noreply@medium.com')).toBe(true);
  });

  it('shows the error and keeps the list when applying fails', async () => {
    const { store, mailbox } = await readyStore([aMessage({ sender: MEDIUM })]);
    await store.scan('', 500);
    mailbox.trash = async () => {
      throw new Error('Gmail API error 500');
    };

    await store.applyAction(store.items, { type: 'trash' });

    expect(store.error).toBe('Gmail API error 500');
    expect(store.items).toHaveLength(1);
    expect(store.busy).toBeUndefined();
    // The batch may have gone through in part, so it is offered for undo.
    expect(store.lastUndo?.summary).toBe('Trashed 1 message from Medium');
  });
});
