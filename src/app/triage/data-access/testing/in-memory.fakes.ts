// Test doubles for the triage ports. Imported by tests only.
import type {
  Account,
  Label,
  LabelChanges,
  ListProgress,
  Mailbox,
  Message,
  MessageId,
} from '@/app/mailbox/data-access';
import type { DecisionLog, DecisionRecord, UndoEntry, UndoLog } from '../types/triage.types';

let nextMessageId = 1;

/** A message in the inbox, received at `receivedAt` (default: 2026-12-01). */
export function aMessage(overrides: Partial<Message> = {}): Message {
  const id = `m${nextMessageId++}`;
  return {
    id,
    threadId: `t-${id}`,
    sender: { name: 'Shop', email: 'deals@shop.example', domain: 'shop.example' },
    subject: `Subject ${id}`,
    snippet: '',
    receivedAt: new Date('2026-12-01T00:00:00Z'),
    labelIds: ['INBOX'],
    isUnread: false,
    isMailingList: false,
    ...overrides,
  };
}

/** Keeps messages in memory and applies changes to their label IDs, like Gmail would. */
export class InMemoryMailbox implements Mailbox {
  readonly messages = new Map<MessageId, Message>();
  readonly trashed = new Set<MessageId>();
  readonly queries: string[] = [];
  labels: Label[] = [];
  connected = true;

  constructor(messages: Message[] = []) {
    for (const message of messages) this.messages.set(message.id, structuredClone(message));
  }

  async connect(): Promise<void> {
    this.connected = true;
  }

  async getAccount(): Promise<Account> {
    return { email: 'me@example.com' };
  }

  async listLabels(): Promise<Label[]> {
    return this.labels;
  }

  /** Ignores the query (it's recorded in `queries`) and returns untrashed messages, newest first. */
  async listMessages(
    query: string,
    limit: number,
    onProgress?: (progress: ListProgress) => void,
  ): Promise<Message[]> {
    this.queries.push(query);
    const found = [...this.messages.values()]
      .filter((message) => !this.trashed.has(message.id))
      .sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime())
      .slice(0, limit);
    onProgress?.({ loaded: found.length, total: found.length });
    return found.map((message) => structuredClone(message));
  }

  /** Like Gmail: trashed messages also leave the inbox, and untrash doesn't bring them back. */
  async trash(ids: MessageId[]): Promise<void> {
    for (const id of ids) this.trashed.add(id);
    await this.modifyLabels(ids, { remove: ['INBOX'] });
  }

  async untrash(ids: MessageId[]): Promise<void> {
    for (const id of ids) this.trashed.delete(id);
  }

  async modifyLabels(ids: MessageId[], { add = [], remove = [] }: LabelChanges): Promise<void> {
    for (const id of ids) {
      const message = this.messages.get(id);
      if (!message) continue;
      const labelIds = new Set(message.labelIds);
      for (const labelId of add) labelIds.add(labelId);
      for (const labelId of remove) labelIds.delete(labelId);
      message.labelIds = [...labelIds];
    }
  }

  labelsOf(id: MessageId): string[] {
    return [...(this.messages.get(id)?.labelIds ?? [])].sort();
  }
}

export class InMemoryUndoLog implements UndoLog {
  readonly entries: UndoEntry[] = [];

  async push(entry: UndoEntry): Promise<void> {
    this.entries.push(entry);
  }

  async latest(): Promise<UndoEntry | undefined> {
    return this.entries.at(-1);
  }

  async remove(id: string): Promise<void> {
    const index = this.entries.findIndex((entry) => entry.id === id);
    if (index !== -1) this.entries.splice(index, 1);
  }
}

export class InMemoryDecisionLog implements DecisionLog {
  records: DecisionRecord[] = [];

  async append(records: DecisionRecord[]): Promise<void> {
    this.records.push(...records);
  }

  async removeBatch(batchId: string): Promise<void> {
    this.records = this.records.filter((record) => record.batchId !== batchId);
  }
}
