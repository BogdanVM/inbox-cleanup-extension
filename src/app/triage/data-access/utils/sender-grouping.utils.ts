import type { Sender } from '@/app/mailbox/data-access';
import type { ReviewItem, SenderGroup } from '../types/triage.types';

const UNKNOWN_SENDER = '(unknown sender)';

/** Messages from the same address form one group. Without an address, the name decides. */
export function senderKey(sender: Sender): string {
  return sender.email || sender.name.toLowerCase() || UNKNOWN_SENDER;
}

export function senderDisplayName(sender: Sender): string {
  return sender.name || sender.email || UNKNOWN_SENDER;
}

/** Biggest groups first; ties go to the sender who wrote most recently. */
export function groupBySender(items: readonly ReviewItem[]): SenderGroup[] {
  const itemsByKey = new Map<string, ReviewItem[]>();
  for (const item of items) {
    const key = senderKey(item.message.sender);
    const group = itemsByKey.get(key);
    if (group) group.push(item);
    else itemsByKey.set(key, [item]);
  }

  return [...itemsByKey]
    .map(([key, groupItems]) => toGroup(key, groupItems))
    .sort(
      (a, b) =>
        b.items.length - a.items.length ||
        newestTime(b) - newestTime(a) ||
        a.key.localeCompare(b.key),
    );
}

function toGroup(key: string, items: ReviewItem[]): SenderGroup {
  const newestFirst = items.toSorted(
    (a, b) => b.message.receivedAt.getTime() - a.message.receivedAt.getTime(),
  );
  const newest = newestFirst[0]!.message.sender;
  return {
    key,
    // Some messages carry a display name, some don't: prefer the newest one that has it.
    sender: {
      ...newest,
      name: newestFirst.find((item) => item.message.sender.name)?.message.sender.name ?? '',
    },
    items: newestFirst,
    unreadCount: items.filter((item) => item.message.isUnread).length,
    isMailingList: items.some((item) => item.message.isMailingList),
  };
}

function newestTime(group: SenderGroup): number {
  return group.items[0]!.message.receivedAt.getTime();
}
