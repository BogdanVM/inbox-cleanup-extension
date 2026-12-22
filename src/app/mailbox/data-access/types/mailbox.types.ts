export type LabelId = string;
export type MessageId = string;

export interface Label {
  id: LabelId;
  name: string;
  /** `system` labels are the provider's own (INBOX, UNREAD, CATEGORY_PROMOTIONS, …). */
  type: 'system' | 'user';
}

export interface Sender {
  /** Display name, empty when the From header has none. */
  name: string;
  /** Lowercased address, empty when the From header has no address. */
  email: string;
  /** Lowercased part after "@", empty when there is no address. */
  domain: string;
}

/** One email as metadata. Winnow never reads message bodies. */
export interface Message {
  id: MessageId;
  threadId: string;
  sender: Sender;
  subject: string;
  /** The provider's plain-text preview of the body (about 200 characters). */
  snippet: string;
  receivedAt: Date;
  labelIds: LabelId[];
  isUnread: boolean;
  /** Has a List-Unsubscribe header: a newsletter, marketing or notification list. */
  isMailingList: boolean;
}

export interface Account {
  email: string;
}

export interface ListProgress {
  loaded: number;
  total: number;
}

export interface LabelChanges {
  add?: LabelId[];
  remove?: LabelId[];
}

/** Port: the user's mailbox, independent of the mail provider. */
export interface Mailbox {
  /** Asks the user to grant access. Shows the provider's consent screen when needed. */
  connect(): Promise<void>;
  getAccount(): Promise<Account>;
  listLabels(): Promise<Label[]>;
  /**
   * Newest first. `query` uses the provider's search syntax.
   * `onProgress` fires as message metadata arrives.
   */
  listMessages(
    query: string,
    limit: number,
    onProgress?: (progress: ListProgress) => void,
  ): Promise<Message[]>;
  /**
   * Moves messages to the trash and out of the inbox. They stay recoverable for 30 days.
   * Never deletes.
   */
  trash(ids: MessageId[]): Promise<void>;
  /** Takes messages out of the trash. Doesn't put them back in the inbox: add INBOX for that. */
  untrash(ids: MessageId[]): Promise<void>;
  modifyLabels(ids: MessageId[], changes: LabelChanges): Promise<void>;
}
