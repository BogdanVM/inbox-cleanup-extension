import type { UndoEntry, UndoLog } from '../types/triage.types';
import type { TriageDatabase } from './triage.database';

/** Older batches are dropped. Trash empties itself after 30 days anyway. */
export const UNDO_HISTORY_SIZE = 20;

export class DexieUndoLog implements UndoLog {
  constructor(private readonly db: TriageDatabase) {}

  async push(entry: UndoEntry): Promise<void> {
    const table = this.db.undoEntries;
    await this.db.transaction('rw', table, async () => {
      await table.add(entry);
      const dropped = await table
        .orderBy('createdAt')
        .reverse()
        .offset(UNDO_HISTORY_SIZE)
        .primaryKeys();
      await table.bulkDelete(dropped);
    });
  }

  latest(): Promise<UndoEntry | undefined> {
    return this.db.undoEntries.orderBy('createdAt').last();
  }

  async remove(id: string): Promise<void> {
    await this.db.undoEntries.delete(id);
  }
}
