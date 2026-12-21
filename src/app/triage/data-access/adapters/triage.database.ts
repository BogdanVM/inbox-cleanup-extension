import Dexie, { type EntityTable } from 'dexie';
import type { DecisionRecord, UndoEntry } from '../types/triage.types';

export interface StoredDecisionRecord extends DecisionRecord {
  id: number;
}

/** Winnow's IndexedDB. Local to this Chrome profile; never synced. */
export class TriageDatabase extends Dexie {
  undoEntries!: EntityTable<UndoEntry, 'id'>;
  decisions!: EntityTable<StoredDecisionRecord, 'id'>;

  constructor(name = 'winnow') {
    super(name);
    this.version(1).stores({
      undoEntries: 'id, createdAt',
      decisions: '++id, batchId, senderEmail, decidedAt',
    });
  }
}
