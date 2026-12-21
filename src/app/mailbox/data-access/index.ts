// Public API of the mailbox feature. Other features import only from here.
// Adapters are not exported: only app/core wires them in.
export { SystemLabelId } from './constants/system-labels.constants';
export { MailboxNotConnectedError } from './errors/mailbox.errors';
export type {
  Account,
  Label,
  LabelChanges,
  LabelId,
  ListProgress,
  Mailbox,
  Message,
  MessageId,
  Sender,
} from './types/mailbox.types';
