import { SystemLabelId, type LabelId, type MessageId } from '@/app/mailbox/data-access';
import type { Decision, MailboxChange } from '../types/triage.types';

export interface MailboxChangePlan {
  apply: MailboxChange[];
  /** Restores the state the messages had when they were scanned. */
  revert: MailboxChange[];
}

/**
 * Turns decisions into mailbox calls and their exact inverse. The inverse only touches what
 * the batch changed: a label a message already had is not removed on undo, and only messages
 * that were in the inbox go back to it. Expects at most one decision per message.
 */
export function planMailboxChanges(decisions: readonly Decision[]): MailboxChangePlan {
  const trashed: MessageId[] = [];
  const archived: MessageId[] = [];
  const labeled = new Map<LabelId, { all: MessageId[]; newlyLabeled: MessageId[] }>();
  const leftInbox: MessageId[] = [];

  for (const { message, action } of decisions) {
    const wasInInbox = message.labelIds.includes(SystemLabelId.Inbox);

    switch (action.type) {
      case 'keep':
        continue;
      case 'trash':
        trashed.push(message.id);
        break;
      case 'archive':
        if (!wasInInbox) continue;
        archived.push(message.id);
        break;
      case 'label': {
        const target = labeled.get(action.label.id) ?? { all: [], newlyLabeled: [] };
        labeled.set(action.label.id, target);
        target.all.push(message.id);
        if (!message.labelIds.includes(action.label.id)) target.newlyLabeled.push(message.id);
        break;
      }
    }
    if (wasInInbox) leftInbox.push(message.id);
  }

  const apply: MailboxChange[] = [];
  const revert: MailboxChange[] = [];

  if (trashed.length) {
    apply.push({ type: 'trash', ids: trashed });
    revert.push({ type: 'untrash', ids: trashed });
  }
  if (archived.length) {
    apply.push(modifyLabels(archived, [], [SystemLabelId.Inbox]));
  }
  for (const [labelId, { all, newlyLabeled }] of labeled) {
    apply.push(modifyLabels(all, [labelId], [SystemLabelId.Inbox]));
    if (newlyLabeled.length) revert.push(modifyLabels(newlyLabeled, [], [labelId]));
  }
  // Last, after untrash: trash takes messages out of the inbox, and untrash doesn't put them back.
  if (leftInbox.length) {
    revert.push(modifyLabels(leftInbox, [SystemLabelId.Inbox], []));
  }

  return { apply, revert };
}

function modifyLabels(ids: MessageId[], add: LabelId[], remove: LabelId[]): MailboxChange {
  return { type: 'modifyLabels', ids, add, remove };
}
