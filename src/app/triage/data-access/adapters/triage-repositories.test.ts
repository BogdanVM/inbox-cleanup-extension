import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { DecisionRecord, UndoEntry } from '../types/triage.types';
import { DexieDecisionLog } from './decision-log.repository';
import { TriageDatabase } from './triage.database';
import { DexieUndoLog, UNDO_HISTORY_SIZE } from './undo-log.repository';

let db: TriageDatabase;

function freshDatabase(): TriageDatabase {
  db = new TriageDatabase(`winnow-test-${crypto.randomUUID()}`);
  return db;
}

afterEach(async () => {
  await db.delete();
});

const entry = (n: number): UndoEntry => ({
  id: `batch-${n}`,
  createdAt: new Date(Date.UTC(2026, 11, 1, 0, n)),
  summary: `Batch ${n}`,
  revert: [{ type: 'untrash', ids: [`m${n}`] }],
});

const record = (batchId: string, messageId: string): DecisionRecord => ({
  batchId,
  messageId,
  senderEmail: 'noreply@medium.com',
  senderName: 'Medium',
  subject: 'Digest',
  action: 'trash',
  decidedAt: new Date('2026-12-01'),
});

describe('DexieUndoLog', () => {
  it('returns the newest entry and survives a reopen', async () => {
    const undoLog = new DexieUndoLog(freshDatabase());
    await undoLog.push(entry(1));
    await undoLog.push(entry(2));

    const reopened = new DexieUndoLog(new TriageDatabase(db.name));
    expect(await reopened.latest()).toEqual(entry(2));

    await reopened.remove('batch-2');
    expect((await undoLog.latest())?.id).toBe('batch-1');
  });

  it(`keeps only the newest ${UNDO_HISTORY_SIZE} entries`, async () => {
    const undoLog = new DexieUndoLog(freshDatabase());
    for (let n = 1; n <= UNDO_HISTORY_SIZE + 2; n++) await undoLog.push(entry(n));

    const ids = await db.undoEntries.orderBy('createdAt').primaryKeys();
    expect(ids).toHaveLength(UNDO_HISTORY_SIZE);
    expect(ids[0]).toBe('batch-3');
  });
});

describe('DexieDecisionLog', () => {
  it('appends records and removes a whole batch', async () => {
    const decisionLog = new DexieDecisionLog(freshDatabase());
    await decisionLog.append([record('b1', 'm1'), record('b1', 'm2')]);
    await decisionLog.append([record('b2', 'm3')]);

    await decisionLog.removeBatch('b1');

    const left = await db.decisions.toArray();
    expect(left.map((r) => r.messageId)).toEqual(['m3']);
  });
});
