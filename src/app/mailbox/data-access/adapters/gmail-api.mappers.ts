import type { Label, Message, MessageId } from '../types/mailbox.types';
import type { LabelDelta } from '../types/message-cache.types';
import { withLabelIds } from '../utils/message-labels.utils';
import { parseSender } from '../utils/sender-parsing.utils';

// Raw Gmail API shapes, reduced to the fields we read.

export interface GmailLabel {
  id: string;
  name: string;
  type: 'system' | 'user';
}

export interface GmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate: string;
  payload?: { headers?: { name: string; value: string }[] };
}

interface GmailHistoryLabelChange {
  message: { id: string };
  labelIds: string[];
}

export interface GmailHistoryRecord {
  messagesDeleted?: { message: { id: string } }[];
  labelsAdded?: GmailHistoryLabelChange[];
  labelsRemoved?: GmailHistoryLabelChange[];
}

export interface GmailHistoryPage {
  history?: GmailHistoryRecord[];
  nextPageToken?: string;
  /** The mailbox's current history ID. */
  historyId: string;
}

/** The history record types the cache needs. New messages are found by listing instead. */
export const HISTORY_TYPES = ['labelAdded', 'labelRemoved', 'messageDeleted'] as const;

/** Headers requested with `format=metadata`. Everything else stays on Google's side. */
export const METADATA_HEADERS = ['From', 'Subject', 'List-Unsubscribe'] as const;

/**
 * Version of what toMessage produces. Bump it when METADATA_HEADERS or toMessage change:
 * cached messages are then read again.
 */
export const MESSAGE_FORMAT_VERSION = 1;

export function toLabel(raw: GmailLabel): Label {
  return { id: raw.id, name: raw.name, type: raw.type };
}

export function toMessage(raw: GmailMessage): Message {
  const message: Message = {
    id: raw.id,
    threadId: raw.threadId,
    sender: parseSender(header(raw, 'From')),
    subject: header(raw, 'Subject'),
    snippet: decodeHtmlEntities(raw.snippet ?? ''),
    receivedAt: new Date(Number(raw.internalDate)),
    labelIds: [],
    isUnread: false,
    isMailingList: header(raw, 'List-Unsubscribe') !== '',
  };
  return withLabelIds(message, raw.labelIds ?? []);
}

/** History records → what the cache must change, in the order Gmail recorded it. */
export function toCacheChanges(history: readonly GmailHistoryRecord[]): {
  labelDeltas: LabelDelta[];
  deletedIds: MessageId[];
} {
  const labelDeltas: LabelDelta[] = [];
  const deletedIds: MessageId[] = [];
  for (const record of history) {
    for (const { message, labelIds } of record.labelsAdded ?? []) {
      labelDeltas.push({ id: message.id, add: labelIds, remove: [] });
    }
    for (const { message, labelIds } of record.labelsRemoved ?? []) {
      labelDeltas.push({ id: message.id, add: [], remove: labelIds });
    }
    for (const { message } of record.messagesDeleted ?? []) deletedIds.push(message.id);
  }
  return { labelDeltas, deletedIds };
}

function header(raw: GmailMessage, name: (typeof METADATA_HEADERS)[number]): string {
  const wanted = name.toLowerCase();
  return raw.payload?.headers?.find((h) => h.name.toLowerCase() === wanted)?.value ?? '';
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Gmail HTML-escapes snippets. Hand-rolled because DOMParser doesn't exist in service workers. */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const isHex = entity[1] === 'x' || entity[1] === 'X';
      const codePoint = parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}
