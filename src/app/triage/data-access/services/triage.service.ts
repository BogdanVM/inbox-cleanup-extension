import type { ListProgress, Mailbox, Sender } from '@/app/mailbox/data-access';
import { BUILT_IN_RULES } from '../constants/built-in-rules.constants';
import type {
  Decision,
  DecisionLog,
  DecisionRecord,
  MailboxChange,
  ReviewItem,
  Rule,
  UndoEntry,
  UndoLog,
} from '../types/triage.types';
import { summarizeDecisions } from '../utils/decision-summary.utils';
import { planMailboxChanges } from '../utils/mailbox-change-planning.utils';
import { toReviewItems } from '../utils/rule-evaluation.utils';

/** Every scan looks at the inbox only and never at starred mail. */
export const SCAN_BASE_QUERY = 'in:inbox -is:starred';
/** Upper bound when loading everything one sender has in the inbox (about 4 minutes of quota). */
export const SENDER_BACKLOG_LIMIT = 1000;

export interface ScanOptions {
  /** Extra search terms in the provider's syntax, e.g. `older_than:30d`. */
  filter?: string;
  limit: number;
  onProgress?: (progress: ListProgress) => void;
}

export interface TriageServiceDeps {
  mailbox: Mailbox;
  undoLog: UndoLog;
  decisionLog: DecisionLog;
  rules?: readonly Rule[];
  now?: () => Date;
  newId?: () => string;
}

/**
 * The triage use cases: scan, apply, undo. Framework-free, so the background worker can run
 * them for scheduled scans later.
 */
export class TriageService {
  private readonly mailbox: Mailbox;
  private readonly undoLog: UndoLog;
  private readonly decisionLog: DecisionLog;
  private readonly rules: readonly Rule[];
  private readonly now: () => Date;
  private readonly newId: () => string;

  constructor(deps: TriageServiceDeps) {
    this.mailbox = deps.mailbox;
    this.undoLog = deps.undoLog;
    this.decisionLog = deps.decisionLog;
    this.rules = deps.rules ?? BUILT_IN_RULES;
    this.now = deps.now ?? (() => new Date());
    this.newId = deps.newId ?? (() => crypto.randomUUID());
  }

  async scanInbox({ filter = '', limit, onProgress }: ScanOptions): Promise<ReviewItem[]> {
    const query = filter.trim() ? `${SCAN_BASE_QUERY} (${filter.trim()})` : SCAN_BASE_QUERY;
    const messages = await this.mailbox.listMessages(query, limit, onProgress);
    return toReviewItems(messages, this.rules, this.now());
  }

  /** Everything this sender has in the inbox, not just what the last scan picked up. */
  async scanSender(
    sender: Sender,
    onProgress?: (progress: ListProgress) => void,
  ): Promise<ReviewItem[]> {
    if (!sender.email) throw new Error('This sender has no address to search for.');
    return this.scanInbox({
      filter: `from:(${sender.email})`,
      limit: SENDER_BACKLOG_LIMIT,
      onProgress,
    });
  }

  async applyDecisions(decisions: readonly Decision[]): Promise<UndoEntry> {
    if (decisions.length === 0) throw new Error('There are no decisions to apply.');

    const { apply, revert } = planMailboxChanges(decisions);
    const entry: UndoEntry = {
      id: this.newId(),
      createdAt: this.now(),
      summary: summarizeDecisions(decisions),
      revert,
    };

    // Recorded before anything changes: if applying stops halfway (panel closed, network
    // error), undo still reverts whatever went through. Both directions are safe to repeat.
    await this.undoLog.push(entry);
    await this.run(apply);
    await this.decisionLog.append(decisions.map((decision) => toRecord(decision, entry)));
    return entry;
  }

  latestUndo(): Promise<UndoEntry | undefined> {
    return this.undoLog.latest();
  }

  /** Reverts the newest batch. Returns it, or undefined when there is nothing to undo. */
  async undoLast(): Promise<UndoEntry | undefined> {
    const entry = await this.undoLog.latest();
    if (!entry) return undefined;

    // Removed only after reverting, so a failed undo can simply be retried.
    await this.run(entry.revert);
    await this.undoLog.remove(entry.id);
    await this.decisionLog.removeBatch(entry.id);
    return entry;
  }

  private async run(changes: readonly MailboxChange[]): Promise<void> {
    for (const change of changes) {
      switch (change.type) {
        case 'trash':
          await this.mailbox.trash(change.ids);
          break;
        case 'untrash':
          await this.mailbox.untrash(change.ids);
          break;
        case 'modifyLabels':
          await this.mailbox.modifyLabels(change.ids, { add: change.add, remove: change.remove });
          break;
      }
    }
  }
}

function toRecord({ message, action, suggestion }: Decision, entry: UndoEntry): DecisionRecord {
  return {
    batchId: entry.id,
    messageId: message.id,
    senderEmail: message.sender.email,
    senderName: message.sender.name,
    subject: message.subject,
    action: action.type,
    ...(action.type === 'label' && { labelId: action.label.id }),
    ...(suggestion && { suggestedAction: suggestion.action.type, ruleId: suggestion.ruleId }),
    decidedAt: entry.createdAt,
  };
}
