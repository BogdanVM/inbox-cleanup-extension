import type { LabelId, Message, MessageId } from './mailbox.types';

/** How far the cache is in sync with the mailbox. */
export interface MessageCacheSyncState {
  /** The provider's change cursor (Gmail: historyId) the cached labels are current as of. */
  cursor: string;
  /** Version of the cached message format. A mismatch means: drop the cache and refill it. */
  format: number;
}

export interface LabelDelta {
  id: MessageId;
  add: LabelId[];
  remove: LabelId[];
}

/**
 * Port: message metadata kept on this device. Sender, subject, snippet and date never change,
 * so only labels need syncing. Lets a rescan skip messages it has already read.
 */
export interface MessageCache {
  getSyncState(): Promise<MessageCacheSyncState | undefined>;
  setSyncState(state: MessageCacheSyncState): Promise<void>;
  /** Only the IDs that are cached appear in the result. */
  getMany(ids: readonly MessageId[]): Promise<Map<MessageId, Message>>;
  putMany(messages: readonly Message[]): Promise<void>;
  /** Applied in order. IDs that aren't cached are ignored. */
  applyLabelDeltas(deltas: readonly LabelDelta[]): Promise<void>;
  delete(ids: readonly MessageId[]): Promise<void>;
  /** Forgets every message and the sync state. */
  clear(): Promise<void>;
}
