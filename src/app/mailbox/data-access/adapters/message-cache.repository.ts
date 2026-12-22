import type { Message, MessageId } from '../types/mailbox.types';
import type { LabelDelta, MessageCache, MessageCacheSyncState } from '../types/message-cache.types';
import { changeLabelIds, withLabelIds } from '../utils/message-labels.utils';
import { SYNC_STATE_KEY, type MailboxDatabase } from './mailbox.database';

export class DexieMessageCache implements MessageCache {
  constructor(private readonly db: MailboxDatabase) {}

  async getSyncState(): Promise<MessageCacheSyncState | undefined> {
    const stored = await this.db.syncState.get(SYNC_STATE_KEY);
    return stored && { cursor: stored.cursor, format: stored.format };
  }

  async setSyncState(state: MessageCacheSyncState): Promise<void> {
    await this.db.syncState.put({ key: SYNC_STATE_KEY, ...state });
  }

  async getMany(ids: readonly MessageId[]): Promise<Map<MessageId, Message>> {
    const found = await this.db.messages.bulkGet([...ids]);
    return new Map(
      found.filter((message) => message !== undefined).map((message) => [message.id, message]),
    );
  }

  async putMany(messages: readonly Message[]): Promise<void> {
    if (messages.length) await this.db.messages.bulkPut([...messages]);
  }

  async applyLabelDeltas(deltas: readonly LabelDelta[]): Promise<void> {
    if (deltas.length === 0) return;
    await this.db.transaction('rw', this.db.messages, async () => {
      const changed = await this.getMany([...new Set(deltas.map((delta) => delta.id))]);
      for (const { id, add, remove } of deltas) {
        const message = changed.get(id);
        if (message) {
          changed.set(id, withLabelIds(message, changeLabelIds(message.labelIds, add, remove)));
        }
      }
      await this.putMany([...changed.values()]);
    });
  }

  async delete(ids: readonly MessageId[]): Promise<void> {
    if (ids.length) await this.db.messages.bulkDelete([...ids]);
  }

  async clear(): Promise<void> {
    await this.db.transaction('rw', this.db.messages, this.db.syncState, async () => {
      await this.db.messages.clear();
      await this.db.syncState.clear();
    });
  }
}
