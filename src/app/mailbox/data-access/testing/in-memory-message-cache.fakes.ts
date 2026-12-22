// Test double for the MessageCache port. Imported by tests only.
import type { Message, MessageId } from '../types/mailbox.types';
import type { LabelDelta, MessageCache, MessageCacheSyncState } from '../types/message-cache.types';
import { changeLabelIds, withLabelIds } from '../utils/message-labels.utils';

export class InMemoryMessageCache implements MessageCache {
  readonly messages = new Map<MessageId, Message>();
  syncState: MessageCacheSyncState | undefined;

  async getSyncState(): Promise<MessageCacheSyncState | undefined> {
    return this.syncState;
  }

  async setSyncState(state: MessageCacheSyncState): Promise<void> {
    this.syncState = state;
  }

  async getMany(ids: readonly MessageId[]): Promise<Map<MessageId, Message>> {
    const found = new Map<MessageId, Message>();
    for (const id of ids) {
      const message = this.messages.get(id);
      if (message) found.set(id, message);
    }
    return found;
  }

  async putMany(messages: readonly Message[]): Promise<void> {
    for (const message of messages) this.messages.set(message.id, message);
  }

  async applyLabelDeltas(deltas: readonly LabelDelta[]): Promise<void> {
    for (const { id, add, remove } of deltas) {
      const message = this.messages.get(id);
      if (message) {
        this.messages.set(id, withLabelIds(message, changeLabelIds(message.labelIds, add, remove)));
      }
    }
  }

  async delete(ids: readonly MessageId[]): Promise<void> {
    for (const id of ids) this.messages.delete(id);
  }

  async clear(): Promise<void> {
    this.messages.clear();
    this.syncState = undefined;
  }
}
