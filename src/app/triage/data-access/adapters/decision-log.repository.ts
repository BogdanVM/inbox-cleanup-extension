import type { DecisionLog, DecisionRecord } from '../types/triage.types';
import type { TriageDatabase } from './triage.database';

export class DexieDecisionLog implements DecisionLog {
  constructor(private readonly db: TriageDatabase) {}

  async append(records: DecisionRecord[]): Promise<void> {
    await this.db.decisions.bulkAdd(records);
  }

  async removeBatch(batchId: string): Promise<void> {
    await this.db.decisions.where('batchId').equals(batchId).delete();
  }
}
