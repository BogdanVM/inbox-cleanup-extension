import { SystemLabelId } from '../constants/system-labels.constants';
import type { LabelId, Message } from '../types/mailbox.types';

/** The message with new label IDs, and the flags that follow from them. */
export function withLabelIds(message: Message, labelIds: LabelId[]): Message {
  return { ...message, labelIds, isUnread: labelIds.includes(SystemLabelId.Unread) };
}

/** Applies label additions and removals, keeping the existing order. */
export function changeLabelIds(
  labelIds: readonly LabelId[],
  add: readonly LabelId[],
  remove: readonly LabelId[],
): LabelId[] {
  const next = new Set(labelIds);
  for (const id of add) next.add(id);
  for (const id of remove) next.delete(id);
  return [...next];
}
