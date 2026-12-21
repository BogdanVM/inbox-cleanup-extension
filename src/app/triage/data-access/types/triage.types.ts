import type { Label, LabelId, Message, MessageId, Sender } from '@/app/mailbox/data-access';

/** What can happen to a message. */
export type Action =
  | { type: 'trash' }
  /** Takes the message out of the inbox. */
  | { type: 'archive' }
  /** Adds the label and takes the message out of the inbox, like Gmail's "Move to". */
  | { type: 'label'; label: Label }
  /** Changes nothing in the mailbox. Takes the message off the review list. */
  | { type: 'keep' };

export type ActionType = Action['type'];

/** A deterministic condition → action. Phase 1 has only the built-in ones. */
export interface Rule {
  id: string;
  /** Shown to the user as the suggestion's reason. */
  reason: string;
  action: Action;
  matches(message: Message, now: Date): boolean;
}

export interface Suggestion {
  action: Action;
  reason: string;
  ruleId: string;
}

/** A scanned message and what Winnow suggests for it, if anything. */
export interface ReviewItem {
  message: Message;
  suggestion?: Suggestion;
}

export interface SenderGroup {
  /** Sender email, or the display name when the From header has no address. */
  key: string;
  /** Taken from the newest message. */
  sender: Sender;
  /** Newest first. */
  items: ReviewItem[];
  unreadCount: number;
  isMailingList: boolean;
}

/** The user's verdict on one message. */
export interface Decision {
  message: Message;
  action: Action;
  /** What Winnow had suggested, if anything. Tells accepted from changed in the decision log. */
  suggestion?: Suggestion;
}

/** One call on the Mailbox port, stored so it can be replayed. Every change is safe to repeat. */
export type MailboxChange =
  | { type: 'trash'; ids: MessageId[] }
  | { type: 'untrash'; ids: MessageId[] }
  | { type: 'modifyLabels'; ids: MessageId[]; add: LabelId[]; remove: LabelId[] };

/** One applied batch, with the changes that revert it. */
export interface UndoEntry {
  id: string;
  createdAt: Date;
  /** E.g. "Trashed 23 messages from Medium". */
  summary: string;
  revert: MailboxChange[];
}

/** One decision as the log keeps it: enough for Phase 3 to learn per-sender habits. */
export interface DecisionRecord {
  /** The UndoEntry id of the batch the decision was applied in. */
  batchId: string;
  messageId: MessageId;
  senderEmail: string;
  senderName: string;
  subject: string;
  action: ActionType;
  labelId?: LabelId;
  suggestedAction?: ActionType;
  ruleId?: string;
  decidedAt: Date;
}

/** Port: the stack of applied batches. Newest on top. */
export interface UndoLog {
  push(entry: UndoEntry): Promise<void>;
  latest(): Promise<UndoEntry | undefined>;
  remove(id: string): Promise<void>;
}

/** Port: what the user decided, for learning in Phase 3. */
export interface DecisionLog {
  append(records: DecisionRecord[]): Promise<void>;
  removeBatch(batchId: string): Promise<void>;
}
