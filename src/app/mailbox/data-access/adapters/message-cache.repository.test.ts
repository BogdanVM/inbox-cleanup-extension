import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { Message } from '../types/mailbox.types';
import { MailboxDatabase } from './mailbox.database';
import { DexieMessageCache } from './message-cache.repository';

let db: MailboxDatabase;

function freshCache(): DexieMessageCache {
  db = new MailboxDatabase(`winnow-mailbox-test-${crypto.randomUUID()}`);
  return new DexieMessageCache(db);
}

afterEach(async () => {
  await db.delete();
});

const message = (id: string, labelIds: string[]): Message => ({
  id,
  threadId: `t-${id}`,
  sender: { name: 'Shop', email: 'deals@shop.example', domain: 'shop.example' },
  subject: `Subject ${id}`,
  snippet: 'Hi',
  receivedAt: new Date('2026-12-01T00:00:00Z'),
  labelIds,
  isUnread: labelIds.includes('UNREAD'),
  isMailingList: true,
});

describe('DexieMessageCache', () => {
  it('stores messages and returns only the cached ones, Dates intact', async () => {
    const cache = freshCache();
    await cache.putMany([message('a', ['INBOX']), message('b', ['INBOX'])]);

    const found = await cache.getMany(['a', 'missing', 'b']);

    expect([...found.keys()]).toEqual(['a', 'b']);
    expect(found.get('a')).toEqual(message('a', ['INBOX']));
    expect(found.get('a')!.receivedAt).toBeInstanceOf(Date);
  });

  it('applies label deltas in order and keeps isUnread in step', async () => {
    const cache = freshCache();
    await cache.putMany([message('a', ['INBOX', 'UNREAD'])]);

    await cache.applyLabelDeltas([
      { id: 'a', add: ['Label_1'], remove: ['UNREAD'] },
      { id: 'a', add: [], remove: ['INBOX'] },
      { id: 'not-cached', add: ['X'], remove: [] },
    ]);

    const a = (await cache.getMany(['a'])).get('a')!;
    expect(a.labelIds).toEqual(['Label_1']);
    expect(a.isUnread).toBe(false);
    expect(await cache.getMany(['not-cached'])).toEqual(new Map());
  });

  it('keeps the sync state, and clear forgets it with every message', async () => {
    const cache = freshCache();
    await cache.putMany([message('a', [])]);
    await cache.setSyncState({ cursor: '42', format: 1 });

    const reopened = new DexieMessageCache(new MailboxDatabase(db.name));
    expect(await reopened.getSyncState()).toEqual({ cursor: '42', format: 1 });

    await cache.delete(['a']);
    expect((await cache.getMany(['a'])).size).toBe(0);

    await cache.putMany([message('b', [])]);
    await cache.clear();
    expect(await cache.getSyncState()).toBeUndefined();
    expect((await cache.getMany(['b'])).size).toBe(0);
  });
});
