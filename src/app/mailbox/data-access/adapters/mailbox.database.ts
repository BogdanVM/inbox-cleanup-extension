import Dexie, { type EntityTable } from 'dexie';
import type { Message } from '../types/mailbox.types';
import type { MessageCacheSyncState } from '../types/message-cache.types';

export interface StoredSyncState extends MessageCacheSyncState {
  /** Always SYNC_STATE_KEY: the table has one row. */
  key: string;
}

export const SYNC_STATE_KEY = 'sync';

/**
 * The mailbox feature's IndexedDB: cached message metadata. Separate from the triage
 * database so each feature owns its schema. Local to this Chrome profile; never synced.
 */
export class MailboxDatabase extends Dexie {
  messages!: EntityTable<Message, 'id'>;
  syncState!: EntityTable<StoredSyncState, 'key'>;

  constructor(name = 'winnow-mailbox') {
    super(name);
    this.version(1).stores({
      messages: 'id',
      syncState: 'key',
    });
  }
}
